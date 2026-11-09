package main

import (
	"errors"
	"log"
	"math/rand"
	"net/http"
	"os"
	"strings"
	"sync"
	"time"

	"github.com/google/uuid"
	"github.com/gorilla/mux"
	"github.com/gorilla/websocket"
	"github.com/notnil/chess"
)

const (
	ColorWhite   = "white"
	ColorBlack   = "black"
	joinTimeout  = 60 * time.Second
	writeTimeout = 5 * time.Second
)

type matchResult struct{ id string }
type waitingPlayer struct {
	id     string
	result chan matchResult
}

type ChessClient struct {
	ID     string
	Color  string
	RoomID string
	Conn   *websocket.Conn
}

type ChessRoom struct {
	ID      string
	Code    string
	Game    *chess.Game
	Players map[string]*ChessClient
	Ready   chan struct{}
	Done    chan struct{}
	started bool
}

type ChessHub struct {
	mu         sync.Mutex
	waiting    []*waitingPlayer
	rooms      map[string]*ChessRoom
	publicRooms map[string]*ChessRoom
	clients    map[string]*ChessClient
}

type gameEvent struct {
	player *ChessClient
	move   string
	err    error
}

func NewChessHub() *ChessHub {
	return &ChessHub{
		rooms:      make(map[string]*ChessRoom),
		publicRooms: make(map[string]*ChessRoom),
		clients:    make(map[string]*ChessClient),
	}
}

const roomCodeCharset = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"

func generateRoomCode(length int) string {
	b := make([]byte, length)
	for i := range b {
		b[i] = roomCodeCharset[rand.Intn(len(roomCodeCharset))]
	}
	return string(b)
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
	for i, wp := range []*waitingPlayer{a, b} {
		client := &ChessClient{ID: wp.id, RoomID: roomID, Color: colors[i]}
		h.clients[wp.id] = client
		room.Players[client.Color] = client
		wp.result <- matchResult{id: wp.id}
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
	white := room.Players[ColorWhite]
	black := room.Players[ColorBlack]
	if white.Conn != nil && black.Conn != nil && !room.started {
		room.started = true
		room.Game = chess.NewGame(chess.UseNotation(chess.UCINotation{}))
		close(room.Ready)
		return room, true, nil
	}
	return room, false, nil
}

func (h *ChessHub) createPublicRoom() string {
	h.mu.Lock()
	defer h.mu.Unlock()
	for i := 0; i < 50; i++ {
		code := generateRoomCode(6)
		if _, exists := h.publicRooms[code]; exists {
			continue
		}
		roomID := uuid.NewString()
		room := &ChessRoom{ID: roomID, Code: code, Players: make(map[string]*ChessClient), Ready: make(chan struct{}), Done: make(chan struct{})}
		h.rooms[roomID] = room
		h.publicRooms[code] = room
		return code
	}
	return ""
}

func (h *ChessHub) joinPublicRoom(code string, conn *websocket.Conn) (*ChessRoom, bool, error) {
	h.mu.Lock()
	defer h.mu.Unlock()
	room := h.publicRooms[code]
	if room == nil {
		return nil, false, errors.New("unknown room code")
	}
	if room.started {
		return nil, false, errors.New("room already started")
	}
	if len(room.Players) >= 2 {
		return nil, false, errors.New("room is full")
	}
	color := ColorWhite
	if len(room.Players) == 1 {
		color = ColorBlack
	}
	client := &ChessClient{ID: uuid.NewString(), RoomID: room.ID, Color: color, Conn: conn}
	room.Players[color] = client
	h.clients[client.ID] = client
	if len(room.Players) == 2 {
		room.started = true
		room.Game = chess.NewGame(chess.UseNotation(chess.UCINotation{}))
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
	if room.Code != "" {
		delete(h.publicRooms, room.Code)
	}
	for _, player := range room.Players {
		delete(h.clients, player.ID)
	}
	close(room.Done)
}

func send(conn *websocket.Conn, message string) error {
	if err := conn.SetWriteDeadline(time.Now().Add(writeTimeout)); err != nil {
		return err
	}
	return conn.WriteMessage(websocket.TextMessage, []byte(message))
}

func readPlayer(player *ChessClient, events chan<- gameEvent, done <-chan struct{}) {
	for {
		messageType, data, err := player.Conn.ReadMessage()
		event := gameEvent{player: player, err: err}
		if err == nil {
			if messageType != websocket.TextMessage {
				continue
			}
			event.move = string(data)
		}
		select {
		case events <- event:
		case <-done:
			return
		}
		if err != nil {
			return
		}
	}
}

func (h *ChessHub) play(room *ChessRoom) {
	defer h.finish(room)
	white := room.Players[ColorWhite]
	black := room.Players[ColorBlack]
	defer func() {
		white.Conn.Close()
		black.Conn.Close()
	}()

	if err := send(white.Conn, ColorWhite); err != nil {
		log.Println("send white color:", err)
		return
	}
	if err := send(black.Conn, ColorBlack); err != nil {
		log.Println("send black color:", err)
		return
	}

	events := make(chan gameEvent)
	done := make(chan struct{})
	defer close(done)
	go readPlayer(white, events, done)
	go readPlayer(black, events, done)

	for room.Game.Outcome() == chess.NoOutcome {
		event := <-events
		current, opponent := white, black
		if room.Game.Position().Turn() == chess.Black {
			current, opponent = black, white
		}
		if event.err != nil {
			other := room.Players[oppositeColor(event.player.Color)]
			if err := send(other.Conn, "opponent_disconnected"); err != nil {
				log.Println("notify disconnect:", err)
			}
			return
		}
		if event.player != current {
			if err := send(event.player.Conn, "invalid_move:not_your_turn"); err != nil {
				log.Println("reject out-of-turn move:", err)
				return
			}
			continue
		}
		move := strings.TrimSpace(event.move)
		if err := room.Game.MoveStr(move); err != nil {
			if sendErr := send(current.Conn, "invalid_move:"+err.Error()); sendErr != nil {
				log.Println("reject invalid move:", sendErr)
				return
			}
			continue
		}
		if err := send(current.Conn, "move_ok:"+move); err != nil {
			log.Println("confirm move:", err)
			return
		}
		if err := send(opponent.Conn, move); err != nil {
			log.Println("relay move:", err)
			return
		}
	}

	result := "game_over:" + string(room.Game.Outcome()) + ":" + room.Game.Method().String()
	if err := send(white.Conn, result); err != nil {
		log.Println("send game over to White:", err)
	}
	if err := send(black.Conn, result); err != nil {
		log.Println("send game over to Black:", err)
	}

	// Send a normal WebSocket close frame after the result messages.
	for _, player := range []*ChessClient{white, black} {
		err := player.Conn.WriteControl(websocket.CloseMessage,
			websocket.FormatCloseMessage(websocket.CloseNormalClosure, ""),
			time.Now().Add(writeTimeout))
		if err != nil {
			log.Printf("close %s connection: %v", player.Color, err)
		}
	}
}

func oppositeColor(color string) string {
	if color == ColorWhite {
		return ColorBlack
	}
	return ColorWhite
}

var upgrader = websocket.Upgrader{CheckOrigin: func(r *http.Request) bool {
	return true // Development only; restrict allowed origins before public deployment.
}}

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
		_ = conn.WriteControl(websocket.CloseMessage,
			websocket.FormatCloseMessage(websocket.CloseNormalClosure, ""),
			time.Now().Add(time.Second))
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
		s.hub.mu.Lock()
		pending := !room.started
		s.hub.mu.Unlock()
		if pending {
			for _, player := range room.Players {
				if player.Conn != nil {
					player.Conn.Close()
				}
			}
			s.hub.finish(room)
		} else {
			<-room.Done
		}
	}
}

