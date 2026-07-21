import { useQuery } from "@tanstack/react-query";
import { RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { useAuth } from "@/components/auth/auth-provider";
import { Card } from "@/components/ui/card";
import { ScreenState } from "@/components/ui/screen-state";
import { handleApiError } from "@/lib/api/errors";
import { schoolApi } from "@/lib/api/school";
import { colors, spacing } from "@/lib/theme";
import { formatMoney, num, obj, str } from "@/lib/types";

export default function HomeScreen() {
  const { user } = useAuth();
  const query = useQuery({
    queryKey: ["dashboard"],
    queryFn: () => schoolApi.dashboard(),
  });

  const error = query.error
    ? handleApiError(query.error, "Failed to load dashboard")
    : "";
  const data = query.data;
  const subscription = obj(data?.subscription);

  const cards = [
    { label: "Students", value: num(data?.students) },
    { label: "Staff", value: num(data?.staff) },
    { label: "Classes", value: num(data?.classes) },
    { label: "Active enrollments", value: num(data?.activeEnrollments) },
    {
      label: "Students present today",
      value: num(data?.studentAttendanceToday),
    },
    { label: "Staff present today", value: num(data?.staffAttendanceToday) },
  ];

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl
          refreshing={query.isRefetching}
          onRefresh={() => void query.refetch()}
          tintColor={colors.primary}
        />
      }
    >
      <View>
        <Text style={styles.hello}>Hello, {user?.name?.split(" ")[0]}</Text>
        <Text style={styles.sub}>Overview of your school today.</Text>
      </View>

      <ScreenState loading={query.isLoading} error={error} />

      {!query.isLoading && !error ? (
        <>
          <View style={styles.grid}>
            {cards.map((c) => (
              <Card key={c.label} style={styles.metric}>
                <Text style={styles.metricLabel}>{c.label}</Text>
                <Text style={styles.metricValue}>
                  {c.value.toLocaleString("en-IN")}
                </Text>
              </Card>
            ))}
          </View>

          <Card title="Subscription" subtitle="Current billing status">
            <Text style={styles.row}>
              Status:{" "}
              <Text style={styles.strong}>
                {str(subscription.status) || "—"}
              </Text>
            </Text>
            <Text style={styles.row}>
              Access:{" "}
              <Text style={styles.strong}>
                {subscription.isAccessEnabled ? "On" : "Off"}
              </Text>
            </Text>
            <Text style={styles.row}>
              Price / student:{" "}
              <Text style={styles.strong}>
                {formatMoney(num(subscription.pricePerStudent))}
              </Text>
            </Text>
            <Text style={styles.row}>
              Amount due:{" "}
              <Text style={styles.strong}>
                {formatMoney(num(data?.dueAmount))}
              </Text>
            </Text>
          </Card>
        </>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing.lg, gap: spacing.lg },
  hello: { fontSize: 22, fontWeight: "700", color: colors.text },
  sub: { fontSize: 14, color: colors.muted, marginTop: 4 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.md },
  metric: { width: "47%", flexGrow: 1 },
  metricLabel: { fontSize: 12, color: colors.muted },
  metricValue: { fontSize: 24, fontWeight: "700", color: colors.text },
  row: { fontSize: 14, color: colors.muted },
  strong: { color: colors.text, fontWeight: "600" },
});
