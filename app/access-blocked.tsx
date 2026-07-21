import { router } from "expo-router";
import { StyleSheet, Text, View } from "react-native";
import { useAuth } from "@/components/auth/auth-provider";
import { Button } from "@/components/ui/button";
import { colors, spacing } from "@/lib/theme";

export default function AccessBlockedScreen() {
  const { logout } = useAuth();

  return (
    <View style={styles.screen}>
      <Text style={styles.title}>Subscription inactive</Text>
      <Text style={styles.body}>
        Your school subscription does not currently allow access. Check billing
        or contact support.
      </Text>
      <Button
        title="View billing"
        onPress={() => router.replace("/(app)/more/billing")}
      />
      <Button
        title="Sign out"
        variant="secondary"
        onPress={async () => {
          await logout();
          router.replace("/login");
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
    padding: spacing.xl,
    justifyContent: "center",
    gap: spacing.md,
  },
  title: {
    fontSize: 22,
    fontWeight: "700",
    color: colors.text,
  },
  body: {
    fontSize: 15,
    color: colors.muted,
    marginBottom: spacing.md,
    lineHeight: 22,
  },
});
