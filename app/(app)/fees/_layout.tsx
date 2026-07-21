import { Stack } from "expo-router";
import { colors } from "@/lib/theme";

export default function FeesLayout() {
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: colors.card },
        headerTintColor: colors.text,
        contentStyle: { backgroundColor: colors.bg },
      }}
    >
      <Stack.Screen name="index" options={{ title: "Fees" }} />
    </Stack>
  );
}
