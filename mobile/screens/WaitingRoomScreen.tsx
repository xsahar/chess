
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
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";

import { SERVER_URL } from "../config";
import type { RootStackParamList } from "../navigation/types";
import { colors } from "../theme/colors";

type Navigation = NativeStackNavigationProp<
  RootStackParamList,
  "WaitingRoom"
>;

export default function WaitingRoomScreen() {
  const navigation = useNavigation<Navigation>();

  const [status, setStatus] = useState("Connecting...");
  const [hasError, setHasError] = useState(false);

  const rotation = useRef(new Animated.Value(0)).current;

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
    let matched = false;
    let active = true;

    const socket = new WebSocket(`${SERVER_URL}/rooms`);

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

      console.log("Matched! Player ID:", playerID);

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
      console.log("Matchmaking connection closed");

      if (active && !matched) {
        setHasError(true);
        setStatus("Connection closed");
      }
    };

    return () => {
      active = false;
      socket.close();
    };
  }, [navigation]);

  const spin = rotation.interpolate({
    inputRange: [0, 1],
    outputRange: ["0deg", "360deg"],
  });

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" />

      <View style={styles.content}>
        {/* Animated chess emblem */}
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
          {hasError ? "Connection Failed" : "Finding Opponent"}
        </Text>

        <Text style={styles.subtitle}>
          {hasError
            ? "Unable to connect to matchmaking."
            : "Searching for your next challenger..."}
        </Text>

        {/* Matchmaking status card */}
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
                  ? "Matchmaking unavailable"
                  : "Matchmaking in progress"}
              </Text>

              <Text style={styles.statusDescription}>
                {status}
              </Text>
            </View>
          </View>

          <View style={styles.divider} />

          <View style={styles.modeRow}>
            <Text style={styles.modeLabel}>
              GAME MODE
            </Text>

            <Text style={styles.modeValue}>
              Online • 1 vs 1
            </Text>
          </View>
        </View>

        {/* Cancel matchmaking */}
        <Pressable
          style={({ pressed }) => [
            styles.cancelButton,
            pressed && styles.buttonPressed,
          ]}
          onPress={() => navigation.goBack()}
        >
          <Text style={styles.cancelText}>
            {hasError ? "Back to Home" : "Cancel Matchmaking"}
          </Text>
        </Pressable>
        <Text style={styles.footer}>
          GREAT MOVES BEGIN WITH PATIENCE
        </Text>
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
