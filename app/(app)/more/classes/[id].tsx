import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import {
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
import { formatClassLabel } from "@/lib/class-levels";
import { colors, spacing } from "@/lib/theme";
import { arr, num, obj, str, type Row } from "@/lib/types";

type SubjectTeacherMap = Record<string, string | null>;

const NO_TEACHER = "__none__";
const CLEAR_SUBJECT = "__clear__";

const DAY_LABELS: Record<number, string> = {
  1: "Mon",
  2: "Tue",
  3: "Wed",
  4: "Thu",
  5: "Fri",
  6: "Sat",
};

function slotKey(day: number, period: number) {
  return `${day}:${period}`;
}

function subjectAssignmentsFromClass(c: Row): SubjectTeacherMap {
  const map: SubjectTeacherMap = {};
  for (const link of arr(c.classSubjects)) {
    const subjectId = str(obj(link).subjectId) || str(obj(link.subject).id);
    if (!subjectId) continue;
    const teacherId = str(obj(link).staffProfileId);
    map[subjectId] = teacherId || null;
  }
  return map;
}

export default function ClassDetailScreen() {
  const { id: classId } = useLocalSearchParams<{ id: string }>();
  const qc = useQueryClient();
  const [assignTeacherId, setAssignTeacherId] = useState("");
  const [editingSubjects, setEditingSubjects] = useState(false);
  const [editMap, setEditMap] = useState<SubjectTeacherMap>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [slots, setSlots] = useState<Record<string, string>>({});
  const [periodCount, setPeriodCount] = useState(8);
  const [saturdayIsWorkingDay, setSaturdayIsWorkingDay] = useState(true);
  const [timetableDirty, setTimetableDirty] = useState(false);
  const [selectedDay, setSelectedDay] = useState("1");

  const classQuery = useQuery({
    queryKey: ["class", classId],
    queryFn: () => schoolApi.classes.get(classId),
    enabled: !!classId,
  });
  const subjectsQuery = useQuery({
    queryKey: ["subjects"],
    queryFn: () => schoolApi.subjects.list(),
  });
  const teachersQuery = useQuery({
    queryKey: ["staff", "TEACHER"],
    queryFn: () => schoolApi.staff.list("TEACHER"),
  });
  const timetableQuery = useQuery({
    queryKey: ["class-timetable", classId],
    queryFn: () => schoolApi.classes.getTimetable(classId),
    enabled: !!classId,
  });

  const klass = classQuery.data?.class;

  useEffect(() => {
    if (!klass || editingSubjects) return;
    setEditMap(subjectAssignmentsFromClass(klass));
  }, [klass, editingSubjects]);

  useEffect(() => {
    if (!timetableQuery.data || timetableDirty) return;
    const next: Record<string, string> = {};
    for (const slot of timetableQuery.data.slots) {
      next[slotKey(num(slot.dayOfWeek), num(slot.periodIndex))] = str(
        slot.subjectId,
      );
    }
    setSlots(next);
    setPeriodCount(timetableQuery.data.periodCount || 8);
    setSaturdayIsWorkingDay(timetableQuery.data.saturdayIsWorkingDay !== false);
  }, [timetableQuery.data, timetableDirty]);

  const teacherOptions = useMemo(
    () => [
      { label: "No teacher", value: NO_TEACHER },
      ...(teachersQuery.data?.staff ?? []).map((t) => ({
        label: str(obj(t.user).name),
        value: str(t.id),
      })),
    ],
    [teachersQuery.data],
  );

  const classSubjects = useMemo(() => {
    return Object.keys(editMap)
      .map((subjectId) => {
        const catalog = (subjectsQuery.data?.subjects ?? []).find(
          (s) => str(s.id) === subjectId,
        );
        return {
          subjectId,
          name: str(catalog?.name) || subjectId,
          staffProfileId: editMap[subjectId],
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [editMap, subjectsQuery.data]);

  const subjectOptions = useMemo(
    () => [
      { label: "Clear", value: CLEAR_SUBJECT },
      ...classSubjects.map((s) => ({
        label: s.name,
        value: s.subjectId,
      })),
    ],
    [classSubjects],
  );

  const days = useMemo(() => {
    const list = [1, 2, 3, 4, 5];
    if (saturdayIsWorkingDay) list.push(6);
    return list;
  }, [saturdayIsWorkingDay]);

  const enrollments = arr(klass?.enrollments);
  const primaryTeacher = obj(klass?.classTeacher);

  async function assignTeacher() {
    if (!assignTeacherId) return;
    setSaving(true);
    setError("");
    try {
      await schoolApi.classes.assignTeacher(classId, {
        staffProfileId: assignTeacherId,
        isPrimary: true,
      });
      setAssignTeacherId("");
      setMessage("Class teacher assigned.");
      await qc.invalidateQueries({ queryKey: ["class", classId] });
      await qc.invalidateQueries({ queryKey: ["classes"] });
    } catch (err) {
      setError(handleApiError(err, "Failed to assign teacher"));
    } finally {
      setSaving(false);
    }
  }

  function toggleSubject(subjectId: string) {
    setEditMap((prev) => {
      const next = { ...prev };
      if (Object.prototype.hasOwnProperty.call(next, subjectId)) {
        delete next[subjectId];
      } else {
        next[subjectId] = null;
      }
      return next;
    });
  }

  async function saveSubjects() {
    setSaving(true);
    setError("");
    try {
      await schoolApi.classes.setSubjects(classId, {
        subjects: Object.entries(editMap).map(([subjectId, staffProfileId]) => ({
          subjectId,
          staffProfileId,
        })),
      });
      setEditingSubjects(false);
      setMessage("Subjects updated.");
      await qc.invalidateQueries({ queryKey: ["class", classId] });
      await qc.invalidateQueries({ queryKey: ["classes"] });
    } catch (err) {
      setError(handleApiError(err, "Failed to save subjects"));
    } finally {
      setSaving(false);
    }
  }

  async function saveTimetable() {
    setSaving(true);
    setError("");
    try {
      const bodySlots = Object.entries(slots)
        .filter(([, subjectId]) => subjectId)
        .map(([key, subjectId]) => {
          const [dayOfWeek, periodIndex] = key.split(":").map(Number);
          return { dayOfWeek, periodIndex, subjectId };
        });
      await schoolApi.classes.setTimetable(classId, { slots: bodySlots });
      setTimetableDirty(false);
      setMessage("Timetable saved.");
      await qc.invalidateQueries({ queryKey: ["class-timetable", classId] });
    } catch (err) {
      setError(handleApiError(err, "Failed to save timetable"));
    } finally {
      setSaving(false);
    }
  }

  const loadError =
    handleApiError(classQuery.error, "Failed to load class") ||
    handleApiError(subjectsQuery.error, "Failed to load subjects") ||
    handleApiError(teachersQuery.error, "Failed to load teachers");

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <ScreenState loading={classQuery.isLoading} error={loadError} />

      {klass ? (
        <Card
          title={formatClassLabel(
            str(klass.classLevel || klass.name),
            str(klass.section) || null,
          )}
        >
          <Text style={styles.meta}>
            Monthly fee:{" "}
            {klass.monthlyFee == null
              ? "—"
              : `₹${num(klass.monthlyFee).toLocaleString("en-IN")}`}
          </Text>
          <Text style={styles.meta}>
            Class teacher: {str(primaryTeacher.name) || "—"}
          </Text>
          <Text style={styles.meta}>
            Students: {enrollments.length || num(obj(klass._count).enrollments)}
          </Text>
        </Card>
      ) : null}

      {message ? <Text style={styles.message}>{message}</Text> : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}

      <Card title="Assign class teacher">
        <ChipSelect
          options={teacherOptions.filter((o) => o.value !== NO_TEACHER)}
          value={assignTeacherId}
          onChange={setAssignTeacherId}
        />
        <Button
          title="Assign"
          loading={saving}
          disabled={!assignTeacherId}
          onPress={assignTeacher}
        />
      </Card>

      <Card title="Subjects & teachers">
        <View style={styles.actions}>
          {!editingSubjects ? (
            <Button
              title="Edit subjects"
              variant="secondary"
              onPress={() => {
                setEditingSubjects(true);
                setEditMap(subjectAssignmentsFromClass(klass ?? {}));
              }}
            />
          ) : (
            <>
              <Button title="Save" loading={saving} onPress={saveSubjects} />
              <Button
                title="Cancel"
                variant="ghost"
                onPress={() => {
                  setEditingSubjects(false);
                  setEditMap(subjectAssignmentsFromClass(klass ?? {}));
                }}
              />
            </>
          )}
        </View>

        {editingSubjects ? (
          <View style={styles.chipWrap}>
            {(subjectsQuery.data?.subjects ?? []).map((s) => {
              const id = str(s.id);
              const selected = Object.prototype.hasOwnProperty.call(editMap, id);
              return (
                <Pressable
                  key={id}
                  style={[styles.chip, selected && styles.chipOn]}
                  onPress={() => toggleSubject(id)}
                >
                  <Text
                    style={[styles.chipText, selected && styles.chipTextOn]}
                  >
                    {str(s.name)}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        ) : null}

        {classSubjects.map((s) => (
          <View key={s.subjectId} style={styles.subjectRow}>
            <Text style={styles.subjectName}>{s.name}</Text>
            {editingSubjects ? (
              <ChipSelect
                options={teacherOptions}
                value={s.staffProfileId || NO_TEACHER}
                onChange={(v) =>
                  setEditMap((prev) => ({
                    ...prev,
                    [s.subjectId]: v === NO_TEACHER ? null : v,
                  }))
                }
              />
            ) : (
              <Text style={styles.meta}>
                {s.staffProfileId
                  ? teacherOptions.find((t) => t.value === s.staffProfileId)
                      ?.label || "—"
                  : "No teacher"}
              </Text>
            )}
          </View>
        ))}

        {classSubjects.length === 0 ? (
          <Text style={styles.meta}>No subjects assigned yet.</Text>
        ) : null}
      </Card>

      <Card title="Timetable">
        <TextField
          label="Periods per day"
          keyboardType="number-pad"
          value={String(periodCount)}
          onChangeText={(v) => {
            const n = Number(v) || 1;
            setPeriodCount(Math.min(12, Math.max(1, n)));
            setTimetableDirty(true);
          }}
        />
        <ChipSelect
          label="Day"
          options={days.map((d) => ({
            label: DAY_LABELS[d],
            value: String(d),
          }))}
          value={selectedDay}
          onChange={setSelectedDay}
        />
        {Array.from({ length: periodCount }, (_, i) => i + 1).map((period) => {
          const day = Number(selectedDay);
          const key = slotKey(day, period);
          const value = slots[key] || CLEAR_SUBJECT;
          return (
            <View key={key} style={styles.periodRow}>
              <Text style={styles.periodLabel}>Period {period}</Text>
              <View style={{ flex: 1 }}>
                <ChipSelect
                  options={subjectOptions}
                  value={value}
                  onChange={(v) => {
                    setSlots((prev) => {
                      const next = { ...prev };
                      if (v === CLEAR_SUBJECT) delete next[key];
                      else next[key] = v;
                      return next;
                    });
                    setTimetableDirty(true);
                  }}
                />
              </View>
            </View>
          );
        })}
        <Button
          title="Save timetable"
          loading={saving}
          disabled={!timetableDirty}
          onPress={saveTimetable}
        />
      </Card>

      <Card title="Enrolled students">
        {enrollments.length === 0 ? (
          <Text style={styles.meta}>No students enrolled yet.</Text>
        ) : (
          enrollments.map((e) => {
            const profile = obj(e.studentProfile || e.student);
            const user = obj(profile.user);
            const id = str(profile.id);
            return (
              <Link key={str(e.id) || id} href={`/(app)/students/${id}`} asChild>
                <Pressable style={styles.studentRow}>
                  <Text style={styles.subjectName}>
                    {str(user.name || profile.name)}
                  </Text>
                  <Text style={styles.meta}>
                    {str(profile.rollNumber)
                      ? `Roll ${str(profile.rollNumber)}`
                      : str(profile.admissionNumber)}
                  </Text>
                </Pressable>
              </Link>
            );
          })
        )}
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing.lg, gap: spacing.md, paddingBottom: 40 },
  meta: { fontSize: 13, color: colors.muted },
  message: { color: colors.success, fontSize: 13 },
  error: { color: colors.danger, fontSize: 13 },
  actions: { flexDirection: "row", gap: spacing.sm, flexWrap: "wrap" },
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
  subjectRow: { gap: spacing.xs },
  subjectName: { fontSize: 15, fontWeight: "600", color: colors.text },
  periodRow: { gap: spacing.xs },
  periodLabel: { fontSize: 13, fontWeight: "600", color: colors.text },
  studentRow: {
    paddingVertical: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    gap: 2,
  },
});
