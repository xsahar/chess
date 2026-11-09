export type RootStackParamList = {
  Home: undefined;
  WaitingRoom: {
    mode?: "quick" | "create" | "join";
    roomCode?: string;
  };
  Game: {
    playerID?: string;
    roomCode?: string;
  };
};