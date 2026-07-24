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
import { ClassDayAttendance } from "@/components/attendance/class-day-attendance";
import {
  isHolidayKey,
  MonthCalendar,
  type CalendarDayStatus,
} from "@/components/attendance/month-calendar";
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
type StudentView = "calendar" | "classDay";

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

export default function AttendanceScreen() {
  const qc = useQueryClient();
  const initial = currentYearMonth();
  const [mode, setMode] = useState<Mode>("students");
  const [studentView, setStudentView] = useState<StudentView>("classDay");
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
  const [selectedStaff, setSelectedStaff] = useState<Row | null>(null);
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
    enabled: mode === "students" && studentView === "calendar",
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
      // Teachers attendance calendar (teachers + other staff types still listed)
      if (!q) return true;
      return str(s.name).toLowerCase().includes(q);
    });
  }, [staffAttQuery.data, query]);

  const holidayKeys = useMemo(() => {
    const fromApi =
      mode === "students"
        ? (studentAttQuery.data?.holidays ?? [])
        : (staffAttQuery.data?.holidays ?? []);
    return new Set(fromApi);
  }, [
    mode,
    studentAttQuery.data?.holidays,
    staffAttQuery.data?.holidays,
  ]);

  const selectedStudentSynced = useMemo(() => {
    if (!selectedStudent || !studentAttQuery.data) return selectedStudent;
    const next = studentAttQuery.data.students.find(
      (s) =>
        str(s.studentProfileId) === str(selectedStudent.studentProfileId),
    );
    return next ?? selectedStudent;
  }, [selectedStudent, studentAttQuery.data]);

  const selectedStudentMarks = useMemo(() => {
    if (!selectedStudentSynced) return {} as Record<string, CalendarDayStatus>;
    const id = str(selectedStudentSynced.studentProfileId);
    return (marks[id] ?? {}) as Record<string, CalendarDayStatus>;
  }, [selectedStudentSynced, marks]);

  // Keep selected staff row in sync when month data reloads
  const selectedStaffSynced = useMemo(() => {
    if (!selectedStaff || !staffAttQuery.data) return selectedStaff;
    const next = staffAttQuery.data.staff.find(
      (s) => str(s.staffProfileId) === str(selectedStaff.staffProfileId),
    );
    return next ?? selectedStaff;
  }, [selectedStaff, staffAttQuery.data]);

  const selectedStaffMarks = useMemo(() => {
    if (!selectedStaffSynced) return {} as Record<string, CalendarDayStatus>;
    const dayMap =
      (selectedStaffSynced.days as Record<string, Row | null> | undefined) ??
      {};
    const next: Record<string, CalendarDayStatus> = {};
    for (const [day, cell] of Object.entries(dayMap)) {
      if (!cell) {
        next[day] = null;
        continue;
      }
      const status = str(obj(cell).status);
      next[day] =
        status === "PRESENT" || status === "ABSENT" ? status : null;
    }
    return next;
  }, [selectedStaffSynced]);

  function shiftMonth(delta: number) {
    const d = new Date(year, month - 1 + delta, 1);
    setYear(d.getFullYear());
    setMonth(d.getMonth() + 1);
  }

  function toggleStudentDay(day: number) {
    if (!selectedStudentSynced) return;
    const key = dateKey(year, month, day);
    if (isHolidayKey(key, holidayKeys)) return;
    const studentId = str(selectedStudentSynced.studentProfileId);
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
          const key = dateKey(year, month, Number(day));
          if (isHolidayKey(key, holidayKeys)) continue;
          if (status === "PRESENT" || status === "ABSENT") {
            records.push({
              studentProfileId: studentId,
              date: key,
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
    const key = dateKey(year, month, staffModal.day);
    if (isHolidayKey(key, holidayKeys)) {
      setError("Cannot mark attendance on a holiday.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      await attendanceApi.saveStaffDay({
        staffProfileId: str(staffModal.staff.staffProfileId),
        date: key,
        status,
      });
      setStaffModal(null);
      setMessage("Staff attendance updated.");
      const refreshed = await qc.fetchQuery({
        queryKey: ["attendance-staff", year, month],
        queryFn: () => attendanceApi.staffMonth(year, month),
      });
      if (selectedStaff) {
        const next = refreshed.staff.find(
          (s) =>
            str(s.staffProfileId) === str(selectedStaff.staffProfileId),
        );
        if (next) setSelectedStaff(next);
      }
    } catch (err) {
      setError(handleApiError(err, "Failed to update staff attendance"));
    } finally {
      setSaving(false);
    }
  }

  function openStaffDay(day: number) {
    if (!selectedStaffSynced) return;
    const key = dateKey(year, month, day);
    if (isHolidayKey(key, holidayKeys)) return;
    setStaffModal({ staff: selectedStaffSynced, day });
  }

  const loadError =
    mode === "students" && studentView === "calendar"
      ? studentAttQuery.error
        ? handleApiError(studentAttQuery.error, "Failed to load attendance")
        : ""
      : mode === "staff"
        ? staffAttQuery.error
          ? handleApiError(staffAttQuery.error, "Failed to load staff attendance")
          : ""
        : "";

  const loading =
    mode === "students" && studentView === "calendar"
      ? studentAttQuery.isLoading
      : mode === "staff"
        ? staffAttQuery.isLoading
        : false;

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
            setSelectedStaff(null);
            setMessage("");
            setError("");
          }}
        />
        {mode === "students" ? (
          <ChipSelect
            options={[
              { label: "Class day", value: "classDay" },
              { label: "By student", value: "calendar" },
            ]}
            value={studentView}
            onChange={(v) => {
              setStudentView(v as StudentView);
              setSelectedStudent(null);
              setMessage("");
              setError("");
            }}
          />
        ) : null}

        {mode === "staff" ||
        (mode === "students" && studentView === "calendar") ? (
          <View style={styles.monthRow}>
            <Button
              title="‹"
              variant="secondary"
              onPress={() => shiftMonth(-1)}
            />
            <Text style={styles.monthLabel}>{monthLabel(year, month)}</Text>
            <Button
              title="›"
              variant="secondary"
              onPress={() => shiftMonth(1)}
            />
          </View>
        ) : null}

        {mode === "students" &&
        studentView === "calendar" &&
        !selectedStudent ? (
          <ChipSelect
            options={classOptions}
            value={classId}
            onChange={setClassId}
          />
        ) : null}
        {((mode === "students" &&
          studentView === "calendar" &&
          !selectedStudent) ||
          (mode === "staff" && !selectedStaff)) && (
          <TextField
            placeholder="Search by name"
            value={query}
            onChangeText={setQuery}
          />
        )}
        {error ? <Text style={styles.error}>{error}</Text> : null}
        {message ? <Text style={styles.message}>{message}</Text> : null}
        {mode === "students" && studentView === "calendar" && dirty ? (
          <Button
            title="Save attendance"
            loading={saving}
            onPress={saveStudentMonth}
          />
        ) : null}
      </View>

      {mode === "students" && studentView === "classDay" ? (
        <View style={styles.classDayWrap}>
          <ClassDayAttendance classes={classesQuery.data?.classes ?? []} />
        </View>
      ) : null}

      {mode === "students" && studentView === "calendar" ? (
        <ScreenState loading={loading} error={loadError} />
      ) : null}
      {mode === "staff" ? (
        <ScreenState loading={loading} error={loadError} />
      ) : null}

      {!loading &&
      !loadError &&
      mode === "students" &&
      studentView === "calendar" &&
      !selectedStudent ? (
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
                <Text style={styles.chevron}>Calendar ›</Text>
              </Pressable>
            ))
          )}
        </ScrollView>
      ) : null}

      {!loading &&
      !loadError &&
      mode === "students" &&
      studentView === "calendar" &&
      selectedStudent ? (
        <ScrollView contentContainerStyle={styles.list}>
          <Button
            title="← Back to list"
            variant="ghost"
            onPress={() => setSelectedStudent(null)}
          />
          <Text style={styles.name}>{str(selectedStudentSynced?.name)}</Text>
          <Text style={styles.hint}>
            Tap a day to cycle blank → P → A. Sundays and declared holidays are
            locked. Save when done.
          </Text>
          <MonthCalendar
            year={year}
            month={month}
            marks={selectedStudentMarks}
            holidayKeys={holidayKeys}
            onPressDay={toggleStudentDay}
          />
        </ScrollView>
      ) : null}

      {!loading && !loadError && mode === "staff" && !selectedStaff ? (
        <ScrollView contentContainerStyle={styles.list}>
          {staffRows.length === 0 ? (
            <Text style={styles.empty}>No staff found.</Text>
          ) : (
            staffRows.map((s) => (
              <Pressable
                key={str(s.staffProfileId)}
                style={styles.row}
                onPress={() => setSelectedStaff(s)}
              >
                <View style={{ flex: 1 }}>
                  <Text style={styles.name}>{str(s.name)}</Text>
                  <Text style={styles.meta}>
                    {str(s.staffType)}
                    {str(s.employeeCode) ? ` · ${str(s.employeeCode)}` : ""}
                  </Text>
                </View>
                <Text style={styles.chevron}>Calendar ›</Text>
              </Pressable>
            ))
          )}
        </ScrollView>
      ) : null}

      {!loading && !loadError && mode === "staff" && selectedStaff ? (
        <ScrollView contentContainerStyle={styles.list}>
          <Button
            title="← Back to list"
            variant="ghost"
            onPress={() => setSelectedStaff(null)}
          />
          <Text style={styles.name}>{str(selectedStaffSynced?.name)}</Text>
          <Text style={styles.hint}>
            Tap a day to mark attendance. Sundays and declared holidays are
            locked.
          </Text>
          <MonthCalendar
            year={year}
            month={month}
            marks={selectedStaffMarks}
            holidayKeys={holidayKeys}
            onPressDay={openStaffDay}
          />
        </ScrollView>
      ) : null}

      <Modal visible={!!staffModal} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.name}>
              {staffModal ? str(staffModal.staff.name) : ""} ·{" "}
              {staffModal ? dateKey(year, month, staffModal.day) : ""}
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
  classDayWrap: { flex: 1, paddingHorizontal: spacing.lg, paddingBottom: spacing.lg },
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
