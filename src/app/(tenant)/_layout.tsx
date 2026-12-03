import { Tabs } from "expo-router";

export default function TenantTabsLayout() {
	return (
		<Tabs
			screenOptions={{
				headerShown: false,
				animation: "fade",
				tabBarStyle: { display: "none" },
			}}
		>
			<Tabs.Screen name="home" />
			<Tabs.Screen name="history" />
			<Tabs.Screen name="account" />
		</Tabs>
	);
}
