
const BASE_URL = "ws://localhost:8080";

const matchmaking = new WebSocket(`${BASE_URL}/rooms`);

let game;
let myColor;
let moveIndex = 0;

// A simple scripted opponent for testing.
// These are example moves, not a chess AI.
const moves = {
  white: ["e2e4", "g1f3", "f1c4", "d2d3", "e1g1"],
  black: ["e7e5", "b8c6", "g8f6", "f8c5", "e8g8"],
};

function sendNextMove() {
  if (!game || game.readyState !== WebSocket.OPEN) return;

  const move = moves[myColor][moveIndex];

  if (!move) {
    console.log("Script finished. Waiting for opponent.");
    return;
  }

  moveIndex++;
  game.send(move);
  console.log("Sent:", move);
}

matchmaking.onopen = () => {
  console.log("Searching for opponent...");
};

matchmaking.onmessage = (event) => {
  const playerID = String(event.data);
  console.log("Matched:", playerID);

  game = new WebSocket(`${BASE_URL}/rooms/${playerID}`);

  game.onopen = () => {
    console.log("Joined game room");
  };

  game.onmessage = (event) => {
    const message = String(event.data);
    console.log("Received:", message);

    if (message === "white" || message === "black") {
      myColor = message;

      if (myColor === "white") {
        sendNextMove();
      }
      return;
    }

    if (message.startsWith("move_ok:")) {
      return;
    }

    if (message.startsWith("invalid_move:")) {
      console.log("Scripted move rejected:", message);
      return;
    }

    if (
      message.startsWith("game_over:") ||
      message === "opponent_disconnected"
    ) {
      console.log("Game finished:", message);
      return;
    }

    // An opponent's move arrived, so it's our turn.
    sendNextMove();
  };

  game.onerror = (error) => {
    console.log("Game connection error:", error.message);
  };

  game.onclose = () => {
    console.log("Game connection closed");
  };

  matchmaking.close();
};

matchmaking.onerror = (error) => {
  console.log("Matchmaking error:", error.message);
};
