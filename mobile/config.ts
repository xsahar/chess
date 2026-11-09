import Constants from "expo-constants";

const debuggerHost =
  Constants.expoConfig?.hostUri ?? Constants.manifest?.debuggerHost ?? "localhost";

const host = debuggerHost.split(":")[0] || "localhost";

export const SERVER_URL = `ws://${host}:8080`;
