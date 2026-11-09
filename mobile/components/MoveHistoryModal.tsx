
import {
  Modal,
  View,
  Text,
  Pressable,
  ScrollView,
  StyleSheet,
} from "react-native";

import { colors } from "../theme/colors";

type Props = {
  visible: boolean;
  moves: string[];
  onClose: () => void;
};

export default function MoveHistoryModal({
  visible,
  moves,
  onClose,
}: Props) {
  const pairs = [];

  for (let i = 0; i < moves.length; i += 2) {
    pairs.push({
      number: Math.floor(i / 2) + 1,
      white: moves[i],
      black: moves[i + 1] ?? "—",
    });
  }

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <View style={styles.panel}>
          <Text style={styles.heading}>Move History</Text>
          <Text style={styles.subtitle}>
            {moves.length} moves played
          </Text>

          <View style={styles.divider} />

          <View style={styles.tableHeader}>
            <Text style={styles.number}>#</Text>
            <Text style={styles.cellHeading}>WHITE</Text>
            <Text style={styles.cellHeading}>BLACK</Text>
          </View>

          <ScrollView style={styles.scroll}>
            {pairs.length === 0 ? (
              <Text style={styles.empty}>
                No moves yet
              </Text>
            ) : (
              pairs.map(pair => (
                <View
                  key={pair.number}
                  style={styles.moveRow}
                >
                  <Text style={styles.number}>
                    {pair.number}
                  </Text>
                  <Text style={styles.cell}>
                    {pair.white}
                  </Text>
                  <Text style={styles.cell}>
                    {pair.black}
                  </Text>
                </View>
              ))
            )}
          </ScrollView>

          <Pressable
            onPress={onClose}
            style={({ pressed }) => [
              styles.closeButton,
              pressed && { opacity: 0.75 },
            ]}
          >
            <Text style={styles.closeText}>Close</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.75)",
    justifyContent: "center",
    padding: 24,
  },

  panel: {
    backgroundColor: colors.surface,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 22,
    maxHeight: "75%",
  },

  heading: {
    fontSize: 24,
    fontWeight: "800",
    color: colors.text,
  },

  subtitle: {
    fontSize: 13,
    color: colors.textSecondary,
    marginTop: 5,
  },

  divider: {
    height: 1,
    backgroundColor: colors.border,
    marginVertical: 18,
  },

  tableHeader: {
    flexDirection: "row",
    paddingBottom: 12,
  },

  number: {
    width: 40,
    fontSize: 13,
    color: colors.textMuted,
  },

  cellHeading: {
    flex: 1,
    fontSize: 11,
    fontWeight: "700",
    color: colors.textMuted,
    letterSpacing: 1,
  },

  scroll: {
    flexGrow: 0,
  },

  moveRow: {
    flexDirection: "row",
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },

  cell: {
    flex: 1,
    fontSize: 15,
    fontWeight: "600",
    color: colors.text,
  },

  empty: {
    color: colors.textSecondary,
    textAlign: "center",
    paddingVertical: 24,
  },

  closeButton: {
    backgroundColor: colors.primary,
    borderRadius: 14,
    paddingVertical: 15,
    alignItems: "center",
    marginTop: 20,
  },

  closeText: {
    color: colors.background,
    fontSize: 16,
    fontWeight: "800",
  },
});
