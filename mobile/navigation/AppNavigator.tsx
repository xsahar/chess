
import { NavigationContainer, DarkTheme } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";

import HomeScreen from "../screens/HomeScreen";
import WaitingRoomScreen from "../screens/WaitingRoomScreen";
import GameScreen from "../screens/GameScreen";

import type { RootStackParamList } from "./types";
import { colors } from "../theme/colors";

const Stack = createNativeStackNavigator<RootStackParamList>();

const navigationTheme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    background: colors.background,
    card: colors.surface,
    text: colors.text,
    border: colors.border,
    primary: colors.primary,
  },
};

export default function AppNavigator() {
  return (
    <NavigationContainer theme={navigationTheme}>
      <Stack.Navigator
        initialRouteName="Home"
       screenOptions={{
  headerShown: false,
  animation: "none",
  contentStyle: {
    backgroundColor: colors.background,
  },
}}
      >
        <Stack.Screen
          name="Home"
          component={HomeScreen}
        />

        <Stack.Screen
          name="WaitingRoom"
          component={WaitingRoomScreen}
        />

        <Stack.Screen
          name="Game"
          component={GameScreen}
        />
      </Stack.Navigator>
    </NavigationContainer>
  );
}
