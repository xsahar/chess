# Invitation rooms: create, join, and game connection

This document explains the invite-by-code feature end to end: the mobile screens, the Go WebSocket routes, how the room is stored and started, how the game connection reaches the board screen, and how to test the flow.

## Feature summary

A player creates an invite room and shares its six-character code with another player. The second player enters that code in the app. Once both clients are connected to the room, the backend starts a standard chess game and assigns colors:

- The first client to join the code is White.
- The second client is Black.
- White moves first, as required by the chess rules.

This is a private, code-based invitation flow. There is no browseable list of open rooms.

## Files involved

| File | Responsibility |
|---|---|
| `mobile/screens/HomeScreen.tsx` | Navigates to create-invite or join-by-code mode |
| `mobile/screens/WaitingRoomScreen.tsx` | Creates the room, displays the code, joins a supplied code, and transitions to the board |
| `mobile/components/RoomCodeInput.tsx` | Room-code text input and join button |
| `mobile/network/gameSocketHandoff.ts` | Transfers an already-started WebSocket connection from the waiting screen to the game screen |
| `mobile/screens/GameScreen.tsx` | Owns the active game UI, processes backend messages, and sends moves |
| `mobile/config.ts` | Supplies the backend WebSocket base URL |
| `mobile/navigation/types.ts` | Types screen parameters |
| `backend/main.go` | Implements room creation, code lookup, player assignment, game start, move validation, and cleanup |

## System architecture

The mobile app is built with React Native and TypeScript. It uses WebSockets to communicate with a Go backend. The backend stores active rooms in memory and uses `notnil/chess` as the authoritative chess rules engine.

The app and backend both maintain a game view:

- The mobile client uses `chess.js` to display and interact with a responsive board.
- The Go backend validates every submitted move, determines whose turn it is, and sends accepted moves and results to the clients.

The client-side game state is for UI and interaction; the backend remains authoritative.

## WebSocket routes and protocol

The backend listens on port `8080` by default. `SERVER_URL` in the mobile app provides the host and WebSocket scheme.

| Route | Purpose | Successful response |
|---|---|---|
| `ws://<host>:8080/rooms/public` | Create an invite room | One text frame containing the room code; the creation socket then closes |
| `ws://<host>:8080/rooms/public/<code>` | Join the room as a player | Waits until a second player joins, then receives `white` or `black` |

The same join route is used by the creator and invitee. The room code is not itself a game connection: it identifies which active in-memory room the backend should join.

After both clients are playing, game messages use the established chess WebSocket protocol:

| Text frame | Direction | Meaning |
|---|---|---|
| `white` / `black` | Backend to each player | Game has started; this client's assigned color |
| `e2e4` | Client to backend | Submit a UCI coordinate move |
| `move_ok:e2e4` | Backend to mover | The move was accepted |
| `e2e4` | Backend to opponent | Relay the accepted move |
| `invalid_move:<reason>` | Backend to mover | Move rejected, including when it is not the player's turn |
| `game_over:<result>:<reason>` | Backend to both clients | Terminal result, such as a win or draw |
| `opponent_disconnected` | Backend to remaining player | Opponent connection ended |
| `join_error:<reason>` | Backend to attempting client | Code is unknown, room is full, or room already started |

## Create-room flow

1. The home screen's **Create Invite** button navigates to `WaitingRoom` with `{ mode: "create" }`.
2. `WaitingRoomScreen` opens a WebSocket to `/rooms/public`.
3. `CreatePublicRoom` asks `ChessHub.createPublicRoom` to create a room.
4. The hub generates a unique UUID for internal room identity and a six-character share code. Codes are selected from `ABCDEFGHJKLMNPQRSTUVWXYZ23456789`, avoiding some visually confusing characters.
5. The backend stores the room in:
   - `rooms`, indexed by the internal UUID
   - `publicRooms`, indexed by the share code
6. The backend sends the code to the creator and closes this short-lived creation socket.
7. The mobile app validates the received code, displays it for sharing, and opens a second WebSocket to `/rooms/public/<code>`.
8. The creator is now the first player in the room. The backend assigns that connection White and keeps it waiting for the invitee.

The creator's creation socket and game socket have different jobs. The first only returns a code. The second is the creator's lasting game connection.

## Join-room flow

1. The invitee chooses **Join With Code**. The home screen navigates to `WaitingRoom` with `{ mode: "join" }`.
2. `RoomCodeInput` captures the code. The waiting screen trims surrounding whitespace and converts the input to uppercase.
3. On **Join Room**, the app opens `/rooms/public/<code>`.
4. `JoinPublicRoom` looks up the code under the hub mutex:
   - If the code does not exist, the server sends `join_error:unknown room code`.
   - If the room has already started, the server sends a room-already-started error.
   - If the room has two players, the server reports that the room is full.
