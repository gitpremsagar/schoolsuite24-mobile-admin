import { Stack } from "expo-router";
import { colors } from "@/lib/theme";

export default function StudentsLayout() {
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: colors.card },
        headerTintColor: colors.text,
        contentStyle: { backgroundColor: colors.bg },
      }}
    >
      <Stack.Screen name="index" options={{ title: "Students" }} />
      <Stack.Screen name="create" options={{ title: "Add student" }} />
      <Stack.Screen name="[id]/index" options={{ title: "Student" }} />
      <Stack.Screen name="[id]/edit" options={{ title: "Edit student" }} />
    </Stack>
  );
}
