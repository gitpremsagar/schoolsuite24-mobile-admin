import { Stack } from "expo-router";
import { colors } from "@/lib/theme";

export default function MoreLayout() {
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: colors.card },
        headerTintColor: colors.text,
        contentStyle: { backgroundColor: colors.bg },
      }}
    >
      <Stack.Screen name="index" options={{ title: "More" }} />
      <Stack.Screen name="academic-years" options={{ title: "Academic years" }} />
      <Stack.Screen name="classes" options={{ title: "Classes" }} />
      <Stack.Screen name="staff/index" options={{ title: "Staff" }} />
      <Stack.Screen name="staff/create" options={{ title: "Add staff" }} />
      <Stack.Screen name="staff/[id]/index" options={{ title: "Staff" }} />
      <Stack.Screen name="staff/[id]/edit" options={{ title: "Edit staff" }} />
      <Stack.Screen name="billing" options={{ title: "Billing" }} />
      <Stack.Screen name="settings" options={{ title: "Settings" }} />
    </Stack>
  );
}
