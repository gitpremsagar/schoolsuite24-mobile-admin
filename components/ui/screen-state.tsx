import {
  ActivityIndicator,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { colors, spacing } from "@/lib/theme";

export function ScreenState({
  loading,
  error,
  empty,
  emptyLabel = "Nothing here yet.",
}: {
  loading?: boolean;
  error?: string;
  empty?: boolean;
  emptyLabel?: string;
}) {
  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }
  if (error) {
    return (
      <View style={styles.center}>
        <Text style={styles.error}>{error}</Text>
      </View>
    );
  }
  if (empty) {
    return (
      <View style={styles.center}>
        <Text style={styles.muted}>{emptyLabel}</Text>
      </View>
    );
  }
  return null;
}

const styles = StyleSheet.create({
  center: {
    paddingVertical: spacing.xl,
    alignItems: "center",
    justifyContent: "center",
  },
  error: {
    color: colors.danger,
    fontSize: 14,
    textAlign: "center",
  },
  muted: {
    color: colors.muted,
    fontSize: 14,
    textAlign: "center",
  },
});
