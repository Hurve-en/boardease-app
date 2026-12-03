import Constants from "expo-constants";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import { getAccessToken, onBeforeSignOut } from "./auth";
import { firstPageCache } from "./firstPageCache";
import { api } from "./api";

export type Notice = {
  id: number;
  billId: string;
  kind: string;
  eventKey: string;
  title: string;
  body: string;
  readAt: string | null;
  createdAt: string;
};

export type Inbox = { items: Notice[]; unread: number; next: number | null };

const firstPage = firstPageCache((token) =>
  api<Inbox>("/api/notifications", {
    headers: { Authorization: `Bearer ${token}` },
  }),
);

export async function loadInbox(signal?: AbortSignal, before?: number, force = false) {
  if (before) return api<Inbox>(`/api/notifications?before=${before}`, { signal });
  const token = await getAccessToken();
  if (!token || signal?.aborted) throw new Error("Inbox unavailable.");
  // A screen losing focus must not cancel the request shared with the badge.
  return firstPage.load(token, force);
}

// ---- Push notifications ----

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

export async function registerForPush(): Promise<string | null> {
  if (!Device.isDevice) return null;
  // Expo Go on Android does not support remote push notification setup.
  if (Constants.expoGoConfig) return null;

  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync("default", {
      name: "default",
      importance: 5 as any, // 5 = MAX (avoids Notifications.AndroidImportance)
    });
  }

  const { status } = await Notifications.requestPermissionsAsync();
  if (status !== "granted") return null;

  const projectId =
    Constants.expoConfig?.extra?.eas?.projectId ??
    Constants.easConfig?.projectId;
  return (await Notifications.getExpoPushTokenAsync({ projectId })).data;
}

let savedToken: string | null = null;

export const savePushToken = (token: string) => {
  // Remembered before the request, in case it saves but the reply is lost.
  savedToken = token;
  return api("/api/push-token", {
    method: "POST",
    body: JSON.stringify({ token, platform: Platform.OS }),
  });
};

export const removePushToken = (token: string) =>
  api("/api/push-token", {
    method: "DELETE",
    body: JSON.stringify({ token }),
  });

// Stop this device receiving the outgoing account's alerts.
// The server may hold this device's token from before registration finished.
async function currentToken() {
  if (savedToken) return savedToken;
  if (!Device.isDevice || Constants.expoGoConfig) return null;
  const projectId =
    Constants.expoConfig?.extra?.eas?.projectId ??
    Constants.easConfig?.projectId;
  return (await Notifications.getExpoPushTokenAsync({ projectId })).data;
}

onBeforeSignOut(() =>
  Promise.allSettled([
    currentToken().then((token) => (token ? removePushToken(token) : null)),
    Notifications.dismissAllNotificationsAsync(),
  ]),
);

export async function markRead(id: number) {
  await api("/api/notifications", {
    method: "PATCH",
    body: JSON.stringify({ id }),
  });
  firstPage.clear();
}
