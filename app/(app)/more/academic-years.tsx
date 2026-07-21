import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import {
  Alert,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from "react-native";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ScreenState } from "@/components/ui/screen-state";
import { TextField } from "@/components/ui/text-field";
import { handleApiError } from "@/lib/api/errors";
import { schoolApi } from "@/lib/api/school";
import { colors, spacing } from "@/lib/theme";
import { str } from "@/lib/types";

function fmtDate(v: unknown): string {
  const s = str(v);
  if (!s) return "—";
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? "—" : d.toLocaleDateString("en-IN");
}

export default function AcademicYearsScreen() {
  const qc = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState({
    name: "",
    startDate: "",
    endDate: "",
    isCurrent: true,
  });

  const query = useQuery({
    queryKey: ["academic-years"],
    queryFn: () => schoolApi.academicYears.list(),
  });

  const loadError = query.error
    ? handleApiError(query.error, "Failed to load academic years")
    : "";

  async function onCreate() {
    if (!form.name || !form.startDate || !form.endDate) {
      setError("Name, start date, and end date are required (YYYY-MM-DD).");
      return;
    }
    setSaving(true);
    setError("");
    try {
      await schoolApi.academicYears.create(form);
      setForm({ name: "", startDate: "", endDate: "", isCurrent: false });
      setShowForm(false);
      await qc.invalidateQueries({ queryKey: ["academic-years"] });
    } catch (err) {
      setError(handleApiError(err, "Failed to create academic year"));
    } finally {
      setSaving(false);
    }
  }

  async function setCurrent(id: string) {
    try {
      await schoolApi.academicYears.update(id, { isCurrent: true });
      await qc.invalidateQueries({ queryKey: ["academic-years"] });
    } catch (err) {
      Alert.alert("Error", handleApiError(err, "Failed to set current year"));
    }
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Button
        title={showForm ? "Cancel" : "Add academic year"}
        variant={showForm ? "secondary" : "primary"}
        onPress={() => setShowForm((v) => !v)}
      />

      {showForm ? (
        <Card title="New academic year">
          <TextField
            label="Name"
            placeholder="2025-26"
            value={form.name}
            onChangeText={(name) => setForm((p) => ({ ...p, name }))}
          />
          <TextField
            label="Start date (YYYY-MM-DD)"
            value={form.startDate}
            onChangeText={(startDate) => setForm((p) => ({ ...p, startDate }))}
          />
          <TextField
            label="End date (YYYY-MM-DD)"
            value={form.endDate}
            onChangeText={(endDate) => setForm((p) => ({ ...p, endDate }))}
          />
          <View style={styles.switchRow}>
            <Text style={styles.switchLabel}>Set as current</Text>
            <Switch
              value={form.isCurrent}
              onValueChange={(isCurrent) =>
                setForm((p) => ({ ...p, isCurrent }))
              }
            />
          </View>
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <Button title="Create" loading={saving} onPress={onCreate} />
        </Card>
      ) : null}

      <ScreenState
        loading={query.isLoading}
        error={loadError}
        empty={!query.isLoading && (query.data?.academicYears.length ?? 0) === 0}
        emptyLabel="No academic years yet."
      />

      {(query.data?.academicYears ?? []).map((y) => (
        <Card key={str(y.id)}>
          <View style={styles.rowBetween}>
            <Text style={styles.title}>{str(y.name)}</Text>
            {y.isCurrent ? (
              <Text style={styles.badge}>Current</Text>
            ) : (
              <Button
                title="Set current"
                variant="secondary"
                onPress={() => void setCurrent(str(y.id))}
              />
            )}
          </View>
          <Text style={styles.meta}>
            {fmtDate(y.startDate)} – {fmtDate(y.endDate)}
          </Text>
        </Card>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing.lg, gap: spacing.md, paddingBottom: 40 },
  switchRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  switchLabel: { fontSize: 14, fontWeight: "600", color: colors.text },
  error: { color: colors.danger, fontSize: 13 },
  rowBetween: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  title: { fontSize: 16, fontWeight: "700", color: colors.text, flex: 1 },
  badge: {
    fontSize: 12,
    fontWeight: "700",
    color: colors.primary,
    backgroundColor: "#DBEAFE",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
  },
  meta: { fontSize: 13, color: colors.muted },
});
