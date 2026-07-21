import { useQuery } from "@tanstack/react-query";
import { RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { Card } from "@/components/ui/card";
import { ScreenState } from "@/components/ui/screen-state";
import { handleApiError } from "@/lib/api/errors";
import { schoolApi } from "@/lib/api/school";
import { colors, spacing } from "@/lib/theme";
import { arr, formatMoney, num, obj, str } from "@/lib/types";

function fmtDate(v: unknown): string {
  const s = str(v);
  if (!s) return "—";
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? "—" : d.toLocaleDateString("en-IN");
}

export default function BillingScreen() {
  const query = useQuery({
    queryKey: ["billing"],
    queryFn: () => schoolApi.billing.summary(),
  });

  const error = query.error
    ? handleApiError(query.error, "Failed to load billing")
    : "";
  const data = query.data;
  const subscription = obj(data?.subscription);
  const payments = arr(data?.payments);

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
      <ScreenState loading={query.isLoading} error={error} />

      {!query.isLoading && !error ? (
        <>
          <Card title="Subscription">
            <Text style={styles.row}>
              Status: <Text style={styles.strong}>{str(subscription.status) || "—"}</Text>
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
              Active enrollments:{" "}
              <Text style={styles.strong}>
                {num(data?.activeEnrollments).toLocaleString("en-IN")}
              </Text>
            </Text>
            <Text style={styles.row}>
              Amount due:{" "}
              <Text style={styles.strong}>
                {formatMoney(num(data?.dueAmount))}
              </Text>
            </Text>
            <Text style={styles.row}>
              Trial ends:{" "}
              <Text style={styles.strong}>
                {fmtDate(subscription.trialEndsAt)}
              </Text>
            </Text>
            <Text style={styles.row}>
              Period:{" "}
              <Text style={styles.strong}>
                {fmtDate(subscription.currentPeriodStart)} –{" "}
                {fmtDate(subscription.currentPeriodEnd)}
              </Text>
            </Text>
          </Card>

          <Card title="Payment history">
            {payments.length === 0 ? (
              <Text style={styles.muted}>No payments yet.</Text>
            ) : (
              payments.map((p) => (
                <View key={str(p.id)} style={styles.payment}>
                  <Text style={styles.strong}>
                    {formatMoney(num(p.amount))} · {str(p.status)}
                  </Text>
                  <Text style={styles.muted}>{fmtDate(p.paidAt || p.createdAt)}</Text>
                </View>
              ))
            )}
          </Card>
        </>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing.lg, gap: spacing.lg },
  row: { fontSize: 14, color: colors.muted, marginTop: 4 },
  strong: { color: colors.text, fontWeight: "600" },
  muted: { fontSize: 13, color: colors.muted },
  payment: {
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
});
