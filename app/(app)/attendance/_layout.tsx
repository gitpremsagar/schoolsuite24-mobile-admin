import { Stack } from "expo-router";
import { colors } from "@/lib/theme";

export default function AttendanceLayout() {
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: colors.card },
        headerTintColor: colors.text,
        contentStyle: { backgroundColor: colors.bg },
      }}
    >
      <Stack.Screen name="index" options={{ title: "Attendance" }} />
      <Stack.Screen name="id-card-scan" options={{ title: "Scan ID card" }} />
    </Stack>
  );
}
