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
import { examsApi, schoolApi } from "@/lib/api/school";
import { formatClassLabel } from "@/lib/class-levels";
import { colors, spacing } from "@/lib/theme";
import { arr, num, obj, str, type Row } from "@/lib/types";

type ExamScope = "SCHOOL" | "CLASSES";
type PaperKey = string;

const ALL = "__all__";

function paperKey(classId: string, subjectId: string): PaperKey {
  return `${classId}:${subjectId}`;
}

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

function emptyForm(academicYearId = "") {
  return {
    name: "",
    description: "",
    examDate: "",
    academicYearId,
    scope: "CLASSES" as ExamScope,
    classIds: [] as string[],
    papers: {} as Record<PaperKey, string>,
  };
}

export default function ExamsScreen() {
  const qc = useQueryClient();
  const [yearId, setYearId] = useState(ALL);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(emptyForm());
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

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

  const examsQuery = useQuery({
    queryKey: ["exams", effectiveYear],
    queryFn: () => examsApi.list(effectiveYear || undefined),
    enabled: !!effectiveYear,
  });

  const yearOptions = [
    { label: "Current year", value: ALL },
    ...(yearsQuery.data?.academicYears ?? []).map((y) => ({
      label: str(y.name),
      value: str(y.id),
    })),
  ];

  const formYearClasses = useMemo(() => {
    const year = form.academicYearId || effectiveYear;
    return (classesQuery.data?.classes ?? []).filter(
      (c) => !str(c.academicYearId) || str(c.academicYearId) === year,
    );
  }, [classesQuery.data, form.academicYearId, effectiveYear]);

  const selectedClassIds = useMemo(() => {
    if (form.scope === "SCHOOL") {
      return formYearClasses.map((c) => str(c.id));
    }
    return form.classIds;
  }, [form.scope, form.classIds, formYearClasses]);

  function openCreate() {
    setForm(emptyForm(effectiveYear));
    setError("");
    setShowForm(true);
  }

  function toggleClass(classId: string) {
    setForm((f) => {
      const next = f.classIds.includes(classId)
        ? f.classIds.filter((id) => id !== classId)
        : [...f.classIds, classId];
      const nextPapers = { ...f.papers };
      if (!next.includes(classId)) {
        for (const key of Object.keys(nextPapers)) {
          if (key.startsWith(`${classId}:`)) delete nextPapers[key];
        }
      }
      return { ...f, classIds: next, papers: nextPapers };
    });
  }

  function togglePaper(classId: string, subjectId: string) {
    const key = paperKey(classId, subjectId);
    setForm((f) => {
      const next = { ...f.papers };
      if (key in next) delete next[key];
      else next[key] = "100";
      return { ...f, papers: next };
    });
  }

  function selectAllPapers() {
    setForm((f) => {
      const allClassIds = formYearClasses.map((c) => str(c.id));
      const next: Record<PaperKey, string> = {};
      for (const classId of allClassIds) {
        const klass = formYearClasses.find((c) => str(c.id) === classId);
        if (!klass) continue;
        for (const cs of arr(klass.classSubjects)) {
          const subjectId = str(obj(cs.subject).id || cs.subjectId);
          if (subjectId) next[paperKey(classId, subjectId)] = f.papers[paperKey(classId, subjectId)] ?? "100";
        }
      }
      return {
        ...f,
        papers: next,
        ...(f.scope === "CLASSES" ? { classIds: allClassIds } : {}),
      };
    });
  }

  async function onCreate() {
    const name = form.name.trim();
    if (!name) {
      setError("Exam name is required.");
      return;
    }
    if (!form.examDate) {
      setError("Exam date is required (YYYY-MM-DD).");
      return;
    }
    const paperEntries = Object.entries(form.papers);
    if (paperEntries.length === 0) {
      setError("Select at least one subject paper.");
      return;
    }
    if (form.scope === "CLASSES" && form.classIds.length === 0) {
      setError("Select at least one class.");
      return;
    }

    const papers = paperEntries.map(([key, maxMarksStr]) => {
      const [classId, subjectId] = key.split(":");
      return { classId, subjectId, maxMarks: Number(maxMarksStr) };
    });
    if (papers.some((p) => !p.maxMarks || p.maxMarks <= 0)) {
      setError("Each paper needs a positive max marks value.");
      return;
    }

    setSaving(true);
    setError("");
    try {
      await examsApi.create({
        name,
        description: form.description.trim() || null,
        examDate: form.examDate,
        academicYearId: form.academicYearId || effectiveYear,
        scope: form.scope,
        classIds: form.scope === "CLASSES" ? form.classIds : undefined,
        papers,
      });
      setShowForm(false);
      await qc.invalidateQueries({ queryKey: ["exams"] });
    } catch (err) {
      setError(handleApiError(err, "Failed to create examination"));
    } finally {
      setSaving(false);
    }
  }

  function onDelete(exam: Row) {
    Alert.alert("Delete exam", `Delete “${str(exam.name)}”?`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: () => {
          void (async () => {
            try {
              await examsApi.remove(str(exam.id));
              await qc.invalidateQueries({ queryKey: ["exams"] });
            } catch (err) {
              Alert.alert(
                "Error",
                handleApiError(err, "Failed to delete examination"),
              );
            }
          })();
        },
      },
    ]);
  }

  const loadError = examsQuery.error
    ? handleApiError(examsQuery.error, "Failed to load exams")
    : "";

  return (
    <View style={styles.screen}>
      <View style={styles.filters}>
        <ChipSelect
          options={yearOptions}
          value={yearId}
          onChange={setYearId}
        />
        <Button title="Add exam" onPress={openCreate} />
      </View>

      <ScreenState
        loading={examsQuery.isLoading || yearsQuery.isLoading}
        error={loadError}
        empty={
          !examsQuery.isLoading &&
          (examsQuery.data?.examinations.length ?? 0) === 0
        }
        emptyLabel="No examinations yet."
      />

      <ScrollView contentContainerStyle={styles.list}>
        {(examsQuery.data?.examinations ?? []).map((exam) => (
          <Card key={str(exam.id)}>
            <Text style={styles.title}>{str(exam.name)}</Text>
            <Text style={styles.meta}>
              {formatDisplayDate(str(exam.examDate))} ·{" "}
              {exam.scope === "SCHOOL" ? "Whole school" : "Selected classes"} ·{" "}
              {arr(exam.papers).length} papers
            </Text>
            <View style={styles.actions}>
              <Button
                title="Mark sheets"
                onPress={() =>
                  router.push(`/(app)/more/exams/${str(exam.id)}` as Href)
                }
              />
              <Button
                title="Delete"
                variant="danger"
                onPress={() => onDelete(exam)}
              />
            </View>
          </Card>
        ))}
      </ScrollView>

      <Modal visible={showForm} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <ScrollView
            style={styles.modalScroll}
            contentContainerStyle={styles.modalCard}
            keyboardShouldPersistTaps="handled"
          >
            <Text style={styles.title}>New examination</Text>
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
              label="Exam date (YYYY-MM-DD)"
              value={form.examDate}
              onChangeText={(examDate) => setForm((p) => ({ ...p, examDate }))}
            />
            <ChipSelect
              label="Scope"
              options={[
                { label: "Selected classes", value: "CLASSES" },
                { label: "Whole school", value: "SCHOOL" },
              ]}
              value={form.scope}
              onChange={(scope) =>
                setForm((p) => ({
                  ...p,
                  scope: scope as ExamScope,
                  classIds: scope === "SCHOOL" ? [] : p.classIds,
                }))
              }
            />

            {form.scope === "CLASSES" ? (
              <View style={styles.section}>
                <Text style={styles.sectionLabel}>Classes</Text>
                <View style={styles.chipWrap}>
                  {formYearClasses.map((c) => {
                    const id = str(c.id);
                    const selected = form.classIds.includes(id);
                    return (
                      <Pressable
                        key={id}
                        style={[styles.chip, selected && styles.chipOn]}
                        onPress={() => toggleClass(id)}
                      >
                        <Text
                          style={[
                            styles.chipText,
                            selected && styles.chipTextOn,
                          ]}
                        >
                          {formatClassLabel(
                            str(c.classLevel),
                            str(c.section) || null,
                          )}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            ) : null}

            <View style={styles.section}>
              <View style={styles.rowBetween}>
                <Text style={styles.sectionLabel}>Subject papers</Text>
                <Button
                  title="Select all"
                  variant="ghost"
                  onPress={selectAllPapers}
                />
              </View>
              {selectedClassIds.map((classId) => {
                const klass = formYearClasses.find((c) => str(c.id) === classId);
                if (!klass) return null;
                const subjects = arr(klass.classSubjects);
                if (subjects.length === 0) {
                  return (
                    <Text key={classId} style={styles.meta}>
                      {formatClassLabel(
                        str(klass.classLevel),
                        str(klass.section) || null,
                      )}
                      : no subjects assigned
                    </Text>
                  );
                }
                return (
                  <View key={classId} style={styles.paperBlock}>
                    <Text style={styles.paperClass}>
                      {formatClassLabel(
                        str(klass.classLevel),
                        str(klass.section) || null,
                      )}
                    </Text>
                    {subjects.map((cs) => {
                      const subject = obj(cs.subject);
                      const subjectId = str(subject.id || cs.subjectId);
                      const key = paperKey(classId, subjectId);
                      const selected = key in form.papers;
                      return (
                        <View key={key} style={styles.paperRow}>
                          <Pressable
                            style={[styles.chip, selected && styles.chipOn]}
                            onPress={() => togglePaper(classId, subjectId)}
                          >
                            <Text
                              style={[
                                styles.chipText,
                                selected && styles.chipTextOn,
                              ]}
                            >
                              {str(subject.name) || "Subject"}
                            </Text>
                          </Pressable>
                          {selected ? (
                            <TextField
                              style={styles.maxMarks}
                              keyboardType="number-pad"
                              value={form.papers[key]}
                              onChangeText={(v) =>
                                setForm((p) => ({
                                  ...p,
                                  papers: { ...p.papers, [key]: v },
                                }))
                              }
                              placeholder="Max"
                            />
                          ) : null}
                        </View>
                      );
                    })}
                  </View>
                );
              })}
            </View>

            {error ? <Text style={styles.error}>{error}</Text> : null}
            <Button title="Create" loading={saving} onPress={onCreate} />
            <Button
              title="Cancel"
              variant="ghost"
              onPress={() => setShowForm(false)}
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
  title: { fontSize: 16, fontWeight: "700", color: colors.text },
  meta: { fontSize: 13, color: colors.muted },
  actions: { flexDirection: "row", gap: spacing.sm, flexWrap: "wrap" },
  error: { color: colors.danger, fontSize: 13 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.4)",
    justifyContent: "flex-end",
  },
  modalScroll: { maxHeight: "92%" },
  modalCard: {
    backgroundColor: colors.card,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    padding: spacing.xl,
    gap: spacing.md,
    paddingBottom: 40,
  },
  section: { gap: spacing.sm },
  sectionLabel: { fontSize: 14, fontWeight: "600", color: colors.text },
  chipWrap: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  chip: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
  },
  chipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { fontSize: 13, color: colors.text, fontWeight: "500" },
  chipTextOn: { color: colors.primaryText },
  paperBlock: { gap: spacing.sm, marginTop: spacing.sm },
  paperClass: { fontSize: 13, fontWeight: "700", color: colors.text },
  paperRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  maxMarks: { width: 80, minHeight: 40 },
  rowBetween: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
});
