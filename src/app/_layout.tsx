import { palette } from "@/constants/theme";
import { AuthStateContext } from "@/lib/AuthStateContext";
import { getAuthState, onAuthChange, watchSession, type UserRole } from "@/lib/auth";
import { markRead, registerForPush, savePushToken } from "@/lib/notifications";
import {
	InterTight_400Regular,
	InterTight_500Medium,
	InterTight_600SemiBold,
	InterTight_700Bold,
	useFonts,
} from "@expo-google-fonts/inter-tight";
import * as Notifications from "expo-notifications";
import { StatusBar } from "expo-status-bar";
import { Stack, router } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, Alert, Platform, View } from "react-native";

export const unstable_settings = { anchor: "index" };

// Includes the tap that launched the app. Not available on web.
const useTapResponse =
  Platform.OS === "web" ? () => null : Notifications.useLastNotificationResponse;

export default function RootLayout() {
  const [authState, setAuthState] = useState<{
    signedIn: boolean;
    role: UserRole | null;
  }>({ signedIn: false, role: null });
  const [ready, setReady] = useState(false);
  const [fontsLoaded, fontError] = useFonts({
    InterTight_400Regular,
    InterTight_500Medium,
    InterTight_600SemiBold,
    InterTight_700Bold,
  });

  useEffect(() => {
    let active = true;
    getAuthState()
      .then((state) => {
        if (active) setAuthState(state);
      })
      .catch(() => {
        if (active) setAuthState({ signedIn: false, role: null });
      })
      .finally(() => {
        if (active) setReady(true);
      });
    const unsubscribe = onAuthChange(setAuthState);
    const stopWatching = watchSession();
    return () => {
      active = false;
      unsubscribe();
      stopWatching();
    };
  }, []);

  // Register this device for push once the user is signed in
  useEffect(() => {
    if (!authState.signedIn) return;
    registerForPush()
      .then((token) => {
        if (token) return savePushToken(token);
      })
      .catch((e) => {
        console.warn("push registration failed", e);
        // The server explains how to free a device linked to another account.
        if (e?.status === 409) Alert.alert("Notifications are off", e.message);
      });
  }, [authState.signedIn]);

  // Handle taps on a notification, once the navigator is on screen
  const tap = useTapResponse();
  const appReady = ready && (fontsLoaded || !!fontError);
  useEffect(() => {
    if (!tap || !appReady || !authState.signedIn) return;
    const data = tap.notification.request.content.data as {
      noticeId?: number;
      billId?: string;
    };
    Notifications.clearLastNotificationResponse();
    if (data.noticeId) markRead(data.noticeId).catch(() => {});
    router.push("/notifications");
  }, [tap, appReady, authState.signedIn]);

  if (!ready || (!fontsLoaded && !fontError)) {
    return (
      <View
        style={{
          flex: 1,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: palette.canvas,
        }}
      >
        <ActivityIndicator
          color={palette.primary}
          accessibilityLabel="Loading session"
        />
      </View>
    );
  }

  return (
    <AuthStateContext.Provider value={authState}>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerShown: false,
          animation: "fade",
          contentStyle: { backgroundColor: palette.canvas },
        }}
      >
      <Stack.Protected guard={authState.signedIn && authState.role === "admin"}>
        <Stack.Screen name="(admin)" />
      </Stack.Protected>

      <Stack.Protected guard={authState.signedIn && authState.role !== "admin"}>
        <Stack.Screen name="(tenant)" />
        <Stack.Screen name="dashboard" />
      </Stack.Protected>

      <Stack.Protected guard={authState.signedIn}>
        <Stack.Screen name="notifications" />
        <Stack.Screen name="bill/[billId]" />
        <Stack.Screen name="payment-submission/[billId]" />
      </Stack.Protected>

      <Stack.Protected guard={!authState.signedIn}>
        <Stack.Screen name="login" />
        <Stack.Screen name="register" />
      </Stack.Protected>
      <Stack.Screen name="index" />
      </Stack>
    </AuthStateContext.Provider>
  );
}
