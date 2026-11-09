
const BASE = "ws://localhost:8080";

const players = [];
const matchmaking = [];
const results = new Map();
let moveSent = false;
let finished = false;

const timeout = setTimeout(() => {
  finish(false, "Timed out waiting for stalemate");
}, 10000);

function finish(success, message) {
  if (finished) return;
  finished = true;
  clearTimeout(timeout);

  console.log(success ? "PASS:" : "FAIL:", message);

  for (const ws of matchmaking) ws.close();
  for (const player of players) player.ws.close();

  if (!success) process.exitCode = 1;
}

function maybeMove() {
  if (moveSent || finished) return;

  const white = players.find(p => p.color === "white");
  const black = players.find(p => p.color === "black");

  if (!white || !black) return;

  moveSent = true;
  console.log("White plays: g5g6");
  white.ws.send("g5g6");
}

for (let i = 0; i < 2; i++) {
  const match = new WebSocket(`${BASE}/rooms`);
  matchmaking.push(match);

  match.onmessage = event => {
    const id = String(event.data);
    const game = new WebSocket(`${BASE}/rooms/${id}`);

    const player = { ws: game, color: null };
    players.push(player);

    game.onmessage = event => {
      const message = String(event.data);
      console.log(player.color || "Player", message);

      if (message === "white" || message === "black") {
        player.color = message;
        maybeMove();
        return;
      }

      if (message.startsWith("invalid_move:")) {
        finish(false, message);
        return;
      }

      if (message.startsWith("game_over:")) {
        results.set(player.color, message);

        if (results.has("white") && results.has("black")) {
          const whiteResult = results.get("white");
          const blackResult = results.get("black");

          const passed =
            whiteResult === blackResult &&
            whiteResult.includes("Stalemate") &&
            whiteResult.includes("1/2-1/2");

          finish(
            passed,
            passed
              ? "Both players received Draw — Stalemate"
              : `Unexpected results: ${whiteResult}, ${blackResult}`
          );
        }
      }
    };

  
game.onerror = (error) => {
  console.error(
    "WebSocket error for:",
    player.color || "unknown",
    error
  );

  if (!finished) {
    finish(false, "Game connection failed");
  }
};

    match.close();
  };

  match.onerror = () => finish(false, "Matchmaking failed");
}