5. If the code identifies a waiting room, the backend assigns this connection Black because the creator is already White.
6. With two connected players, the backend creates a new standard chess game and starts the shared game loop.
7. The game loop sends `white` to White and `black` to Black.

Room lookup and player assignment are performed under `ChessHub.mu`, preventing simultaneous requests from claiming the same last seat.

## Why the game socket is handed off

The waiting screen must join the room to learn that the game has started. That socket is already registered as the player's connection in the backend. The game screen therefore must reuse it.

Opening another `/rooms/public/<code>` connection from the game screen would attempt to join the same code a second time. Since the room has already started (and may soon be cleaned up), that new connection could receive an error such as `unknown room code` or `room already started`. The original game connection would also be left unmanaged.

`mobile/network/gameSocketHandoff.ts` transfers the connection:

1. When the waiting screen receives the color assignment, it stores the socket and color in the handoff module.
2. It replaces the socket's message handler with a short-lived collector, so any game frames arriving during navigation are buffered rather than lost.
3. The waiting screen navigates to `Game` without passing the room code. It marks the socket as handed off, so its cleanup does not close the active game connection.
4. `GameScreen` takes the pending handoff, uses the existing socket instead of creating another one, initializes its state from the assigned color, and processes any buffered messages.
5. From then on, `GameScreen` owns the connection and closes it when the screen unmounts.

Quick matchmaking continues to use its existing flow: matchmaking returns a player ID, and the game screen then connects once to `/rooms/<player_id>`.

## Backend room lifecycle

`ChessHub` maintains in-memory maps for rooms, public room codes, and quick-match clients. A room has an internal UUID, optional invite code, player connections, game state, a started flag, and lifecycle channels.

When a game starts, `ChessHub.play`:

1. Sends each player their color.
2. Reads moves from both WebSocket connections.
3. Determines the current player from the backend chess position.
4. Rejects out-of-turn or illegal moves.
5. Confirms each accepted move to the mover and relays it to the opponent.
6. Sends the game result to both players when the engine reports a terminal outcome.
7. Closes the connections and removes the room, invite-code mapping, and player records.

If a room is still waiting for its second player for more than 60 seconds, its pending connections are closed and `finish` removes the room. Codes only work while their room exists in this backend process.

## UI and error behavior

- **Create Invite** shows the generated code and waiting status.
- **Join With Code** provides a code-entry field and shows a waiting/error status.
- The game screen initializes only after receiving an assigned color (or consuming the socket handoff).
- A `join_error:` message is shown as a failure status instead of being treated as a chess move.
- A failed WebSocket connection is logged and shown as a connection error.

If the UI shows “Connecting…” without an assigned color, inspect the Expo logs and backend terminal. Check that both clients use the same backend host and port, the backend is still running, and the room code is current.

## Testing

### Two clients

1. Start the Go backend from `backend` with `go run .`.
2. Start the Expo app from `mobile` with `npx expo start`.
3. Use two app clients (for example, two phones, or one phone and a browser opened with Expo's `w` shortcut).
4. On client A, choose **Create Invite** and copy the displayed code.
5. On client B, choose **Join With Code**, enter the code, and join.
6. Confirm both screens reach the board, one is White and one Black, and a legal move on either side appears on the other side.
7. Try an illegal move or move out of turn and confirm the backend rejects it.

For physical devices, both devices should be able to reach the computer running the backend. They commonly need to be on the same local network; the backend host in `mobile/config.ts` must resolve to the computer, not the phone's own `localhost`.

### One phone

Use the phone for one player and the computer's Expo web app for the other. Create a room on one client and join its code on the other. This exercises the complete invite flow without a second phone.

### Backend checks

From `backend`, run:

```powershell
go test ./...
```

The repository's JavaScript scripts are scenario helpers for quick matchmaking and chess outcomes; they are not all automated tests for the invite-code flow. The invite flow should be checked with two live clients as described above.

## Limitations and deployment considerations

- Room data is in memory. Restarting the backend discards every active invite code and game.
- Invite codes are short-lived access codes, not user authentication. Anyone with a valid active code can attempt to join.
- There is no player identity, invitation notification, room directory, persistence, reconnect support, or code expiration independent of the room timeout.
- The development WebSocket upgrader accepts all origins. Before public deployment, add origin restrictions, secure WebSockets (`wss`), authentication/authorization as appropriate, rate limiting, and stronger room-code handling.
