import { useQuery } from "@tanstack/react-query";
import { Link, router } from "expo-router";
import { useMemo, useState } from "react";
import { FlatList, Pressable, StyleSheet, Text, View } from "react-native";
import { Button } from "@/components/ui/button";
import { ChipSelect } from "@/components/ui/chip-select";
import { ScreenState } from "@/components/ui/screen-state";
import { handleApiError } from "@/lib/api/errors";
import { schoolApi } from "@/lib/api/school";
import { colors, spacing } from "@/lib/theme";
import { obj, str } from "@/lib/types";

type Filter = "ALL" | "TEACHER" | "EMPLOYEE";

export default function StaffListScreen() {
  const [filter, setFilter] = useState<Filter>("ALL");

  const query = useQuery({
    queryKey: ["staff"],
    queryFn: () => schoolApi.staff.list(),
  });

  const filtered = useMemo(() => {
    const rows = query.data?.staff ?? [];
    if (filter === "ALL") return rows;
    if (filter === "TEACHER") {
      return rows.filter((s) => str(s.staffType) === "TEACHER");
    }
    return rows.filter((s) => str(s.staffType) !== "TEACHER");
  }, [query.data, filter]);

  const error = query.error
    ? handleApiError(query.error, "Failed to load staff")
    : "";

  return (
    <View style={styles.screen}>
      <View style={styles.filters}>
        <ChipSelect
          options={[
            { label: "All", value: "ALL" },
            { label: "Teachers", value: "TEACHER" },
            { label: "Employees", value: "EMPLOYEE" },
          ]}
          value={filter}
          onChange={(v) => setFilter(v as Filter)}
        />
        <Button
          title="Add staff"
          onPress={() => router.push("/(app)/more/staff/create")}
        />
      </View>

      <ScreenState
        loading={query.isLoading}
        error={error}
        empty={!query.isLoading && filtered.length === 0}
        emptyLabel="No staff found."
      />

      {!query.isLoading && !error ? (
        <FlatList
          data={filtered}
          keyExtractor={(item) => str(item.id)}
          contentContainerStyle={styles.list}
          refreshing={query.isRefetching}
          onRefresh={() => void query.refetch()}
          renderItem={({ item }) => {
            const user = obj(item.user);
            return (
              <Link href={`/(app)/more/staff/${str(item.id)}`} asChild>
                <Pressable style={styles.row}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.name}>
                      {str(user.name)}
                      {user.isActive === false ? " (inactive)" : ""}
                    </Text>
                    <Text style={styles.meta}>
                      {str(item.staffType)} · {str(item.employeeCode)}
                    </Text>
                  </View>
                  <Text style={styles.chevron}>›</Text>
                </Pressable>
              </Link>
            );
          }}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  filters: { padding: spacing.lg, gap: spacing.md },
  list: { paddingHorizontal: spacing.lg, paddingBottom: 40, gap: spacing.sm },
  row: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.card,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
  },
  name: { fontSize: 16, fontWeight: "600", color: colors.text },
  meta: { fontSize: 13, color: colors.muted, marginTop: 2 },
  chevron: { fontSize: 22, color: colors.muted },
});
