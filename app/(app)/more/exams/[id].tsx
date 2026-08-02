import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import {
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ChipSelect } from "@/components/ui/chip-select";
import { ScreenState } from "@/components/ui/screen-state";
import { handleApiError } from "@/lib/api/errors";
import { examsApi } from "@/lib/api/school";
import { formatClassLabel } from "@/lib/class-levels";
import { colors, spacing } from "@/lib/theme";
import { arr, num, obj, str, type Row } from "@/lib/types";

type SubjectCol = {
  subjectId: string;
  name: string;
  maxMarks: number;
};

type StudentRow = {
  studentProfileId: string;
  name: string;
  rollNumber: string;
  bySubject: Record<
    string,
    {
      id: string;
      marksObtained: number | null;
      isPublished: boolean;
      maxMarks: number;
    }
  >;
};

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

function compareRoll(a: string, b: string) {
  if (a && b) return a.localeCompare(b, undefined, { numeric: true });
  if (a) return -1;
  if (b) return 1;
  return 0;
}

export default function ExamDetailScreen() {
  const { id: examId } = useLocalSearchParams<{ id: string }>();
  const qc = useQueryClient();
  const [classId, setClassId] = useState("");
  const [marks, setMarks] = useState<Record<string, string>>({});
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const examQuery = useQuery({
    queryKey: ["exam", examId],
    queryFn: () => examsApi.get(examId),
    enabled: !!examId,
  });

  const sheetsQuery = useQuery({
    queryKey: ["exam-marksheets", examId, classId],
    queryFn: () => examsApi.markSheets(examId, classId || undefined),
    enabled: !!examId && !!classId,
  });

  const exam = examQuery.data?.examination;
  const papers = useMemo(() => arr(exam?.papers), [exam]);

  const classOptions = useMemo(() => {
    const map = new Map<string, { id: string; label: string }>();
    for (const p of papers) {
      const id = str(p.classId);
      if (map.has(id)) continue;
      const klass = obj(p.class);
      map.set(id, {
        id,
        label: formatClassLabel(
          str(klass.classLevel),
          klass.section as string | null,
        ),
      });
    }
    const examClasses = arr(exam?.classes);
    if (examClasses.length > 0) {
      return examClasses
        .map((c) => {
          const id = str(c.classId || c.id);
          return (
            map.get(id) ?? {
              id,
              label:
                str(c.label) ||
                formatClassLabel(
                  str(c.classLevel),
                  c.section as string | null,
                ),
            }
          );
        })
        .filter((c) => papers.some((p) => str(p.classId) === c.id));
    }
    return [...map.values()];
  }, [papers, exam]);

  useEffect(() => {
    if (!classId && classOptions.length > 0) {
      setClassId(classOptions[0].id);
    }
  }, [classId, classOptions]);

  const subjectCols: SubjectCol[] = useMemo(() => {
    if (!classId) return [];
    return papers
      .filter((p) => str(p.classId) === classId)
      .map((p) => {
        const subject = obj(p.subject);
        return {
          subjectId: str(p.subjectId),
          name: str(subject.name) || "Subject",
          maxMarks: num(p.maxMarks),
        };
      });
  }, [papers, classId]);

  const students: StudentRow[] = useMemo(() => {
    const map = new Map<string, StudentRow>();
    for (const sheet of sheetsQuery.data?.markSheets ?? []) {
      const student = obj(sheet.student);
      const studentProfileId = str(
        sheet.studentProfileId || student.id || sheet.studentId,
      );
      if (!studentProfileId) continue;
      let row = map.get(studentProfileId);
      if (!row) {
        row = {
          studentProfileId,
          name: str(student.name || sheet.studentName),
          rollNumber: str(student.rollNumber || sheet.rollNumber),
          bySubject: {},
        };
        map.set(studentProfileId, row);
      }
      const subjectId = str(sheet.subjectId);
      row.bySubject[subjectId] = {
        id: str(sheet.id),
        marksObtained:
          sheet.marksObtained == null ? null : Number(sheet.marksObtained),
        isPublished: sheet.isPublished === true,
        maxMarks: num(sheet.maxMarks),
      };
    }
    return [...map.values()].sort((a, b) =>
      compareRoll(a.rollNumber, b.rollNumber) ||
      a.name.localeCompare(b.name),
    );
  }, [sheetsQuery.data]);

  useEffect(() => {
    if (!sheetsQuery.data || dirty) return;
    const next: Record<string, string> = {};
    for (const sheet of sheetsQuery.data.markSheets) {
      const id = str(sheet.id);
      next[id] =
        sheet.marksObtained == null ? "" : String(sheet.marksObtained);
    }
    setMarks(next);
  }, [sheetsQuery.data, dirty]);

  async function saveMarks() {
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const records = Object.entries(marks).map(([id, value]) => ({
        id,
        marksObtained: value.trim() === "" ? null : Number(value),
      }));
      await examsApi.saveMarks(examId, { records });
      setDirty(false);
      setMessage("Marks saved.");
      await qc.invalidateQueries({
        queryKey: ["exam-marksheets", examId, classId],
      });
    } catch (err) {
      setError(handleApiError(err, "Failed to save marks"));
    } finally {
      setSaving(false);
    }
  }

  async function togglePublish(publish: boolean) {
    setPublishing(true);
    setError("");
    setMessage("");
    try {
      await examsApi.publish(examId, { publish, classId });
      setMessage(publish ? "Marks published." : "Marks unpublished.");
      await qc.invalidateQueries({
        queryKey: ["exam-marksheets", examId, classId],
      });
    } catch (err) {
      setError(handleApiError(err, "Failed to update publish state"));
    } finally {
      setPublishing(false);
    }
  }

  const loadError =
    handleApiError(examQuery.error, "Failed to load exam") ||
    handleApiError(sheetsQuery.error, "Failed to load mark sheets");

  const anyPublished = students.some((s) =>
    Object.values(s.bySubject).some((m) => m.isPublished),
  );

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <ScreenState loading={examQuery.isLoading} error={loadError} />

      {exam ? (
        <Card>
          <Text style={styles.title}>{str(exam.name)}</Text>
          <Text style={styles.meta}>
            {formatDisplayDate(str(exam.examDate))}
            {exam.description ? ` · ${str(exam.description)}` : ""}
          </Text>
        </Card>
      ) : null}

      {classOptions.length > 0 ? (
        <ChipSelect
          label="Class"
          options={classOptions.map((c) => ({
            label: c.label,
            value: c.id,
          }))}
          value={classId}
          onChange={(v) => {
            setClassId(v);
            setDirty(false);
            setMessage("");
          }}
        />
      ) : null}

      {message ? <Text style={styles.message}>{message}</Text> : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}

      {classId ? (
        <View style={styles.actions}>
          <Button
            title="Save marks"
            loading={saving}
            disabled={!dirty}
            onPress={saveMarks}
          />
          <Button
            title={anyPublished ? "Unpublish" : "Publish"}
            variant="secondary"
            loading={publishing}
            onPress={() => togglePublish(!anyPublished)}
          />
        </View>
      ) : null}

      <ScreenState loading={!!classId && sheetsQuery.isLoading} />

      {students.map((student) => (
        <Card key={student.studentProfileId}>
          <Text style={styles.studentName}>
            {student.name}
            {student.rollNumber ? ` · Roll ${student.rollNumber}` : ""}
          </Text>
          {subjectCols.map((col) => {
            const cell = student.bySubject[col.subjectId];
            if (!cell) return null;
            return (
              <View key={col.subjectId} style={styles.markRow}>
                <Text style={styles.subjectLabel}>
                  {col.name}
                  <Text style={styles.meta}> / {col.maxMarks}</Text>
                  {cell.isPublished ? (
                    <Text style={styles.published}> · published</Text>
                  ) : null}
                </Text>
                <TextInput
                  style={styles.markInput}
                  keyboardType="decimal-pad"
                  value={marks[cell.id] ?? ""}
                  onChangeText={(v) => {
                    setMarks((prev) => ({ ...prev, [cell.id]: v }));
                    setDirty(true);
                  }}
                  placeholder="—"
                  placeholderTextColor={colors.muted}
                />
              </View>
            );
          })}
        </Card>
      ))}

      {!sheetsQuery.isLoading && classId && students.length === 0 ? (
        <Text style={styles.meta}>No mark sheets for this class.</Text>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing.lg, gap: spacing.md, paddingBottom: 40 },
  title: { fontSize: 18, fontWeight: "700", color: colors.text },
  meta: { fontSize: 13, color: colors.muted },
  studentName: { fontSize: 15, fontWeight: "700", color: colors.text },
  markRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.md,
  },
  subjectLabel: { flex: 1, fontSize: 14, color: colors.text },
  markInput: {
    width: 72,
    minHeight: 40,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    paddingHorizontal: spacing.sm,
    textAlign: "center",
    color: colors.text,
    backgroundColor: colors.inputBg,
  },
  actions: { flexDirection: "row", gap: spacing.sm, flexWrap: "wrap" },
  message: { color: colors.success, fontSize: 13 },
  error: { color: colors.danger, fontSize: 13 },
  published: { color: colors.success, fontSize: 12, fontWeight: "600" },
});
