
const BASE = "ws://localhost:8080";

const matchmaking = new WebSocket(`${BASE}/rooms`);
let game = null;
let color = null;
let moveIndex = 0;

const moves = {
  white: ["f2f3", "g2g4"],
  black: ["e7e5", "d8h4"],
};

matchmaking.onmessage = (event) => {
  const playerID = String(event.data);

  game = new WebSocket(`${BASE}/rooms/${playerID}`);

  game.onmessage = (event) => {
    const message = String(event.data);
    console.log("Server:", message);

    if (message === "white" || message === "black") {
      color = message;
      console.log("JavaScript player:", color);
      console.log("Phone player:", color === "white" ? "black" : "white");
      return;
    }

    if (message.startsWith("move_ok:")) {
      moveIndex++;
      return;
    }

    if (message.startsWith("game_over:")) {
      console.log("CHECKMATE RESULT:", message);
      return;
    }

    if (message.startsWith("invalid_move:")) {
      console.error("Move rejected:", message);
      return;
    }

    // A move received from the phone
    if (/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(message)) {
      console.log("Phone played:", message);

      if (color === "black") {
        const reply = moves.black[moveIndex];
        if (reply) {
          game.send(reply);
          console.log("JavaScript plays:", reply);
        }
      }
    }
  };

  matchmaking.close();
};

function playIfWhite() {
  if (color === "white") {
    console.log("JavaScript is White. Restart the test to get Black.");
    game.close();
  }
}

matchmaking.onerror = (error) => {
  console.error("Matchmaking error:", error);
};
