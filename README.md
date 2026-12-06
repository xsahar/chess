# Multiplayer Chess

A real-time multiplayer chess application built with React Native, TypeScript and Expo, backed by a Go WebSocket server.

## Features
- Main menu, waiting room and interactive chess board.
- Quick matchmaking and code-based invitations.
- Server-authoritative legal move validation and white-first turn order.
- In-app turn indicators, move history and game-over results for both players.
- Promotion support.

## Architecture
The mobile client uses chess.js for board interaction. The Go backend uses Gorilla WebSocket and notnil/chess to manage matchmaking, validate moves and determine outcomes. Rooms are kept in memory and shared maps are protected by a mutex.

## Run locally
Install Go, Node.js 22+, npm and a compatible Expo Go app. From the repository root, open two terminals:

```powershell
cd backend
$env:PORT = "8080"
go run .
```

```powershell
cd mobile
npm ci
npx expo start
```

Connect the phone and computer to the same Wi-Fi. See [setup and testing](setup.md) for LAN configuration and testing with one phone.

## Verification
From backend/ run `go test ./...` (a compilation check if no Go test files exist). From mobile/ run `npx tsc --noEmit` and `npx expo export --platform web --output-dir dist`. The backend includes scenario-specific JavaScript helpers; use the setup guide for two-client testing.

Check quick matchmaking, invitation rooms, opposite colors, White moving first, rejection of illegal and out-of-turn moves, promotion, checkmate, stalemate and draw notifications. These are acceptance checks, not a claim of newly executed tests.

## Documentation
- [Setup and testing](setup.md)
- [Architecture and project overview](docs/PROJECT_OVERVIEW.md)
- [Invitation rooms](docs/INVITATION_ROOMS.md)
- [Backend guide](backend/README.md)

## Limitations
Turn notifications are in-app, not OS push notifications. Quick matchmaking provides public opponent matching; there is no browseable room directory. Rooms are ephemeral and reconnect recovery is not implemented. This is a local-development project; public deployment requires TLS, origin restrictions and access controls.
