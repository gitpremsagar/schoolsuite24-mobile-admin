import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import {
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ChipSelect } from "@/components/ui/chip-select";
import { ScreenState } from "@/components/ui/screen-state";
import { TextField } from "@/components/ui/text-field";
import { handleApiError } from "@/lib/api/errors";
import { schoolApi } from "@/lib/api/school";
import { colors, spacing } from "@/lib/theme";
import { str } from "@/lib/types";

function currentYearMonth() {
  const now = new Date();
  return { year: now.getFullYear(), month: now.getMonth() + 1 };
}

function monthLabel(year: number, month: number) {
  return new Date(year, month - 1, 1).toLocaleString("en-IN", {
    month: "long",
    year: "numeric",
  });
}

function localDateInput(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function formatHolidayDate(isoDate: string) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!m) return isoDate;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return d.toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

const MONTHS = Array.from({ length: 12 }, (_, i) => ({
  label: new Date(2000, i, 1).toLocaleString("en-IN", { month: "short" }),
  value: String(i + 1),
}));

export default function HolidaysScreen() {
  const qc = useQueryClient();
  const initial = currentYearMonth();
  const [year, setYear] = useState(initial.year);
  const [month, setMonth] = useState(initial.month);
  const [showForm, setShowForm] = useState(false);
  const [date, setDate] = useState(localDateInput());
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const query = useQuery({
    queryKey: ["holidays", year, month],
    queryFn: () => schoolApi.holidays.list(year, month),
  });

  const yearOptions = useMemo(() => {
    const y = initial.year;
    return [y - 1, y, y + 1].map((v) => ({ label: String(v), value: String(v) }));
  }, [initial.year]);

  const loadError = query.error
    ? handleApiError(query.error, "Failed to load holidays")
    : "";

  async function invalidateAttendance() {
    await Promise.all([
      qc.invalidateQueries({ queryKey: ["holidays"] }),
      qc.invalidateQueries({ queryKey: ["attendance"] }),
      qc.invalidateQueries({ queryKey: ["attendance-students"] }),
      qc.invalidateQueries({ queryKey: ["attendance-students-holidays"] }),
      qc.invalidateQueries({ queryKey: ["staff-attendance"] }),
    ]);
  }

  async function onCreate() {
    if (!date) {
      setError("Pick a date (YYYY-MM-DD).");
      return;
    }
    setSaving(true);
    setError("");
    try {
      await schoolApi.holidays.create({
        date,
        name: name.trim() || null,
      });
      setName("");
      setShowForm(false);
      const [y, m] = date.split("-").map(Number);
      if (y && m) {
        setYear(y);
        setMonth(m);
      }
      await invalidateAttendance();
    } catch (err) {
      setError(handleApiError(err, "Failed to declare holiday"));
    } finally {
      setSaving(false);
    }
  }

  function onDelete(id: string) {
    Alert.alert("Remove holiday", "Remove this declared holiday?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Remove",
        style: "destructive",
        onPress: () => {
          void (async () => {
            try {
              await schoolApi.holidays.remove(id);
              await invalidateAttendance();
            } catch (err) {
              Alert.alert(
                "Error",
                handleApiError(err, "Failed to remove holiday"),
              );
            }
          })();
        },
      },
    ]);
  }

  function shiftMonth(delta: number) {
    const d = new Date(year, month - 1 + delta, 1);
    setYear(d.getFullYear());
    setMonth(d.getMonth() + 1);
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <View style={styles.navRow}>
        <Button title="‹" variant="secondary" onPress={() => shiftMonth(-1)} />
        <Text style={styles.monthTitle}>{monthLabel(year, month)}</Text>
        <Button title="›" variant="secondary" onPress={() => shiftMonth(1)} />
      </View>

      <ChipSelect
        label="Year"
        options={yearOptions}
        value={String(year)}
        onChange={(v) => setYear(Number(v))}
      />
      <ChipSelect
        label="Month"
        options={MONTHS}
        value={String(month)}
        onChange={(v) => setMonth(Number(v))}
      />

      <Button
        title={showForm ? "Cancel" : "Add holiday"}
        variant={showForm ? "secondary" : "primary"}
        onPress={() => {
          setShowForm((v) => !v);
          setError("");
        }}
      />

      {showForm ? (
        <Card title="Declare holiday">
          <TextField
            label="Date (YYYY-MM-DD)"
            value={date}
            onChangeText={setDate}
            placeholder="2026-08-15"
          />
          <TextField
            label="Name (optional)"
            value={name}
            onChangeText={setName}
            placeholder="Independence Day"
          />
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <Button title="Declare" loading={saving} onPress={onCreate} />
        </Card>
      ) : null}

      <ScreenState
        loading={query.isLoading}
        error={loadError}
        empty={!query.isLoading && (query.data?.holidays.length ?? 0) === 0}
        emptyLabel="No holidays this month."
      />

      {(query.data?.holidays ?? []).map((h) => (
        <Card key={h.id}>
          <Text style={styles.title}>{formatHolidayDate(h.date)}</Text>
          <Text style={styles.meta}>{h.name || "Holiday"}</Text>
          {h.createdBy?.name ? (
            <Text style={styles.meta}>Added by {h.createdBy.name}</Text>
          ) : null}
          <Button
            title="Remove"
            variant="danger"
            onPress={() => onDelete(h.id)}
          />
        </Card>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing.lg, gap: spacing.md, paddingBottom: 40 },
  navRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  monthTitle: {
    flex: 1,
    textAlign: "center",
    fontSize: 17,
    fontWeight: "700",
    color: colors.text,
  },
  title: { fontSize: 16, fontWeight: "700", color: colors.text },
  meta: { fontSize: 13, color: colors.muted },
  error: { color: colors.danger, fontSize: 13 },
});
