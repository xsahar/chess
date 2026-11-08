import { useEffect, useState } from "react";
import { View, Text, StyleSheet } from "react-native";
import {SERVER_URL} from "../config";

export default function WaitingRoomScreen() {
  const [status, setStatus] = useState("Connecting...");

  useEffect(() => {
    let matched = false;

   const socket = new WebSocket(`${SERVER_URL}/rooms`);

    socket.onopen = () => {
      console.log("Connected to Go server!");
      setStatus("Waiting for an opponent...");
    };

    socket.onmessage = (event) => {
      matched = true;

      const playerID = event.data;
      console.log("Player ID:", playerID);

      setStatus("Opponent found!");
    };

    socket.onerror = (error) => {
      console.log("WebSocket error:", error);

      if (!matched) {
        setStatus("Connection error");
      }
    };

    socket.onclose = () => {
      console.log("WebSocket closed");
    };

    return () => {
      socket.close();
    };
  }, []);
  return (
    <View style={styles.container}>
      <Text>{status}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
});