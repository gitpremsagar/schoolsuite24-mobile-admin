import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Button } from "@/components/ui/button";
import { ChipSelect } from "@/components/ui/chip-select";
import { ScreenState } from "@/components/ui/screen-state";
import { TextField } from "@/components/ui/text-field";
import { handleApiError } from "@/lib/api/errors";
import { attendanceApi, schoolApi } from "@/lib/api/school";
import { formatClassLabel } from "@/lib/class-levels";
import { colors, spacing } from "@/lib/theme";
import { obj, str, type Row } from "@/lib/types";

type Status = "PRESENT" | "ABSENT";
type Mode = "students" | "staff";

const ALL = "__all__";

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

function dateKey(year: number, month: number, day: number) {
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function cycleStatus(current: Status | null): Status | null {
  if (current == null) return "PRESENT";
  if (current === "PRESENT") return "ABSENT";
  return null;
}

function statusLetter(s: Status | null) {
  if (s === "PRESENT") return "P";
  if (s === "ABSENT") return "A";
  return "·";
}

export default function AttendanceScreen() {
  const qc = useQueryClient();
  const initial = currentYearMonth();
  const [mode, setMode] = useState<Mode>("students");
  const [year, setYear] = useState(initial.year);
  const [month, setMonth] = useState(initial.month);
  const [classId, setClassId] = useState(ALL);
  const [query, setQuery] = useState("");
  const [marks, setMarks] = useState<
    Record<string, Record<string, Status | null>>
  >({});
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [selectedStudent, setSelectedStudent] = useState<Row | null>(null);
  const [staffModal, setStaffModal] = useState<{
    staff: Row;
    day: number;
  } | null>(null);

  const classesQuery = useQuery({
    queryKey: ["classes"],
    queryFn: () => schoolApi.classes.list(),
  });

  const studentAttQuery = useQuery({
    queryKey: [
      "attendance-students",
      year,
      month,
      classId === ALL ? null : classId,
    ],
    queryFn: async () => {
      const res = await attendanceApi.classMonth(
        classId === ALL ? null : classId,
        year,
        month,
      );
      const next: Record<string, Record<string, Status | null>> = {};
      for (const s of res.students) {
        const id = str(s.studentProfileId);
        const dayMap = (s.days ?? {}) as Record<string, Status | null>;
        next[id] = { ...dayMap };
      }
      setMarks(next);
      setDirty(false);
      return res;
    },
    enabled: mode === "students",
  });

  const staffAttQuery = useQuery({
    queryKey: ["attendance-staff", year, month],
    queryFn: () => attendanceApi.staffMonth(year, month),
    enabled: mode === "staff",
  });

  const classOptions = [
    { label: "All classes", value: ALL },
    ...(classesQuery.data?.classes ?? []).map((c) => ({
      label: formatClassLabel(str(c.classLevel || c.name), str(c.section)),
      value: str(c.id),
    })),
  ];

  const students = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (studentAttQuery.data?.students ?? []).filter((s) => {
      if (!q) return true;
      return str(s.name).toLowerCase().includes(q);
    });
  }, [studentAttQuery.data, query]);

  const staffRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (staffAttQuery.data?.staff ?? []).filter((s) => {
      if (!q) return true;
      return str(s.name).toLowerCase().includes(q);
    });
  }, [staffAttQuery.data, query]);

  function shiftMonth(delta: number) {
    const d = new Date(year, month - 1 + delta, 1);
    setYear(d.getFullYear());
    setMonth(d.getMonth() + 1);
  }

  function toggleDay(studentId: string, day: number) {
    setMarks((prev) => {
      const current = prev[studentId]?.[String(day)] ?? null;
      const next = cycleStatus(current);
      return {
        ...prev,
        [studentId]: { ...prev[studentId], [String(day)]: next },
      };
    });
    setDirty(true);
    setMessage("");
  }

  const studentClassById = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of studentAttQuery.data?.students ?? []) {
      map.set(str(s.studentProfileId), str(s.classId));
    }
    return map;
  }, [studentAttQuery.data]);

  async function saveStudentMonth() {
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const records: Array<{
        studentProfileId: string;
        date: string;
        status: Status;
        classId: string;
      }> = [];
      for (const [studentId, dayMap] of Object.entries(marks)) {
        const studentClassId =
          classId === ALL ? studentClassById.get(studentId) : classId;
        if (!studentClassId || studentClassId === ALL) continue;
        for (const [day, status] of Object.entries(dayMap)) {
          if (status === "PRESENT" || status === "ABSENT") {
            records.push({
              studentProfileId: studentId,
              date: dateKey(year, month, Number(day)),
              status,
              classId: studentClassId,
            });
          }
        }
      }
      if (records.length === 0) {
        setError("Mark at least one attendance cell before saving.");
        setSaving(false);
        return;
      }
      await attendanceApi.saveStudentMonth({ year, month, records });
      setDirty(false);
      setMessage("Attendance saved.");
      await qc.invalidateQueries({ queryKey: ["attendance-students"] });
    } catch (err) {
      setError(handleApiError(err, "Failed to save attendance"));
    } finally {
      setSaving(false);
    }
  }

  async function saveStaffDay(status: "PRESENT" | "ABSENT" | null) {
    if (!staffModal) return;
    setSaving(true);
    setError("");
    try {
      await attendanceApi.saveStaffDay({
        staffProfileId: str(staffModal.staff.staffProfileId),
        date: dateKey(year, month, staffModal.day),
        status,
      });
      setStaffModal(null);
      setMessage("Staff attendance updated.");
      await qc.invalidateQueries({ queryKey: ["attendance-staff"] });
    } catch (err) {
      setError(handleApiError(err, "Failed to update staff attendance"));
    } finally {
      setSaving(false);
    }
  }

  const loadError =
    mode === "students"
      ? studentAttQuery.error
        ? handleApiError(studentAttQuery.error, "Failed to load attendance")
        : ""
      : staffAttQuery.error
        ? handleApiError(staffAttQuery.error, "Failed to load staff attendance")
        : "";

  const loading =
    mode === "students" ? studentAttQuery.isLoading : staffAttQuery.isLoading;
  const days =
    mode === "students"
      ? (studentAttQuery.data?.days ?? [])
      : (staffAttQuery.data?.days ?? []);

  const selectedId = selectedStudent
    ? str(selectedStudent.studentProfileId)
    : "";
  const selectedDays = selectedId ? (marks[selectedId] ?? {}) : {};

  return (
    <View style={styles.screen}>
      <View style={styles.filters}>
        <ChipSelect
          options={[
            { label: "Students", value: "students" },
            { label: "Staff", value: "staff" },
          ]}
          value={mode}
          onChange={(v) => {
            setMode(v as Mode);
            setSelectedStudent(null);
            setMessage("");
            setError("");
          }}
        />
        <View style={styles.monthRow}>
          <Button title="‹" variant="secondary" onPress={() => shiftMonth(-1)} />
          <Text style={styles.monthLabel}>{monthLabel(year, month)}</Text>
          <Button title="›" variant="secondary" onPress={() => shiftMonth(1)} />
        </View>
        {mode === "students" ? (
          <ChipSelect
            options={classOptions}
            value={classId}
            onChange={setClassId}
          />
        ) : null}
        <TextField
          placeholder="Search by name"
          value={query}
          onChangeText={setQuery}
        />
        {error ? <Text style={styles.error}>{error}</Text> : null}
        {message ? <Text style={styles.message}>{message}</Text> : null}
        {mode === "students" && dirty ? (
          <Button
            title="Save attendance"
            loading={saving}
            onPress={saveStudentMonth}
          />
        ) : null}
      </View>

      <ScreenState loading={loading} error={loadError} />

      {!loading && !loadError && mode === "students" && !selectedStudent ? (
        <ScrollView contentContainerStyle={styles.list}>
          {students.length === 0 ? (
            <Text style={styles.empty}>No students for this filter.</Text>
          ) : (
            students.map((s) => (
              <Pressable
                key={str(s.studentProfileId)}
                style={styles.row}
                onPress={() => setSelectedStudent(s)}
              >
                <View style={{ flex: 1 }}>
                  <Text style={styles.name}>{str(s.name)}</Text>
                  <Text style={styles.meta}>
                    {formatClassLabel(
                      str(s.classLevel || s.className),
                      str(s.section) || null,
                    )}
                  </Text>
                </View>
                <Text style={styles.chevron}>Mark ›</Text>
              </Pressable>
            ))
          )}
        </ScrollView>
      ) : null}

      {!loading && !loadError && mode === "students" && selectedStudent ? (
        <ScrollView contentContainerStyle={styles.list}>
          <Button
            title="← Back to list"
            variant="ghost"
            onPress={() => setSelectedStudent(null)}
          />
          <Text style={styles.name}>{str(selectedStudent.name)}</Text>
          <Text style={styles.hint}>Tap: blank → P → A → blank</Text>
          <View style={styles.dayGrid}>
            {days.map((day) => {
              const status = selectedDays[String(day)] ?? null;
              return (
                <Pressable
                  key={day}
                  style={[
                    styles.dayCell,
                    status === "PRESENT" && styles.present,
                    status === "ABSENT" && styles.absent,
                  ]}
                  onPress={() => toggleDay(selectedId, day)}
                >
                  <Text style={styles.dayNum}>{day}</Text>
                  <Text style={styles.dayStatus}>{statusLetter(status)}</Text>
                </Pressable>
              );
            })}
          </View>
        </ScrollView>
      ) : null}

      {!loading && !loadError && mode === "staff" ? (
        <ScrollView contentContainerStyle={styles.list}>
          {staffRows.map((s) => {
            const dayMap = (s.days as Record<string, Row | null> | undefined) ?? {};
            return (
              <View key={str(s.staffProfileId)} style={styles.staffBlock}>
                <Text style={styles.name}>{str(s.name)}</Text>
                <View style={styles.dayGrid}>
                  {days.map((day) => {
                    const cell = dayMap[String(day)];
                    const status = cell
                      ? (str(obj(cell).status) as Status | "")
                      : "";
                    return (
                      <Pressable
                        key={day}
                        style={[
                          styles.dayCell,
                          status === "PRESENT" && styles.present,
                          status === "ABSENT" && styles.absent,
                        ]}
                        onPress={() => setStaffModal({ staff: s, day })}
                      >
                        <Text style={styles.dayNum}>{day}</Text>
                        <Text style={styles.dayStatus}>
                          {statusLetter(status || null)}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            );
          })}
        </ScrollView>
      ) : null}

      <Modal visible={!!staffModal} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.name}>
              {staffModal ? str(staffModal.staff.name) : ""} · Day{" "}
              {staffModal?.day}
            </Text>
            <Button
              title="Mark present"
              loading={saving}
              onPress={() => saveStaffDay("PRESENT")}
            />
            <Button
              title="Mark absent"
              variant="secondary"
              loading={saving}
              onPress={() => saveStaffDay("ABSENT")}
            />
            <Button
              title="Clear"
              variant="danger"
              loading={saving}
              onPress={() => saveStaffDay(null)}
            />
            <Button
              title="Cancel"
              variant="ghost"
              onPress={() => setStaffModal(null)}
            />
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  filters: { padding: spacing.lg, gap: spacing.md },
  monthRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  monthLabel: {
    flex: 1,
    textAlign: "center",
    fontSize: 16,
    fontWeight: "700",
    color: colors.text,
  },
  list: { padding: spacing.lg, gap: spacing.sm, paddingBottom: 40 },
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
  chevron: { color: colors.primary, fontWeight: "600" },
  hint: { fontSize: 13, color: colors.muted },
  dayGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  dayCell: {
    width: 44,
    height: 52,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
    alignItems: "center",
    justifyContent: "center",
  },
  present: { backgroundColor: "#DCFCE7", borderColor: colors.success },
  absent: { backgroundColor: "#FEE2E2", borderColor: colors.danger },
  dayNum: { fontSize: 11, color: colors.muted },
  dayStatus: { fontSize: 14, fontWeight: "700", color: colors.text },
  staffBlock: {
    backgroundColor: colors.card,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.sm,
  },
  empty: { color: colors.muted, textAlign: "center" },
  error: { color: colors.danger, fontSize: 13 },
  message: { color: colors.success, fontSize: 13 },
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
