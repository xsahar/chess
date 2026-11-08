package main

import (
	"errors"
	"log"
	"math/rand"
	"net/http"
	"os"
	"sync"
	"time"

	"github.com/google/uuid"
	"github.com/gorilla/mux"
	"github.com/gorilla/websocket"
	"github.com/notnil/chess"
)

const (
	ColorWhite  = "white"
	ColorBlack  = "black"
	joinTimeout = 60 * time.Second
)

type matchResult struct{ id string }
type waitingPlayer struct {
	id     string
	result chan matchResult
}
type ChessHub struct {
	mu      sync.Mutex
	waiting []*waitingPlayer
	rooms   map[string]*ChessRoom
	clients map[string]*ChessClient
}
type ChessRoom struct {
	ID      string
	Game    *chess.Game
	Players map[string]*ChessClient // keyed by color
	Ready   chan struct{}
	Done    chan struct{}
	started bool
}
type ChessClient struct {
	ID     string
	Color  string
	RoomID string
	Conn   *websocket.Conn
}

func NewChessHub() *ChessHub {
	return &ChessHub{rooms: make(map[string]*ChessRoom), clients: make(map[string]*ChessClient)}
}
func (h *ChessHub) enqueue(p *waitingPlayer) {
	h.mu.Lock()
	defer h.mu.Unlock()
	h.waiting = append(h.waiting, p)
	if len(h.waiting) < 2 {
		return
	}
	a, b := h.waiting[0], h.waiting[1]
	h.waiting = h.waiting[2:]
	roomID := uuid.NewString()
	room := &ChessRoom{ID: roomID, Players: make(map[string]*ChessClient), Ready: make(chan struct{}), Done: make(chan struct{})}
	h.rooms[roomID] = room
	colors := []string{ColorWhite, ColorBlack}
	if rand.Intn(2) == 1 {
		colors[0], colors[1] = colors[1], colors[0]
	}
	for i, p := range []*waitingPlayer{a, b} {
		client := &ChessClient{ID: p.id, RoomID: roomID, Color: colors[i]}
		h.clients[p.id] = client
		room.Players[client.Color] = client
		p.result <- matchResult{id: p.id}
	}
}
func (h *ChessHub) cancelWaiting(p *waitingPlayer) {
	h.mu.Lock()
	defer h.mu.Unlock()
	for i, candidate := range h.waiting {
		if candidate == p {
			h.waiting = append(h.waiting[:i], h.waiting[i+1:]...)
			return
		}
	}
	// If already matched, its room will expire if both players do not join.
}
func (h *ChessHub) join(id string, conn *websocket.Conn) (*ChessRoom, bool, error) {
	h.mu.Lock()
	defer h.mu.Unlock()
	client := h.clients[id]
	if client == nil {
		return nil, false, errors.New("unknown player ID")
	}
	room := h.rooms[client.RoomID]
	if room == nil {
		return nil, false, errors.New("room no longer exists")
	}
	if client.Conn != nil {
		return nil, false, errors.New("player already joined")
	}
	client.Conn = conn
	if room.Players[ColorWhite].Conn != nil && room.Players[ColorBlack].Conn != nil && !room.started {
		room.started = true
		room.Game = chess.NewGame(chess.UseNotation(chess.LongAlgebraicNotation{}))
		close(room.Ready)
		return room, true, nil
	}
	return room, false, nil
}
func (h *ChessHub) finish(room *ChessRoom) {
	h.mu.Lock()
	defer h.mu.Unlock()
	if h.rooms[room.ID] != room {
		return
	}
	delete(h.rooms, room.ID)
	for _, p := range room.Players {
		delete(h.clients, p.ID)
	}
	close(room.Done)
}
func send(conn *websocket.Conn, msg string) error {
	return conn.WriteMessage(websocket.TextMessage, []byte(msg))
}
func (h *ChessHub) play(room *ChessRoom) {
	defer h.finish(room)
	defer func() {
		for _, p := range room.Players {
			if p.Conn != nil {
				p.Conn.Close()
			}
		}
	}()
	white, black := room.Players[ColorWhite], room.Players[ColorBlack]
	if err := send(white.Conn, ColorWhite); err != nil {
		return
	}
	if err := send(black.Conn, ColorBlack); err != nil {
		return
	}
	players := []*ChessClient{white, black}
	turn := 0
	for room.Game.Outcome() == chess.NoOutcome {
		current, other := players[turn%2], players[(turn+1)%2]
		kind, data, err := current.Conn.ReadMessage()
		if err != nil || kind == websocket.CloseMessage {
			_ = send(other.Conn, "opponent_disconnected")
			return
		}
		if kind != websocket.TextMessage {
			continue
		}
		if err := room.Game.MoveStr(string(data)); err != nil {
			if send(current.Conn, "invalid_move:"+err.Error()) != nil {
				return
			}
			continue
		}
		if err := send(other.Conn, string(data)); err != nil {
			return
		}
		turn++
	}
	result := "game_over:" + string(room.Game.Outcome()) + ":" + room.Game.Method().String()
	_ = send(white.Conn, result)
	_ = send(black.Conn, result)
}

