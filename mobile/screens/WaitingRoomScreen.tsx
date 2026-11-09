
import { useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  Animated,
  Easing,
  StatusBar,
} from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";

import RoomCodeInput from "../components/RoomCodeInput";
import { SERVER_URL } from "../config";
import {
  handoffGameSocket,
  isGameSocketHandedOff,
} from "../network/gameSocketHandoff";
import type { RootStackParamList } from "../navigation/types";
import { colors } from "../theme/colors";

type Props = NativeStackScreenProps<RootStackParamList, "WaitingRoom">;

export default function WaitingRoomScreen({ navigation, route }: Props) {
  const mode = route.params?.mode ?? "quick";
  const initialRoomCode = route.params?.roomCode ?? "";

  const [status, setStatus] = useState(
    mode === "create"
      ? "Creating room..."
      : mode === "join"
        ? "Enter a room code to continue"
        : "Connecting..."
  );
  const [hasError, setHasError] = useState(false);
  const [shareCode, setShareCode] = useState(initialRoomCode);
  const [enteredCode, setEnteredCode] = useState(initialRoomCode);
  const [roomReady, setRoomReady] = useState(false);

  const rotation = useRef(new Animated.Value(0)).current;
  const socketRef = useRef<WebSocket | null>(null);
  const socketHandedOffRef = useRef(false);

  useEffect(
    () => () => {
      const socket = socketRef.current;
      if (
        socket &&
        !socketHandedOffRef.current &&
        !isGameSocketHandedOff(socket)
      ) {
        socket.close();
      }
    },
    []
  );

  useEffect(() => {
    const animation = Animated.loop(
      Animated.timing(rotation, {
        toValue: 1,
        duration: 2200,
        easing: Easing.linear,
        useNativeDriver: true,
      })
    );

    animation.start();

    return () => {
      animation.stop();
    };
  }, [rotation]);

  useEffect(() => {
    if (mode !== "quick") {
      return;
    }

    let matched = false;
    let active = true;

    const socket = new WebSocket(`${SERVER_URL}/rooms`);
    socketRef.current = socket;

    socket.onopen = () => {
      if (active) {
        setHasError(false);
        setStatus("Waiting for an opponent...");
      }
    };

    socket.onmessage = event => {
      if (!active || matched) return;
      matched = true;
      const playerID = String(event.data);
      navigation.replace("Game", { playerID });
    };

    socket.onerror = error => {
      console.log("Matchmaking error:", error);
      if (active && !matched) {
        setHasError(true);
        setStatus("Connection error");
      }
    };

    socket.onclose = () => {
      if (active && !matched) {
        setHasError(true);
        setStatus("Connection closed");
      }
    };

    return () => {
      active = false;
      socket.close();
    };
  }, [mode, navigation]);

  useEffect(() => {
    if (mode !== "create") {
      return;
    }

    let active = true;
    let codeReceived = false;
    let gameStarted = false;
    const createSocket = new WebSocket(`${SERVER_URL}/rooms/public`);
    socketRef.current = createSocket;

    createSocket.onopen = () => {
      if (!active) return;
      setHasError(false);
      setStatus("Creating room...");
    };

    createSocket.onmessage = event => {
      if (!active || codeReceived) return;
      const code = String(event.data).trim();
      if (!code) return;

      if (!/^[A-Z0-9]{6,12}$/.test(code)) {
        setHasError(true);
        setStatus("Received invalid room code");
        return;
      }

      codeReceived = true;
      setShareCode(code);
      setRoomReady(true);
      setStatus(`Room ${code} is ready. Waiting for a challenger...`);

      const gameSocket = new WebSocket(`${SERVER_URL}/rooms/public/${code}`);
      socketRef.current = gameSocket;

      gameSocket.onmessage = innerEvent => {
        const message = String(innerEvent.data);

        if (message === "white" || message === "black") {
          gameStarted = true;
          socketHandedOffRef.current = true;
          handoffGameSocket(gameSocket, message);
          navigation.replace("Game", {});
          return;
        }

        if (message.startsWith("join_error:")) {
          setHasError(true);
          setStatus(message.slice("join_error:".length));
          return;
        }
      };

      gameSocket.onerror = error => {
        console.log("Room join error:", error);
        if (active) {
          setHasError(true);
          setStatus("Could not connect to the room.");
        }
      };

      gameSocket.onclose = () => {
        if (active && !gameStarted) {
          setHasError(true);
          setStatus("Room connection closed");
        }
      };
    };

    createSocket.onerror = error => {
      console.log("Create room error:", error);
      if (active) {
        setHasError(true);
        setStatus("Could not create a public room.");
      }
    };

    createSocket.onclose = () => {
      if (active && !codeReceived) {
        setHasError(true);
        setStatus("Room creation closed");
      }
    };

    return () => {
      active = false;
      createSocket.close();
      if (
        socketRef.current &&
        socketRef.current !== createSocket &&
        !gameStarted
      ) {
        socketRef.current.close();
      }
      if (!gameStarted) {
        socketRef.current = null;
      }
    };
  }, [mode, navigation]);

  function joinRoomWithCode() {
    const code = enteredCode.trim().toUpperCase();
    if (!code) {
      setHasError(true);
      setStatus("Enter a room code to continue");
      return;
    }

    setShareCode(code);
    setHasError(false);
    setRoomReady(true);
    setStatus(`Joining room ${code}...`);

    let active = true;
    const gameSocket = new WebSocket(`${SERVER_URL}/rooms/public/${code}`);
    socketRef.current = gameSocket;

    gameSocket.onopen = () => {
      if (!active) return;
      setStatus(`Waiting for an opponent in room ${code}...`);
    };

    gameSocket.onmessage = event => {
      const message = String(event.data);
      if (message === "white" || message === "black") {
        socketHandedOffRef.current = true;
        handoffGameSocket(gameSocket, message);
        navigation.replace("Game", {});
        return;
      }
      if (message.startsWith("join_error:")) {
        setHasError(true);
        setStatus(message.slice("join_error:".length));
      }
    };

    gameSocket.onerror = error => {
      console.log("Join room error:", error);
      if (active) {
        setHasError(true);
        setStatus("Unable to join that room.");
      }
    };

    gameSocket.onclose = () => {
      if (active && !roomReady) {
        setHasError(true);
        setStatus("Connection closed while joining the room.");
      }
    };
  }

  const spin = rotation.interpolate({
    inputRange: [0, 1],
    outputRange: ["0deg", "360deg"],
  });

  const showCodeCard = mode === "create" && shareCode;
  const showJoinInput = mode === "join";

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" />

      <View style={styles.content}>
        <View style={styles.emblemContainer}>
          <Animated.View
            style={[
              styles.spinnerRing,
              { transform: [{ rotate: spin }] },
            ]}
          />

          <View style={styles.emblemInner}>
            <Text style={styles.chessIcon}>♞</Text>
          </View>
        </View>

        <Text style={styles.title}>
          {hasError
            ? "Connection Failed"
            : mode === "create"
              ? "Create Invite Room"
              : mode === "join"
                ? "Join a Room"
                : "Finding Opponent"}
        </Text>

        <Text style={styles.subtitle}>
          {hasError
            ? "Unable to connect to the selected room."
            : mode === "create"
              ? "Create a shareable code and invite a friend."
              : mode === "join"
                ? "Use a room code from a friend to jump in."
                : "Searching for your next challenger..."}
        </Text>

        <View style={styles.card}>
          <View style={styles.statusRow}>
            <View
              style={[
                styles.statusDot,
                hasError && styles.errorDot,
              ]}
            />

            <View style={styles.statusContent}>
              <Text style={styles.statusTitle}>
                {hasError
                  ? "Unavailable"
                  : mode === "create"
                    ? "Invite lobby"
                    : mode === "join"
                      ? "Room access"
                      : "Matchmaking in progress"}
              </Text>

              <Text style={styles.statusDescription}>{status}</Text>
            </View>
          </View>

          <View style={styles.divider} />

          <View style={styles.modeRow}>
            <Text style={styles.modeLabel}>GAME MODE</Text>
            <Text style={styles.modeValue}>
              {mode === "create"
                ? "Invite • 1 vs 1"
                : mode === "join"
                  ? "Join • 1 vs 1"
                  : "Online • 1 vs 1"}
            </Text>
          </View>
        </View>

        {showCodeCard && (
          <View style={styles.codeCard}>
            <Text style={styles.codeLabel}>Share this room code</Text>
            <Text style={styles.codeText}>{shareCode}</Text>
          </View>
        )}

        {showJoinInput && (
          <RoomCodeInput
            value={enteredCode}
            onChangeText={setEnteredCode}
            onSubmit={joinRoomWithCode}
            buttonText="Join Room"
          />
        )}

        <Pressable
          style={({ pressed }) => [
            styles.cancelButton,
            pressed && styles.buttonPressed,
          ]}
          onPress={() => navigation.goBack()}
        >
          <Text style={styles.cancelText}>
            {hasError ? "Back to Home" : "Cancel"}
          </Text>
        </Pressable>

        <Text style={styles.footer}>GREAT MOVES BEGIN WITH PATIENCE</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
    justifyContent: "center",
    paddingHorizontal: 24,
  },

  content: {
    width: "100%",
    maxWidth: 420,
    alignSelf: "center",
    alignItems: "center",
  },

  emblemContainer: {
    width: 128,
    height: 128,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 30,
  },

  spinnerRing: {
    position: "absolute",
    width: 124,
    height: 124,
    borderRadius: 62,
    borderWidth: 3,
    borderColor: colors.border,
    borderTopColor: colors.primary,
    borderRightColor: colors.primary,
  },

  emblemInner: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: colors.surfaceElevated,
    justifyContent: "center",
    alignItems: "center",
  },

  chessIcon: {
    fontSize: 64,
    color: colors.primary,
    includeFontPadding: false,
  },

  title: {
    fontSize: 29,
    fontWeight: "800",
    color: colors.text,
    textAlign: "center",
    marginBottom: 12,
  },

  subtitle: {
    fontSize: 15,
    lineHeight: 23,
    color: colors.textSecondary,
    textAlign: "center",
    marginBottom: 40,
  },

  card: {
    width: "100%",
    backgroundColor: colors.surface,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 22,
  },

  statusRow: {
    flexDirection: "row",
    alignItems: "center",
  },

  statusDot: {
    width: 11,
    height: 11,
    borderRadius: 6,
    backgroundColor: colors.success,
    marginRight: 14,
  },

  errorDot: {
    backgroundColor: colors.danger,
  },

  statusContent: {
    flex: 1,
  },

  statusTitle: {
    fontSize: 17,
    fontWeight: "700",
    color: colors.text,
    marginBottom: 5,
  },

  statusDescription: {
    fontSize: 14,
    color: colors.textSecondary,
  },

  divider: {
    height: 1,
    backgroundColor: colors.border,
    marginVertical: 20,
  },

  modeRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },

  modeLabel: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1.5,
    color: colors.textMuted,
  },

  modeValue: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.primary,
  },

  codeCard: {
    width: "100%",
    marginTop: 16,
    backgroundColor: colors.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 18,
    alignItems: "center",
  },

  codeLabel: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1.5,
    color: colors.textMuted,
    marginBottom: 8,
  },

  codeText: {
    fontSize: 28,
    color: colors.primary,
    fontWeight: "900",
    letterSpacing: 3,
  },

  cancelButton: {
    width: "100%",
    marginTop: 22,
    paddingVertical: 17,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    backgroundColor: colors.surfaceElevated,
  },

  buttonPressed: {
    opacity: 0.7,
  },

  cancelText: {
    fontSize: 16,
    fontWeight: "700",
    color: colors.text,
  },

  footer: {
    marginTop: 42,
    fontSize: 10,
    letterSpacing: 2,
    fontWeight: "600",
    color: colors.textMuted,
    textAlign: "center",
  },
});
