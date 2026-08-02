import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useMemo, useState } from "react";
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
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
import { formatClassLabel } from "@/lib/class-levels";
import { colors, spacing } from "@/lib/theme";
import { arr, num, obj, str, type Row } from "@/lib/types";

type EventScope = "SCHOOL" | "CLASSES";

const ALL = "__all__";

function toDateInput(iso: string | null | undefined) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function formatDisplayDate(iso: string | null | undefined) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

function emptyForm() {
  return {
    name: "",
    description: "",
    amount: "",
    scope: "SCHOOL" as EventScope,
    classIds: [] as string[],
    eventDate: "",
    dueDate: "",
    isActive: true,
  };
}

function parseSummary(row: Row) {
  const s = obj(row.summary);
  return {
    totalApplicable: num(s.totalApplicable),
    paid: num(s.paid),
    partial: num(s.partial),
    unpaid: num(s.unpaid),
    waived: num(s.waived),
  };
}

export default function EventFeesScreen() {
  const qc = useQueryClient();
  const [yearId, setYearId] = useState(ALL);
  const [includeInactive, setIncludeInactive] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [hasPayments, setHasPayments] = useState(false);
  const [form, setForm] = useState(emptyForm());
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  const yearsQuery = useQuery({
    queryKey: ["academic-years"],
    queryFn: () => schoolApi.academicYears.list(),
  });

  const currentYearId = useMemo(() => {
    const years = yearsQuery.data?.academicYears ?? [];
    const current = years.find((y) => y.isCurrent);
    return str(current?.id) || str(years[0]?.id) || "";
  }, [yearsQuery.data]);

  const effectiveYear = yearId === ALL ? currentYearId : yearId;

  const classesQuery = useQuery({
    queryKey: ["classes", effectiveYear],
    queryFn: () => schoolApi.classes.list(effectiveYear || undefined),
    enabled: !!effectiveYear,
  });

  const eventsQuery = useQuery({
    queryKey: ["event-fees", effectiveYear, includeInactive],
    queryFn: () =>
      schoolApi.eventFees.list({
        academicYearId: effectiveYear || undefined,
        includeInactive,
      }),
    enabled: !!effectiveYear,
  });

  const yearOptions = [
    { label: "Current year", value: ALL },
    ...(yearsQuery.data?.academicYears ?? []).map((y) => ({
      label: str(y.name),
      value: str(y.id),
    })),
  ];

  const yearClasses = useMemo(
    () =>
      (classesQuery.data?.classes ?? []).map((c) => ({
        id: str(c.id),
        label: formatClassLabel(str(c.classLevel), str(c.section) || null),
      })),
    [classesQuery.data],
  );

  function openCreate() {
    setEditingId(null);
    setHasPayments(false);
    setForm(emptyForm());
    setFormError("");
    setDialogOpen(true);
  }

  function openEdit(event: Row) {
    const summary = parseSummary(event);
    setHasPayments(summary.paid + summary.partial + summary.waived > 0);
    setEditingId(str(event.id));
    const classes = arr(event.classes);
    setForm({
      name: str(event.name),
      description: event.description ? str(event.description) : "",
      amount: String(num(event.amount) || event.amount || ""),
      scope: event.scope === "CLASSES" ? "CLASSES" : "SCHOOL",
      classIds: classes.map((c) => str(c.classId || c.id)),
      eventDate: toDateInput(str(event.eventDate) || null),
      dueDate: toDateInput(str(event.dueDate) || null),
      isActive: event.isActive !== false,
    });
    setFormError("");
    setDialogOpen(true);
  }

  function toggleClassId(classId: string) {
    setForm((prev) => {
      const has = prev.classIds.includes(classId);
      return {
        ...prev,
        classIds: has
          ? prev.classIds.filter((id) => id !== classId)
          : [...prev.classIds, classId],
      };
    });
  }

  async function onSave() {
    setFormError("");
    const trimmedName = form.name.trim();
    const amount = Number(form.amount);
    if (!trimmedName) {
      setFormError("Name is required.");
      return;
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      setFormError("Amount must be a positive number.");
      return;
    }
    if (form.scope === "CLASSES" && form.classIds.length === 0) {
      setFormError("Select at least one class.");
      return;
    }

    setSaving(true);
    try {
      if (editingId) {
        const updateBody: Record<string, unknown> = {
          name: trimmedName,
          description: form.description.trim() || null,
          amount,
          eventDate: form.eventDate || null,
          dueDate: form.dueDate || null,
          isActive: form.isActive,
        };
        if (!hasPayments) {
          updateBody.scope = form.scope;
          updateBody.classIds =
            form.scope === "CLASSES" ? form.classIds : [];
        }
        await schoolApi.eventFees.update(editingId, updateBody);
      } else {
        await schoolApi.eventFees.create({
          name: trimmedName,
          description: form.description.trim() || null,
          amount,
          scope: form.scope,
          classIds: form.scope === "CLASSES" ? form.classIds : [],
          eventDate: form.eventDate || null,
          dueDate: form.dueDate || null,
          academicYearId: effectiveYear,
        });
      }
      setDialogOpen(false);
      await qc.invalidateQueries({ queryKey: ["event-fees"] });
    } catch (err) {
      setFormError(handleApiError(err, "Failed to save event fee"));
    } finally {
      setSaving(false);
    }
  }

  function onDeactivate(event: Row) {
    if (event.isActive === false) return;
    Alert.alert("Deactivate", `Deactivate “${str(event.name)}”?`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Deactivate",
        style: "destructive",
        onPress: () => {
          void (async () => {
            try {
              await schoolApi.eventFees.deactivate(str(event.id));
              await qc.invalidateQueries({ queryKey: ["event-fees"] });
            } catch (err) {
              Alert.alert(
                "Error",
                handleApiError(err, "Failed to deactivate event fee"),
              );
            }
          })();
        },
      },
    ]);
  }

  const loadError = eventsQuery.error
    ? handleApiError(eventsQuery.error, "Failed to load event fees")
    : "";

  return (
    <View style={styles.screen}>
      <View style={styles.filters}>
        <ChipSelect
          options={yearOptions}
          value={yearId}
          onChange={setYearId}
        />
        <View style={styles.switchRow}>
          <Text style={styles.switchLabel}>Show inactive</Text>
          <Switch value={includeInactive} onValueChange={setIncludeInactive} />
        </View>
        <Button title="Add event fee" onPress={openCreate} />
      </View>

      <ScreenState
        loading={eventsQuery.isLoading || yearsQuery.isLoading}
        error={loadError}
        empty={
          !eventsQuery.isLoading &&
          (eventsQuery.data?.eventFees.length ?? 0) === 0
        }
        emptyLabel="No event fees yet."
      />

      <ScrollView contentContainerStyle={styles.list}>
        {(eventsQuery.data?.eventFees ?? []).map((event) => {
          const summary = parseSummary(event);
          const classes = arr(event.classes);
          return (
            <Card key={str(event.id)}>
              <View style={styles.rowBetween}>
                <Text style={styles.title}>{str(event.name)}</Text>
                {event.isActive === false ? (
                  <Text style={styles.inactiveBadge}>Inactive</Text>
                ) : null}
              </View>
              <Text style={styles.meta}>
                ₹{Number(event.amount).toLocaleString("en-IN")} ·{" "}
                {event.scope === "CLASSES"
                  ? classes
                      .map((c) =>
                        str(c.label) ||
                        formatClassLabel(
                          str(c.classLevel),
                          str(c.section) || null,
                        ),
                      )
                      .join(", ") || "Selected classes"
                  : "Whole school"}
              </Text>
              <Text style={styles.meta}>
                Due {formatDisplayDate(str(event.dueDate) || null)} · Paid{" "}
                {summary.paid}/{summary.totalApplicable}
              </Text>
              <View style={styles.actions}>
                <Button
                  title="Register"
                  onPress={() =>
                    router.push(`/(app)/more/event-fees/${str(event.id)}`)
                  }
                />
                <Button
                  title="Edit"
                  variant="secondary"
                  onPress={() => openEdit(event)}
                />
                {event.isActive !== false ? (
                  <Button
                    title="Deactivate"
                    variant="danger"
                    onPress={() => onDeactivate(event)}
                  />
                ) : null}
              </View>
            </Card>
          );
        })}
      </ScrollView>

      <Modal visible={dialogOpen} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <ScrollView
            style={styles.modalScroll}
            contentContainerStyle={styles.modalCard}
            keyboardShouldPersistTaps="handled"
          >
            <Text style={styles.title}>
              {editingId ? "Edit event fee" : "New event fee"}
            </Text>
            <TextField
              label="Name"
              value={form.name}
              onChangeText={(name) => setForm((p) => ({ ...p, name }))}
            />
            <TextField
              label="Description"
              value={form.description}
              onChangeText={(description) =>
                setForm((p) => ({ ...p, description }))
              }
            />
            <TextField
              label="Amount (₹)"
              keyboardType="decimal-pad"
              value={form.amount}
              onChangeText={(amount) => setForm((p) => ({ ...p, amount }))}
            />
            <ChipSelect
              label="Scope"
              options={[
                { label: "Whole school", value: "SCHOOL" },
                { label: "Selected classes", value: "CLASSES" },
              ]}
              value={form.scope}
              onChange={(scope) =>
                setForm((p) => ({
                  ...p,
                  scope: scope as EventScope,
                  classIds: scope === "SCHOOL" ? [] : p.classIds,
                }))
              }
            />
            {form.scope === "CLASSES" ? (
              <View style={styles.classList}>
                <Text style={styles.switchLabel}>Classes</Text>
                {yearClasses.map((c) => {
                  const selected = form.classIds.includes(c.id);
                  return (
                    <Pressable
                      key={c.id}
                      style={[styles.classChip, selected && styles.classChipOn]}
                      onPress={() => toggleClassId(c.id)}
                      disabled={hasPayments}
                    >
                      <Text
                        style={[
                          styles.classChipText,
                          selected && styles.classChipTextOn,
                        ]}
                      >
                        {c.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            ) : null}
            <TextField
              label="Event date (YYYY-MM-DD)"
              value={form.eventDate}
              onChangeText={(eventDate) =>
                setForm((p) => ({ ...p, eventDate }))
              }
            />
            <TextField
              label="Due date (YYYY-MM-DD)"
              value={form.dueDate}
              onChangeText={(dueDate) => setForm((p) => ({ ...p, dueDate }))}
            />
            {editingId ? (
              <View style={styles.switchRow}>
                <Text style={styles.switchLabel}>Active</Text>
                <Switch
                  value={form.isActive}
                  onValueChange={(isActive) =>
                    setForm((p) => ({ ...p, isActive }))
                  }
                />
              </View>
            ) : null}
            {formError ? <Text style={styles.error}>{formError}</Text> : null}
            <Button title="Save" loading={saving} onPress={onSave} />
            <Button
              title="Cancel"
              variant="ghost"
              onPress={() => setDialogOpen(false)}
            />
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  filters: { padding: spacing.lg, gap: spacing.md },
  list: { paddingHorizontal: spacing.lg, paddingBottom: 40, gap: spacing.md },
  title: { fontSize: 16, fontWeight: "700", color: colors.text, flex: 1 },
  meta: { fontSize: 13, color: colors.muted },
  actions: { flexDirection: "row", gap: spacing.sm, flexWrap: "wrap" },
  rowBetween: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  inactiveBadge: {
    fontSize: 11,
    fontWeight: "700",
    color: colors.muted,
    backgroundColor: "#F1F5F9",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  switchRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  switchLabel: { fontSize: 14, fontWeight: "600", color: colors.text },
  error: { color: colors.danger, fontSize: 13 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.4)",
    justifyContent: "flex-end",
  },
  modalScroll: { maxHeight: "90%" },
  modalCard: {
    backgroundColor: colors.card,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    padding: spacing.xl,
    gap: spacing.md,
    paddingBottom: 40,
  },
  classList: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  classChip: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
  },
  classChipOn: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  classChipText: { fontSize: 13, color: colors.text, fontWeight: "500" },
  classChipTextOn: { color: colors.primaryText },
});