var upgrader = websocket.Upgrader{CheckOrigin: func(r *http.Request) bool { return true }} // Development only; restrict origins before deployment.

type Server struct{ hub *ChessHub }

func (s *Server) PickRoom(w http.ResponseWriter, r *http.Request) {
	conn, err := upgrader.Upgrade(w, r, nil)
	if err != nil {
		log.Println("matchmaking upgrade:", err)
		return
	}
	defer conn.Close()
	p := &waitingPlayer{id: uuid.NewString(), result: make(chan matchResult, 1)}
	disconnected := make(chan struct{})
	go func() {
		for {
			if _, _, err := conn.ReadMessage(); err != nil {
				close(disconnected)
				return
			}
		}
	}()
	s.hub.enqueue(p)
	select {
	case result := <-p.result:
		if err := send(conn, result.id); err != nil {
			log.Println("send match:", err)
		}
		_ = conn.WriteControl(websocket.CloseMessage, websocket.FormatCloseMessage(websocket.CloseNormalClosure, ""), time.Now().Add(time.Second))
	case <-disconnected:
		s.hub.cancelWaiting(p)
	}
}
func (s *Server) JoinRoom(w http.ResponseWriter, r *http.Request) {
	conn, err := upgrader.Upgrade(w, r, nil)
	if err != nil {
		log.Println("game upgrade:", err)
		return
	}
	defer conn.Close()
	room, start, err := s.hub.join(mux.Vars(r)["client_id"], conn)
	if err != nil {
		_ = send(conn, "join_error:"+err.Error())
		return
	}
	if start {
		go s.hub.play(room)
	}
	timer := time.NewTimer(joinTimeout)
	defer timer.Stop()
	select {
	case <-room.Done:
	case <-timer.C:
		// Only expire rooms that never started. A started game can take longer than 60 seconds.
		s.hub.mu.Lock()
		pending := !room.started
		s.hub.mu.Unlock()
		if pending {
			for _, p := range room.Players {
				if p.Conn != nil {
					p.Conn.Close()
				}
			}
			s.hub.finish(room)
		} else {
			<-room.Done
		}
	}
}
func getenv(key, fallback string) string {
	if value := os.Getenv(key); value != "" {
		return value
	}
	return fallback
}
func main() {
	hub := NewChessHub()
	server := &Server{hub: hub}
	router := mux.NewRouter()
	router.HandleFunc("/rooms", server.PickRoom)
	router.HandleFunc("/rooms/{client_id}", server.JoinRoom)
	port := getenv("PORT", "8080")
	log.Printf("running chess server on port :%s...", port)
	if err := http.ListenAndServe(":"+port, router); err != nil {
		log.Fatal(err)
	}
}
