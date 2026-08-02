import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router, type Href } from "expo-router";
import { useMemo, useState } from "react";
import {
  Alert,
  Modal,
  Pressable,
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
import { CLASS_LEVELS, formatClassLabel } from "@/lib/class-levels";
import { colors, spacing } from "@/lib/theme";
import { num, obj, str, type Row } from "@/lib/types";

const ALL = "__all__";

function teacherNameFromClass(c: Row): string {
  const primary = obj(c.classTeacher);
  if (primary.name) return str(primary.name);
  return "—";
}

export default function ClassesScreen() {
  const qc = useQueryClient();
  const [filterYear, setFilterYear] = useState(ALL);
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState({
    academicYearId: "",
    classLevel: "",
    section: "",
    monthlyFee: "",
  });
  const [assignTarget, setAssignTarget] = useState<Row | null>(null);
  const [assignTeacherId, setAssignTeacherId] = useState("");
  const [editFeeTarget, setEditFeeTarget] = useState<Row | null>(null);
  const [editFee, setEditFee] = useState("");

  const yearsQuery = useQuery({
    queryKey: ["academic-years"],
    queryFn: () => schoolApi.academicYears.list(),
  });
  const teachersQuery = useQuery({
    queryKey: ["staff", "TEACHER"],
    queryFn: () => schoolApi.staff.list("TEACHER"),
  });
  const classesQuery = useQuery({
    queryKey: ["classes", filterYear === ALL ? null : filterYear],
    queryFn: () =>
      schoolApi.classes.list(filterYear === ALL ? undefined : filterYear),
  });

  const yearOptions = [
    { label: "All years", value: ALL },
    ...(yearsQuery.data?.academicYears ?? []).map((y) => ({
      label: str(y.name),
      value: str(y.id),
    })),
  ];

  const levelOptions = CLASS_LEVELS.map((l) => ({ label: l, value: l }));

  const teacherOptions = useMemo(
    () =>
      (teachersQuery.data?.staff ?? []).map((t) => ({
        label: str(obj(t.user).name),
        value: str(t.id),
      })),
    [teachersQuery.data],
  );

  async function onCreate() {
    if (!form.academicYearId || !form.classLevel) {
      setError("Academic year and class level are required.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      await schoolApi.classes.create({
        academicYearId: form.academicYearId,
        classLevel: form.classLevel,
        section: form.section || null,
        monthlyFee:
          form.monthlyFee.trim() === "" ? null : Number(form.monthlyFee),
      });
      setShowForm(false);
      setForm({
        academicYearId: "",
        classLevel: "",
        section: "",
        monthlyFee: "",
      });
      await qc.invalidateQueries({ queryKey: ["classes"] });
    } catch (err) {
      setError(handleApiError(err, "Failed to create class"));
    } finally {
      setSaving(false);
    }
  }

  async function saveFee() {
    if (!editFeeTarget) return;
    setSaving(true);
    try {
      await schoolApi.classes.update(str(editFeeTarget.id), {
        monthlyFee: editFee.trim() === "" ? null : Number(editFee),
      });
      setEditFeeTarget(null);
      await qc.invalidateQueries({ queryKey: ["classes"] });
    } catch (err) {
      Alert.alert("Error", handleApiError(err, "Failed to update fee"));
    } finally {
      setSaving(false);
    }
  }

  async function assignTeacher() {
    if (!assignTarget || !assignTeacherId) return;
    setSaving(true);
    try {
      await schoolApi.classes.assignTeacher(str(assignTarget.id), {
        staffProfileId: assignTeacherId,
        isPrimary: true,
      });
      setAssignTarget(null);
      setAssignTeacherId("");
      await qc.invalidateQueries({ queryKey: ["classes"] });
    } catch (err) {
      Alert.alert("Error", handleApiError(err, "Failed to assign teacher"));
    } finally {
      setSaving(false);
    }
  }

  const loadError = classesQuery.error
    ? handleApiError(classesQuery.error, "Failed to load classes")
    : "";

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <ChipSelect
        options={yearOptions}
        value={filterYear}
        onChange={setFilterYear}
      />
      <Button
        title={showForm ? "Cancel" : "Add class"}
        variant={showForm ? "secondary" : "primary"}
        onPress={() => setShowForm((v) => !v)}
      />

      {showForm ? (
        <Card title="New class">
          <ChipSelect
            label="Academic year"
            options={yearOptions.filter((o) => o.value !== ALL)}
            value={form.academicYearId}
            onChange={(academicYearId) =>
              setForm((p) => ({ ...p, academicYearId }))
            }
          />
          <ChipSelect
            label="Level"
            options={levelOptions}
            value={form.classLevel}
            onChange={(classLevel) => setForm((p) => ({ ...p, classLevel }))}
          />
          <TextField
            label="Section"
            value={form.section}
            onChangeText={(section) => setForm((p) => ({ ...p, section }))}
          />
          <TextField
            label="Monthly fee (₹)"
            keyboardType="decimal-pad"
            value={form.monthlyFee}
            onChangeText={(monthlyFee) =>
              setForm((p) => ({ ...p, monthlyFee }))
            }
          />
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <Button title="Create" loading={saving} onPress={onCreate} />
        </Card>
      ) : null}

      <ScreenState loading={classesQuery.isLoading} error={loadError} />

      {(classesQuery.data?.classes ?? []).map((c) => (
        <Pressable
          key={str(c.id)}
          onPress={() =>
            router.push(`/(app)/more/classes/${str(c.id)}` as Href)
          }
        >
          <Card>
            <Text style={styles.title}>
              {formatClassLabel(str(c.classLevel || c.name), str(c.section))}
            </Text>
            <Text style={styles.meta}>
              Fee:{" "}
              {c.monthlyFee == null
                ? "—"
                : `₹${num(c.monthlyFee).toLocaleString("en-IN")}`}{" "}
              · Teacher: {teacherNameFromClass(c)}
            </Text>
            <View style={styles.actions}>
              <Button
                title="Open"
                onPress={() =>
                  router.push(`/(app)/more/classes/${str(c.id)}` as Href)
                }
              />
              <Button
                title="Edit fee"
                variant="secondary"
                onPress={() => {
                  setEditFeeTarget(c);
                  setEditFee(
                    c.monthlyFee == null ? "" : String(c.monthlyFee),
                  );
                }}
              />
              <Button
                title="Assign teacher"
                variant="secondary"
                onPress={() => {
                  setAssignTarget(c);
                  setAssignTeacherId("");
                }}
              />
            </View>
          </Card>
        </Pressable>
      ))}

      <Modal visible={!!editFeeTarget} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.title}>Edit monthly fee</Text>
            <TextField
              label="Amount (₹)"
              keyboardType="decimal-pad"
              value={editFee}
              onChangeText={setEditFee}
            />
            <Button title="Save" loading={saving} onPress={saveFee} />
            <Button
              title="Cancel"
              variant="ghost"
              onPress={() => setEditFeeTarget(null)}
            />
          </View>
        </View>
      </Modal>

      <Modal visible={!!assignTarget} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.title}>Assign primary teacher</Text>
            <ChipSelect
              options={teacherOptions}
              value={assignTeacherId}
              onChange={setAssignTeacherId}
            />
            <Button
              title="Assign"
              loading={saving}
              disabled={!assignTeacherId}
              onPress={assignTeacher}
            />
            <Button
              title="Cancel"
              variant="ghost"
              onPress={() => setAssignTarget(null)}
            />
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing.lg, gap: spacing.md, paddingBottom: 40 },
  title: { fontSize: 16, fontWeight: "700", color: colors.text },
  meta: { fontSize: 13, color: colors.muted },
  actions: { flexDirection: "row", gap: spacing.sm, flexWrap: "wrap" },
  error: { color: colors.danger, fontSize: 13 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.4)",
    justifyContent: "flex-end",
  },
  modalCard: {
    backgroundColor: colors.card,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    padding: spacing.xl,
    gap: spacing.md,
  },
});
