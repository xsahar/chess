
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  StatusBar,
} from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { RootStackParamList } from "../navigation/types";
import { colors } from "../theme/colors";

type Props = NativeStackScreenProps<RootStackParamList, "Home">;

export default function HomeScreen({ navigation }: Props) {
  function handlePlayOnline() {
    navigation.navigate("WaitingRoom", { mode: "quick" });
  }

  function handleCreatePublicGame() {
    navigation.navigate("WaitingRoom", { mode: "create" });
  }

  function handleJoinPublicGame() {
    navigation.navigate("WaitingRoom", { mode: "join" });
  }

  return (
    <View style={styles.container}>
      <StatusBar
        barStyle="light-content"
      />

      <View style={styles.content}>
        {/* Chess emblem */}
        <View style={styles.logoContainer}>
          <Text style={styles.logo}>♞</Text>
        </View>

        {/* App title */}
        <Text style={styles.title}>CHESS</Text>

        <Text style={styles.subtitle}>
          MULTIPLAYER ARENA
        </Text>

        <Text style={styles.description}>
          Every move matters.{"\n"}
          Every match is a new challenge.
        </Text>

        {/* Multiplayer card */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Text style={styles.cardIcon}>♟</Text>

            <View style={styles.cardHeading}>
              <Text style={styles.cardTitle}>
                Online Multiplayer
              </Text>

              <Text style={styles.cardDescription}>
                Challenge another player in a
                real-time chess match.
              </Text>
            </View>
          </View>

          <Pressable
            style={({ pressed }) => [
              styles.playButton,
              pressed && styles.buttonPressed,
            ]}
            onPress={handlePlayOnline}
          >
            <Text style={styles.playButtonText}>
              Quick Match
            </Text>
            <Text style={styles.arrow}>→</Text>
          </Pressable>

          <View style={styles.secondaryActions}>
            <Pressable
              style={({ pressed }) => [
                styles.secondaryButton,
                pressed && styles.buttonPressed,
              ]}
              onPress={handleCreatePublicGame}
            >
              <Text style={styles.secondaryButtonText}>Create Invite</Text>
            </Pressable>

            <Pressable
              style={({ pressed }) => [
                styles.secondaryButton,
                pressed && styles.buttonPressed,
              ]}
              onPress={handleJoinPublicGame}
            >
              <Text style={styles.secondaryButtonText}>Join With Code</Text>
            </Pressable>
          </View>
        </View>

        <Text style={styles.footer}>
          THINK  •  STRATEGIZE  •  CONQUER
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

  logoContainer: {
    width: 110,
    height: 110,
    borderRadius: 28,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.primary,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 28,
  },

  logo: {
    fontSize: 70,
    color: colors.primary,
    includeFontPadding: false,
  },

  title: {
    fontSize: 46,
    fontWeight: "900",
    letterSpacing: 7,
    color: colors.text,
  },

  subtitle: {
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 4,
    color: colors.primary,
    marginTop: 6,
  },

  description: {
    fontSize: 15,
    lineHeight: 24,
    textAlign: "center",
    color: colors.textSecondary,
    marginTop: 22,
    marginBottom: 48,
  },

  card: {
    width: "100%",
    backgroundColor: colors.surface,
    borderRadius: 22,
    padding: 22,
    borderWidth: 1,
    borderColor: colors.border,
  },

  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 26,
  },

  cardIcon: {
    fontSize: 36,
    color: colors.primary,
    marginRight: 16,
  },

  cardHeading: {
    flex: 1,
  },

  cardTitle: {
    fontSize: 19,
    fontWeight: "700",
    color: colors.text,
    marginBottom: 7,
  },

  cardDescription: {
    fontSize: 14,
    lineHeight: 21,
    color: colors.textSecondary,
  },

  playButton: {
    backgroundColor: colors.primary,
    borderRadius: 14,
    paddingVertical: 17,
    paddingHorizontal: 20,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 12,
  },

  secondaryActions: {
    flexDirection: "row",
    gap: 10,
    marginTop: 16,
  },

  secondaryButton: {
    flex: 1,
    backgroundColor: colors.surfaceElevated,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: "center",
    borderWidth: 1,
    borderColor: colors.border,
  },

  secondaryButtonText: {
    color: colors.primaryLight,
    fontWeight: "700",
    fontSize: 13,
  },

  buttonPressed: {
    opacity: 0.8,
  },

  playButtonText: {
    fontSize: 17,
    fontWeight: "800",
    color: colors.background,
  },

  arrow: {
    fontSize: 22,
    color: colors.background,
    fontWeight: "700",
  },

  footer: {
    marginTop: 44,
    fontSize: 10,
    fontWeight: "600",
    letterSpacing: 2,
    color: colors.textMuted,
    textAlign: "center",
  },
});
