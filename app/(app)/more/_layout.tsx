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
      <Stack.Screen name="classes/index" options={{ title: "Classes" }} />
      <Stack.Screen name="classes/[id]" options={{ title: "Class" }} />
      <Stack.Screen name="subjects" options={{ title: "Subjects" }} />
      <Stack.Screen name="exams/index" options={{ title: "Exams" }} />
      <Stack.Screen name="exams/[id]" options={{ title: "Exam" }} />
      <Stack.Screen name="event-fees/index" options={{ title: "Event fees" }} />
      <Stack.Screen name="event-fees/[eventId]" options={{ title: "Event register" }} />
      <Stack.Screen name="holidays" options={{ title: "Holidays" }} />
      <Stack.Screen name="staff/index" options={{ title: "Staff" }} />
      <Stack.Screen name="staff/create" options={{ title: "Add staff" }} />
      <Stack.Screen name="staff/[id]/index" options={{ title: "Staff" }} />
      <Stack.Screen name="staff/[id]/edit" options={{ title: "Edit staff" }} />
      <Stack.Screen name="staff-qr" options={{ title: "Staff punch QR" }} />
      <Stack.Screen name="billing" options={{ title: "Billing" }} />
      <Stack.Screen name="settings" options={{ title: "Settings" }} />
    </Stack>
  );
}
