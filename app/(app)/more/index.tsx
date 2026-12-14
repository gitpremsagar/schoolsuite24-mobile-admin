import { Link, router, type Href } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useAuth } from "@/components/auth/auth-provider";
import { Button } from "@/components/ui/button";
import { colors, spacing } from "@/lib/theme";

const LINKS: Array<{ href: Href; label: string }> = [
  { href: "/(app)/more/academic-years", label: "Academic years" },
  { href: "/(app)/more/classes", label: "Classes" },
  { href: "/(app)/more/subjects", label: "Subjects" },
  { href: "/(app)/more/exams" as Href, label: "Exams" },
  { href: "/(app)/more/event-fees", label: "Event fees" },
  { href: "/(app)/more/holidays", label: "Holidays" },
  { href: "/(app)/more/staff", label: "Staff" },
  { href: "/(app)/more/staff-qr" as Href, label: "Staff punch QR" },
  { href: "/(app)/attendance/id-card-scan" as Href, label: "Scan staff ID card" },
  { href: "/(app)/more/billing", label: "Billing" },
  { href: "/(app)/more/settings", label: "Settings" },
];

export default function MoreScreen() {
  const { user, logout } = useAuth();

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <Text style={styles.name}>{user?.name}</Text>
        <Text style={styles.meta}>{user?.email}</Text>
        <Text style={styles.meta}>School Admin</Text>
      </View>

      <View style={styles.list}>
        {LINKS.map((item) => (
          <Link key={item.label} href={item.href} asChild>
            <Pressable style={styles.row}>
              <Text style={styles.rowLabel}>{item.label}</Text>
              <Text style={styles.chevron}>›</Text>
            </Pressable>
          </Link>
        ))}
      </View>

      <Button
        title="Sign out"
        variant="danger"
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
    padding: spacing.lg,
    gap: spacing.lg,
  },
  header: {
    backgroundColor: colors.card,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: 4,
  },
  name: { fontSize: 18, fontWeight: "700", color: colors.text },
  meta: { fontSize: 13, color: colors.muted },
  list: { gap: spacing.sm },
  row: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.card,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
  },
  rowLabel: { flex: 1, fontSize: 16, fontWeight: "600", color: colors.text },
  chevron: { fontSize: 22, color: colors.muted },
});
