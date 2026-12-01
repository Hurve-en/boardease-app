import { Tabs } from "expo-router";

export default function AdminTabsLayout() {
	return (
		<Tabs
			screenOptions={{
				headerShown: false,
				tabBarStyle: { display: "none" },
			}}
		>
			<Tabs.Screen name="admin" />
			<Tabs.Screen name="admin-payments" />
			<Tabs.Screen name="admin-account" />
		</Tabs>
	);
}
