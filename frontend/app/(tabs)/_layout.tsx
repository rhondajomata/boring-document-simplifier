import { Tabs } from "expo-router";
import { Feather } from "@expo/vector-icons";
import { theme } from "@/src/theme";

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: theme.brand,
        tabBarInactiveTintColor: theme.textMuted,
        tabBarStyle: {
          backgroundColor: theme.surface,
          borderTopColor: theme.border,
          borderTopWidth: 1,
          height: 78,
          paddingTop: 8,
          paddingBottom: 18,
        },
        tabBarLabelStyle: { fontSize: 11, fontWeight: "600" },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "Dashboard",
          tabBarIcon: ({ color, size }) => <Feather name="home" size={size} color={color} />,
          tabBarButtonTestID: "tab-dashboard",
        }}
      />
      <Tabs.Screen
        name="viewer"
        options={{
          title: "Split Viewer",
          tabBarIcon: ({ color, size }) => <Feather name="layout" size={size} color={color} />,
          tabBarButtonTestID: "tab-viewer",
        }}
      />
      <Tabs.Screen
        name="flags"
        options={{
          title: "Red Flags",
          tabBarIcon: ({ color, size }) => <Feather name="alert-triangle" size={size} color={color} />,
          tabBarButtonTestID: "tab-flags",
        }}
      />
      <Tabs.Screen
        name="chat"
        options={{
          title: "Chat",
          tabBarIcon: ({ color, size }) => <Feather name="message-circle" size={size} color={color} />,
          tabBarButtonTestID: "tab-chat",
        }}
      />
    </Tabs>
  );
}
