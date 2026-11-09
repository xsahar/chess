
import React from "react";
import {
  Modal,
  View,
  Text,
  Pressable,
  StyleSheet,
} from "react-native";
import { colors } from "../theme/colors";

type Props = {
  visible: boolean;
  result: "win" | "lose" | "draw";
  reason: string;
  onPlayAgain: () => void;
};

export default function GameOverModal({
  visible,
  result,
  reason,
  onPlayAgain,
}: Props) {
  const isWin = result === "win";
  const isDraw = result === "draw";

  const title = isDraw
    ? "It's a Draw!"
    : isWin
      ? "Victory!"
      : "Defeat";

  const symbol = isDraw ? "♔" : isWin ? "♛" : "♟";

  const subtitle = isDraw
    ? "A well-fought match."
    : isWin
      ? "You conquered the board."
      : "Every match makes you stronger.";

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={() => {}}
    >
      <View style={styles.overlay}>
        <View style={styles.card}>
          <Text style={styles.symbol}>{symbol}</Text>

          <Text style={styles.title}>{title}</Text>

          <Text style={styles.subtitle}>
          {reason ? `${reason}- ${subtitle}`: subtitle}
          </Text>

          <View style={styles.divider} />

          <Text style={styles.resultLabel}>
            MATCH COMPLETE
          </Text>

          <Pressable
            style={styles.playButton}
            onPress={onPlayAgain}
          >
            <Text style={styles.playButtonText}>
              Play Again
            </Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.8)",
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },

  card: {
    width: "100%",
    maxWidth: 360,
    backgroundColor: colors.surface,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 32,
    alignItems: "center",
  },

  symbol: {
    fontSize: 68,
    color: colors.primary,
    marginBottom: 14,
  },

  title: {
    fontSize: 34,
    fontWeight: "800",
    color: colors.text,
    marginBottom: 8,
  },

  subtitle: {
    fontSize: 15,
    color: colors.textSecondary,
    textAlign: "center",
    marginBottom: 26,
  },

  divider: {
    width: "100%",
    height: 1,
    backgroundColor: colors.border,
    marginBottom: 22,
  },

  resultLabel: {
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 3,
    color: colors.textMuted,
    marginBottom: 26,
  },

  playButton: {
    width: "100%",
    backgroundColor: colors.primary,
    paddingVertical: 16,
    borderRadius: 14,
    alignItems: "center",
  },

  playButtonText: {
    color: colors.background,
    fontSize: 17,
    fontWeight: "800",
  },
});
