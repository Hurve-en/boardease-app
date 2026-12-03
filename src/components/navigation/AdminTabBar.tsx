import ScreenArea from "@/components/ui/ScreenArea";
import { router } from "expo-router";
import { View } from "react-native";
import { InboxTab } from "./InboxTab";
import { TabItem, tabBarStyles } from "./TabItem";

export function AdminTabBar({
  active,
}: {
  active: "dashboard" | "payments" | "notifications" | "profile";
}) {
  return (
      <ScreenArea edges={["bottom"]} style={tabBarStyles.bar}>
        <View
          style={tabBarStyles.tabs}
          accessibilityRole="tablist"
          accessibilityLabel="Admin navigation"
        >
          <TabItem
            label="Dashboard"
            icon="grid-outline"
            activeIcon="grid"
            selected={active === "dashboard"}
            onPress={() => active !== "dashboard" && router.navigate("/admin")}
          />
          <TabItem
            label="Payments"
            icon="card-outline"
            activeIcon="card"
            selected={active === "payments"}
            onPress={() =>
              active !== "payments" && router.navigate("/admin-payments")
            }
          />
          <TabItem
            label="Profile"
            icon="person-outline"
            activeIcon="person"
            selected={active === "profile"}
            onPress={() =>
              active !== "profile" && router.navigate("/admin-account")
            }
          />
          <InboxTab selected={active === "notifications"} />
        </View>
      </ScreenArea>
  );
}
