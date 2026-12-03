import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { AppState } from "react-native";
import { loadInbox } from "@/lib/notifications";
import { TabItem } from "./TabItem";

export function InboxTab({ selected }: { selected: boolean }) {
  const [unread, setUnread] = useState(0);
  useFocusEffect(useCallback(() => {
    const controller = new AbortController();
    async function refresh(force = false) {
      if (AppState.currentState === "background" || AppState.currentState === "inactive") return;
      try {
        const page = await loadInbox(controller.signal, undefined, force);
        if (!controller.signal.aborted) setUnread(page.unread);
      } catch { /* The inbox screen offers a retry if the network is unavailable. */ }
    }
    void refresh();
    const timer = setInterval(() => void refresh(true), 60000);
    return () => { clearInterval(timer); controller.abort(); };
  }, []));
  return (
    <TabItem
      label={unread ? `Inbox (${unread})` : "Inbox"}
      icon="notifications-outline"
      activeIcon="notifications"
      selected={selected}
      onPress={() => {
        if (!selected) router.push("/notifications");
      }}
    />
  );
}
