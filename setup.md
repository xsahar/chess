# Setup and testing

This guide covers starting the chess backend and mobile app, and testing multiplayer when only one phone is available.

## Requirements

- Go 1.19 or newer
- Node.js 22 or newer and npm
- Expo Go on a physical phone, or a supported Android/iOS development environment
- For phone-to-computer testing, both devices must be on the same local network

## Start the backend

Open PowerShell in the repository root:

```powershell
cd backend
$env:PORT = "8080"
go run .
```

Keep this terminal open. To run the backend checks, use another terminal:

```powershell
cd backend
go test ./...
```

The server listens on port `8080` by default. It binds to all network interfaces, so a phone on the same LAN can connect to it. If Windows Firewall prompts you, allow access on your private network.

## Start the mobile app

In another PowerShell terminal:

```powershell
cd mobile
npm install
npx expo start
```

Scan the Expo QR code with Expo Go, or press `w` in the Expo terminal to run the web version. The phone and computer need to be on the same network when using Expo Go.

The backend address is derived from the Expo development host in `mobile/config.ts`. If your environment does not provide an Expo host address, the app falls back to `localhost`; a physical phone cannot use its own `localhost` to reach the computer. In that case set the backend host to the computer's LAN IP in `mobile/config.ts`, for example `ws://192.168.1.25:8080`, and reload the app.

## Test with one phone and a computer

The repository includes a scripted opponent for quick-match testing. It uses Node's built-in WebSocket client and does not require a second phone.

1. Start the backend as described above.
2. On the computer that runs the backend, open another terminal and run:

   ```powershell
   node backend/test-opponent.js
   ```

3. Open the mobile app on the phone and select **Quick Match**.
4. The script joins the same queue, plays a sequence of sample moves when it is its turn, and prints received messages in its terminal.

The sample opponent is not an AI and its scripted moves can run out. It is intended for exercising the connection, color assignment, move relay, and turn flow.

## Test invite rooms with one phone

Invite rooms need two clients using the same room code. With only one phone, use the app's web version as the second client:

1. Start the backend and Expo app.
2. Open the app on the phone and also open the Expo web app on the computer (press `w` in the Expo terminal).
3. On one client, choose **Create Invite** and wait for its six-character room code.
4. On the other client, choose **Join With Code**, enter that code, and join.
5. Confirm both clients reach the board, receive opposite colors, and can exchange legal moves.

You can also open two isolated browser sessions on the computer (for example, a normal window and a private window) and use one to create the room and the other to join it.

## Useful checks

Run the backend and mobile checks from their respective directories:

```powershell
cd backend
go test ./...
```

```powershell
cd mobile
npx tsc --noEmit
npx expo export --platform web --output-dir dist
```

`backend/test-opponent.js` tests quick matchmaking interactively. Other `backend/test-*.js` scripts are scenario-specific helpers; check their setup and starting position before relying on them as automated tests.

## Troubleshooting

- **The phone cannot connect:** confirm the phone and computer are on the same Wi-Fi, that the backend is running, and that Windows Firewall permits port `8080` on the private network.
- **The app connects to the wrong host:** update the backend host in `mobile/config.ts` to the computer's reachable LAN IP and reload Expo.
- **A room code is rejected:** codes refer to active rooms on the current backend process. Create a fresh room and have the second client join before the room's 60-second waiting timeout.
- **A test script cannot connect:** verify the backend is listening on `localhost:8080` and that no other process is occupying port `8080`.

## Current development limitations

- Game rooms and matchmaking state are held in memory. Restarting the backend discards active rooms.
- Invite rooms are private to people with the code; there is no browseable public-room directory.
- The backend permits all WebSocket origins for development. Do not expose it publicly without adding origin restrictions, secure WebSockets (`wss`), and appropriate access controls.
