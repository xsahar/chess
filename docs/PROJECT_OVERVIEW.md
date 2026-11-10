# Project overview

## What this project does

This repository contains a mobile-first, real-time multiplayer chess app. Players can enter quick matchmaking or create and join a room using a shareable code. The mobile app renders the board and handles interaction; the backend owns the authoritative game state and validates moves.

## Technology and languages

| Area | Technology | Purpose |
|---|---|---|
| Mobile app | TypeScript, React Native, Expo | Cross-platform screens and application behavior |
| Navigation | React Navigation native stack | Home, waiting-room, and game screen transitions |
| Client chess rules | `chess.js` | Legal move choices, board state, promotion choices, and move history in the app |
| Backend | Go | WebSocket server, matchmaking, room lifecycle, and authoritative game state |
| Backend chess rules | `github.com/notnil/chess` | Validates moves and determines game outcomes on the server |
| WebSocket transport | Gorilla WebSocket | Bidirectional real-time communication between clients and server |
| HTTP routing | Gorilla mux | Maps the matchmaking and room URLs to Go handlers |
| Session IDs | `github.com/google/uuid` | Creates unique identifiers for quick-match players and games |

There is no database in the current implementation. Waiting players, room codes, clients, and game state are stored in Go maps and exist only for the lifetime of the backend process.

## Current architecture

The current backend hub is implemented with Go maps protected by a `sync.Mutex`. It keeps the quick-match queue, active rooms, invite-code lookup, and clients in memory. WebSocket handlers register and join players through the hub, and a per-game loop reads player events, checks turns and legal moves, and relays accepted moves.

This is different from the earlier version of `main.go`, which coordinated matchmaking and room joins using channels, worker goroutines, and atomic join counts. The current version replaced that coordination model rather than extending it in place. The HTTP/WebSocket server and game rules are still Go-based, but the internal room and matchmaking coordination structure changed.

On the mobile side, the Home, WaitingRoom, and Game screens remain the main user-facing flow. Invite rooms add the room-code input and the `network/gameSocketHandoff.ts` module. That module transfers an already-joined invite-game WebSocket from the waiting screen to the game screen, avoiding a second join attempt. Quick matchmaking still passes a player ID to the game screen, which opens its game connection there.

This describes the implementation as it exists now; it does not imply that changing the original coordination design was required to add invitations.

## Repository layout

```text
backend/
  main.go              Go server, matchmaking, rooms, and chess-game loop
  go.mod               Go module and backend dependencies
  test-*.js            Manual/scenario-specific WebSocket test helpers
mobile/
  App.tsx              React Native app entry point
  config.ts            WebSocket backend URL configuration
  navigation/          Navigation routes and parameter types
  screens/             Home, waiting-room, and game screens
  components/          Board, dialogs, and reusable UI elements
  network/             Active game WebSocket handoff between screens
  package.json         Expo, React Native, chess.js, and TypeScript dependencies
docs/
  README.md            Documentation index
  PROJECT_OVERVIEW.md  Architecture and implementation overview
  INVITATION_ROOMS.md  Detailed invite-room create/join flow
setup.md               Setup and single-phone testing instructions
```

## How the pieces connect

1. `App.tsx` renders `AppNavigator`.
2. The home screen lets the player choose **Quick Match**, **Create Invite**, or **Join With Code**.
3. `mobile/config.ts` determines the backend WebSocket host. The app connects to that host on port `8080`.
4. The Go backend pairs quick-match clients or looks up invite rooms by code, assigns colors, and forwards only legal moves.
5. The game screen keeps a local `chess.js` board for responsive interaction. It sends UCI coordinate moves such as `e2e4` to the backend. The backend checks each move with `notnil/chess`; it confirms accepted moves to the sender and relays them to the opponent.
6. When the game ends, the backend sends the result to both clients. The app displays the result and reason.

The client-side chess library improves interaction, but it is not the authority: the server validates received moves and controls whose turn it is.

## Matchmaking and invite-room flows

### Quick match

1. Each client opens `ws://<host>:8080/rooms`.
2. The backend waits for two connected clients, creates a UUID game session, and sends each client its own player ID.
3. Each client opens `ws://<host>:8080/rooms/<player_id>`.
4. Once both clients join, the backend starts the game and sends each player their color.

### Create or join by code

1. The creator opens `ws://<host>:8080/rooms/public`.
2. The backend creates an in-memory room and returns a six-character code.
3. The creator and the other player each open `ws://<host>:8080/rooms/public/<code>`.
4. When both have joined, the backend starts the game. The first client to join the code room is White; the second is Black.

These are code-based invite rooms, not a directory of public rooms. Anyone who has an active code can attempt to join it.

## WebSocket message summary

Messages are text frames. For game connections:

| Message | Meaning |
|---|---|
| `white` or `black` | Assigned player color; the game has started |
| `e2e4` (UCI coordinates) | A move relayed from the opponent |
| `move_ok:e2e4` | The sender's move was accepted |
| `invalid_move:<reason>` | The sender's move was rejected |
| `game_over:<result>:<reason>` | Terminal outcome sent to both players |
| `opponent_disconnected` | The opponent disconnected |
| `join_error:<reason>` | The requested player or room could not be joined |

Quick matchmaking returns a player UUID on the `/rooms` socket, then closes that socket. The client must use that ID on `/rooms/<player_id>` for the game connection.

## Chess and turn behavior

- New games use the chess engine's standard initial position, with White to move first.
- The backend checks that only the player whose turn it is can move.
- The server rejects illegal moves and relays accepted moves to the opponent.
- Promotion moves include a suffix such as `a7a8q` for a queen.
- Checkmate and draw outcomes are calculated by the server's chess library, then sent to both clients.
- The game screen shows the current turn and status in the app; the current implementation does not send operating-system push notifications.

## Operational and security notes

- The backend uses in-memory state and has no persistence or reconnect recovery.
- A waiting room times out after 60 seconds. A completed or abandoned room is removed.
- The development WebSocket upgrader currently accepts any origin. Restrict origins and use TLS, authentication, and suitable rate limits before deploying to an untrusted network.
- `mobile/config.ts` uses the Expo development host when available and falls back to `localhost`. A physical phone generally needs the computer's LAN address to reach a locally running backend.
- See [setup.md](../setup.md) for run commands, network setup, and one-phone test steps.
