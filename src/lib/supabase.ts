import AsyncStorage from "@react-native-async-storage/async-storage";
import { secureStorage } from "./secureStorage";
import { createClient } from "@supabase/supabase-js";
import { Platform } from "react-native";

const url = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim();
const key = process.env.EXPO_PUBLIC_SUPABASE_KEY?.trim();

const storageKey = url ? `sb-${new URL(url).hostname.split(".")[0]}-auth-token` : undefined;

const webStorage = {
  getItem: async (storageKey: string) =>
    typeof window === "undefined"
      ? null
      : window.localStorage.getItem(storageKey),
  setItem: async (storageKey: string, value: string) => {
    if (typeof window !== "undefined") {
      window.localStorage.setItem(storageKey, value);
    }
  },
  removeItem: async (storageKey: string) => {
    if (typeof window !== "undefined") {
      window.localStorage.removeItem(storageKey);
    }
  },
};

export const supabase = url && key ? createClient(url, key, {
  auth: {
    storageKey,
    storage: Platform.OS === "web" ? webStorage : secureStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
}) : null;

// Ends the session on this device when Supabase cannot be reached.
export async function clearStoredSession() {
  if (!storageKey) return;
  const isSession = (key: string) => key === storageKey || key.startsWith(storageKey + "-");
  if (Platform.OS === "web") {
    Object.keys(window.localStorage).filter(isSession).forEach((key) => window.localStorage.removeItem(key));
    return;
  }
  const keys = await AsyncStorage.getAllKeys();
  await AsyncStorage.multiRemove(keys.filter(isSession));
}
