
const BASE = "ws://localhost:8080";
const pieces = ["q", "r", "b", "n"];

async function runTest(piece) {
  return new Promise((resolve, reject) => {
    const matchmaking = [];
    const players = [];
    let sent = false;
    let confirmed = false;
    let received = false;
    let settled = false;

    const timeout = setTimeout(() => {
      finish(new Error(`Timeout testing ${piece}`));
    }, 10000);

    function finish(error) {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);

      for (const ws of [...matchmaking, ...players.map(p => p.ws)]) {
        try { ws.close(); } catch {}
      }

      if (error) reject(error);
      else resolve();
    }

    function checkComplete() {
      if (confirmed && received) {
        console.log(`PASS: a7a8${piece}`);
        finish();
      }
    }

    function maybeSend() {
      if (sent) return;

      const white = players.find(p => p.color === "white");
      const black = players.find(p => p.color === "black");

      if (!white || !black) return;

      sent = true;
      white.ws.send(`a7a8${piece}`);
    }

    for (let i = 0; i < 2; i++) {
      const match = new WebSocket(`${BASE}/rooms`);
      matchmaking.push(match);

      match.onmessage = event => {
        const id = String(event.data);
        const game = new WebSocket(`${BASE}/rooms/${id}`);

        const player = { ws: game, color: null };
        players.push(player);

        game.onmessage = messageEvent => {
          const message = String(messageEvent.data);

          if (message === "white" || message === "black") {
            player.color = message;
            maybeSend();
            return;
          }

          if (message.startsWith("invalid_move:")) {
            finish(new Error(message));
            return;
          }

          if (player.color === "white" &&
              message === `move_ok:a7a8${piece}`) {
            confirmed = true;
            checkComplete();
          }

          if (player.color === "black" &&
              message === `a7a8${piece}`) {
            received = true;
            checkComplete();
          }
        };
      };

      match.onerror = () => finish(new Error("Matchmaking failed"));
    }
  });
}

(async () => {
  try {
    for (const piece of pieces) {
      await runTest(piece);
    }

    console.log("All promotion tests passed!");
  } catch (error) {
    console.error("Promotion test failed:", error.message);
    process.exitCode = 1;
  }
})();
