type GameSocketHandoff = {
  socket: WebSocket;
  color: "white" | "black";
  messages: string[];
};

let pendingHandoff: GameSocketHandoff | null = null;

export function handoffGameSocket(
  socket: WebSocket,
  color: "white" | "black"
): void {
  const handoff: GameSocketHandoff = {
    socket,
    color,
    messages: [],
  };

  socket.onmessage = event => {
    handoff.messages.push(String(event.data));
  };
  pendingHandoff = handoff;
}

export function takeGameSocketHandoff(): GameSocketHandoff | null {
  const handoff = pendingHandoff;
  pendingHandoff = null;
  return handoff;
}

export function isGameSocketHandedOff(socket: WebSocket): boolean {
  return pendingHandoff?.socket === socket;
}
