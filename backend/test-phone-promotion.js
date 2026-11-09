
const BASE = "ws://localhost:8080";

const matchmaking = new WebSocket(`${BASE}/rooms`);
let game = null;

matchmaking.onopen = () => {
  console.log("Waiting for phone...");
};

matchmaking.onmessage = event => {
  const id = String(event.data);
  console.log("Matched:", id);

  game = new WebSocket(`${BASE}/rooms/${id}`);

  game.onmessage = messageEvent => {
    const message = String(messageEvent.data);
    console.log("Received:", message);

    if (message === "black") {
      console.log("Phone is White. Promote a7 to a8.");
    }

    if (message === "white") {
      console.log("Phone is Black. Node will promote.");
      game.send("a7a8q");
    }

    if (message.startsWith("invalid_move:")) {
      console.error("Move rejected:", message);
    }
  };

  game.onclose = () => {
    console.log("Game connection closed.");
  };

  matchmaking.close();
};