func (s *Server) CreatePublicRoom(w http.ResponseWriter, r *http.Request) {
	conn, err := upgrader.Upgrade(w, r, nil)
	if err != nil {
		log.Println("public room creation upgrade:", err)
		return
	}
	defer conn.Close()
	code := s.hub.createPublicRoom()
	if code == "" {
		_ = send(conn, "join_error:could_not_create_public_room")
		return
	}
	if err := send(conn, code); err != nil {
		log.Println("send public room code:", err)
	}
}

func (s *Server) JoinPublicRoom(w http.ResponseWriter, r *http.Request) {
	conn, err := upgrader.Upgrade(w, r, nil)
	if err != nil {
		log.Println("public room join upgrade:", err)
		return
	}
	defer conn.Close()
	room, start, err := s.hub.joinPublicRoom(mux.Vars(r)["room_code"], conn)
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
		s.hub.mu.Lock()
		pending := !room.started
		s.hub.mu.Unlock()
		if pending {
			for _, player := range room.Players {
				if player.Conn != nil {
					player.Conn.Close()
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
	router.HandleFunc("/rooms/public", server.CreatePublicRoom)
	router.HandleFunc("/rooms/public/{room_code}", server.JoinPublicRoom)
	router.HandleFunc("/rooms/{client_id}", server.JoinRoom)
	port := getenv("PORT", "8080")
	log.Printf("running chess server on port :%s...", port)
	if err := http.ListenAndServe(":"+port, router); err != nil {
		log.Fatal(err)
	}
}

