import { View, Text, StyleSheet, TouchableOpacity } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { RootStackParamList } from "../navigation/types";

type Props = NativeStackScreenProps<RootStackParamList, "Home">;

export default function HomeScreen({ navigation }: Props) {
  function handlePlayOnline() {
    navigation.navigate("WaitingRoom");
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Chess</Text>
      <Text>Welcome to Multiplayer Chess!</Text>

      <TouchableOpacity
        style={styles.button}
        onPress={handlePlayOnline}
      >
        <Text style={styles.buttonText}>Play Online</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        justifyContent: "center",
        alignItems: "center",
    },
    title: {
        fontSize: 32,
        fontWeight: "bold",
    },

    button: {
        backgroundColor: "#333",
        padding: 15,
        borderRadius: 8,
        marginTop: 20,
    },

    buttonText: {
        color: "white",
        fontSize: 18,
        fontWeight: "bold",
    },

});