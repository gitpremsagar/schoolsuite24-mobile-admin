import { useQuery, useQueryClient } from "@tanstack/react-query";
import DateTimePicker, {
  type DateTimePickerEvent,
} from "@react-native-community/datetimepicker";
import { useEffect, useMemo, useState } from "react";
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { isHolidayKey } from "@/components/attendance/month-calendar";
import { Button } from "@/components/ui/button";
import { ChipSelect } from "@/components/ui/chip-select";
import { ScreenState } from "@/components/ui/screen-state";
import { handleApiError } from "@/lib/api/errors";
import { attendanceApi } from "@/lib/api/school";
import { formatClassLabel } from "@/lib/class-levels";
import { colors, spacing } from "@/lib/theme";
import { arr, obj, str, type Row } from "@/lib/types";

type Status = "PRESENT" | "ABSENT";

const ALL = "__all__";

type DayStudent = {
  studentProfileId: string;
  name: string;
  rollNumber: string;
  classId: string;
  classLabel: string;
};

function todayInput() {
  return toDateInput(new Date());
}

function toDateInput(d: Date) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function parseDateInput(iso: string): Date {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return new Date();
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

function formatDisplayDate(iso: string) {
  return parseDateInput(iso).toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function cycleStatus(current: Status | null): Status | null {
  if (current == null) return "PRESENT";
  if (current === "PRESENT") return "ABSENT";
  return null;
}

function statusLabel(s: Status | null) {
  if (s === "PRESENT") return "Present";
  if (s === "ABSENT") return "Absent";
  return "Blank";
}

function dayNumberFromDate(iso: string) {
  return Number(iso.slice(8, 10)) || 1;
}

export function ClassDayAttendance({ classes }: { classes: Row[] }) {
  const qc = useQueryClient();
  const [classId, setClassId] = useState(ALL);
  const [date, setDate] = useState(todayInput);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [dayMarks, setDayMarks] = useState<Record<string, Status | null>>({});
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const isAllClasses = classId === ALL;
  const dateYear = Number(date.slice(0, 4)) || new Date().getFullYear();
  const dateMonth = Number(date.slice(5, 7)) || new Date().getMonth() + 1;
  const dayNum = dayNumberFromDate(date);
  const validDate = /^\d{4}-\d{2}-\d{2}$/.test(date);

  const classOptions = useMemo(
    () => [
      { label: "All classes", value: ALL },
      ...classes.map((c) => ({
        label: formatClassLabel(str(c.classLevel || c.name), str(c.section)),
        value: str(c.id),
      })),
    ],
    [classes],
  );

  const monthQuery = useQuery({
    queryKey: [
      "attendance-day-month",
      dateYear,
      dateMonth,
      isAllClasses ? null : classId,
    ],
    queryFn: () =>
      attendanceApi.classMonth(
        isAllClasses ? null : classId,
        dateYear,
        dateMonth,
      ),
    enabled: validDate && (isAllClasses || !!classId),
  });

  const holidayKeys = useMemo(
    () => new Set(monthQuery.data?.holidays ?? []),
    [monthQuery.data?.holidays],
  );

  const isHoliday = isHolidayKey(date, holidayKeys);

  const classDayQuery = useQuery({
    queryKey: ["attendance-class-day", classId, date],
    queryFn: async () => {
      const res = await attendanceApi.classAttendance(classId, date);
      return arr(res.records);
    },
    enabled: !isAllClasses && !!classId && validDate && !isHoliday,
  });

  const students: DayStudent[] = useMemo(() => {
    if (isAllClasses) {
      return (monthQuery.data?.students ?? []).map((s) => ({
        studentProfileId: str(s.studentProfileId),
        name: str(s.name),
        rollNumber: str(s.rollNumber),
        classId: str(s.classId),
        classLabel: formatClassLabel(
          str(s.classLevel || s.className),
          str(s.section) || null,
        ),
      }));
    }
    return (classDayQuery.data ?? []).map((r) => {
      const student = obj(r.student);
      return {
        studentProfileId: str(r.studentProfileId),
        name: str(obj(student.user).name) || str(r.name) || "Student",
        rollNumber: str(r.rollNumber),
        classId,
        classLabel: "",
      };
    });
  }, [isAllClasses, monthQuery.data, classDayQuery.data, classId]);

  useEffect(() => {
    if (isHoliday) {
      setDayMarks({});
      setDirty(false);
      return;
    }
    const initial: Record<string, Status | null> = {};
    if (isAllClasses) {
      for (const s of monthQuery.data?.students ?? []) {
        const id = str(s.studentProfileId);
        const days = obj(s.days);
        const status = days[String(dayNum)];
        initial[id] =
          status === "PRESENT" || status === "ABSENT"
            ? (status as Status)
            : null;
      }
    } else {
      for (const r of classDayQuery.data ?? []) {
        const id = str(r.studentProfileId);
        const att = obj(r.attendance);
        initial[id] =
          att.status === "PRESENT" || att.status === "ABSENT"
            ? (att.status as Status)
            : null;
      }
    }
    setDayMarks(initial);
    setDirty(false);
  }, [isAllClasses, monthQuery.data, classDayQuery.data, dayNum, isHoliday]);

  useEffect(() => {
    setError("");
    setMessage("");
  }, [classId, date]);

  const loading = isAllClasses
    ? monthQuery.isLoading
    : monthQuery.isLoading || classDayQuery.isLoading;
  const loadError =
    handleApiError(monthQuery.error, "Failed to load attendance") ||
    (!isAllClasses
      ? handleApiError(classDayQuery.error, "Failed to load class attendance")
      : "");

  function onDateChange(event: DateTimePickerEvent, selected?: Date) {
    if (Platform.OS === "android") {
      setShowDatePicker(false);
    }
    if (event.type === "dismissed") {
      setShowDatePicker(false);
      return;
    }
    if (selected) {
      setDate(toDateInput(selected));
    }
  }

  function setAll(status: Status) {
    if (isHoliday) return;
    const next: Record<string, Status | null> = {};
    for (const s of students) {
      next[s.studentProfileId] = status;
    }
    setDayMarks(next);
    setDirty(true);
    setMessage("");
  }

  function toggleStudent(studentProfileId: string) {
    if (isHoliday) return;
    setDayMarks((prev) => ({
      ...prev,
      [studentProfileId]: cycleStatus(prev[studentProfileId] ?? null),
    }));
    setDirty(true);
    setMessage("");
  }

  async function save() {
    if (isHoliday) {
      setError("Cannot mark attendance on a holiday.");
      return;
    }
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const marked = students.filter(
        (s) =>
          dayMarks[s.studentProfileId] === "PRESENT" ||
          dayMarks[s.studentProfileId] === "ABSENT",
      );
      if (marked.length === 0) {
        setError("Mark at least one student.");
        setSaving(false);
        return;
      }

      if (isAllClasses) {
        await attendanceApi.saveStudentMonth({
          year: dateYear,
          month: dateMonth,
          records: marked.map((s) => ({
            studentProfileId: s.studentProfileId,
            date,
            status: dayMarks[s.studentProfileId] as Status,
            classId: s.classId,
          })),
        });
      } else {
        await attendanceApi.saveStudentAttendance({
          classId,
          date,
          records: marked.map((s) => ({
            studentProfileId: s.studentProfileId,
            status: dayMarks[s.studentProfileId] as Status,
          })),
        });
      }

      setDirty(false);
      setMessage(`Saved attendance for ${marked.length} student(s).`);
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["attendance-day-month"] }),
        qc.invalidateQueries({ queryKey: ["attendance-class-day"] }),
        qc.invalidateQueries({ queryKey: ["attendance-students"] }),
      ]);
    } catch (err) {
      setError(handleApiError(err, "Failed to save attendance"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <View style={styles.wrap}>
      <ChipSelect
        label="Class"
        options={classOptions}
        value={classId}
        onChange={setClassId}
      />

      <View style={styles.dateField}>
        <Text style={styles.dateLabel}>Date</Text>
        <Pressable
          style={styles.dateButton}
          onPress={() => setShowDatePicker(true)}
        >
          <Text style={styles.dateValue}>{formatDisplayDate(date)}</Text>
          <Text style={styles.dateChevron}>Change</Text>
        </Pressable>
      </View>

      {showDatePicker ? (
        <View style={styles.pickerWrap}>
          <DateTimePicker
            value={parseDateInput(date)}
            mode="date"
            display={Platform.OS === "ios" ? "spinner" : "default"}
            onChange={onDateChange}
          />
          {Platform.OS === "ios" ? (
            <Button
              title="Done"
              variant="secondary"
              onPress={() => setShowDatePicker(false)}
            />
          ) : null}
        </View>
      ) : null}

      {isHoliday ? (
        <View style={styles.holidayBanner}>
          <Text style={styles.holidayText}>
            {formatDisplayDate(date)} is a holiday (Sunday or declared).
            Attendance cannot be marked.
          </Text>
        </View>
      ) : null}

      {error ? <Text style={styles.error}>{error}</Text> : null}
      {message ? <Text style={styles.message}>{message}</Text> : null}

      {!isHoliday ? (
        <>
          <ScreenState
            loading={loading}
            error={loadError}
            empty={!loading && !loadError && students.length === 0}
            emptyLabel={
              isAllClasses
                ? "No students enrolled."
                : "No students enrolled in this class."
            }
          />

          {!loading && !loadError && students.length > 0 ? (
            <>
              <View style={styles.actions}>
                <Button
                  title="All present"
                  variant="secondary"
                  onPress={() => setAll("PRESENT")}
                />
                <Button
                  title="All absent"
                  variant="secondary"
                  onPress={() => setAll("ABSENT")}
                />
              </View>
              {dirty ? (
                <Button
                  title="Save attendance"
                  loading={saving}
                  onPress={save}
                />
              ) : null}

              <ScrollView contentContainerStyle={styles.list}>
                {students.map((s) => {
                  const status = dayMarks[s.studentProfileId] ?? null;
                  return (
                    <Pressable
                      key={s.studentProfileId}
                      style={[
                        styles.row,
                        status === "PRESENT" && styles.present,
                        status === "ABSENT" && styles.absent,
                      ]}
                      onPress={() => toggleStudent(s.studentProfileId)}
                    >
                      <View style={{ flex: 1 }}>
                        <Text style={styles.name}>{s.name}</Text>
                        <Text style={styles.meta}>
                          {[
                            isAllClasses ? s.classLabel : null,
                            s.rollNumber ? `Roll ${s.rollNumber}` : null,
                          ]
                            .filter(Boolean)
                            .join(" · ") || "—"}
                        </Text>
                      </View>
                      <Text
                        style={[
                          styles.badge,
                          status === "PRESENT" && styles.badgePresent,
                          status === "ABSENT" && styles.badgeAbsent,
                        ]}
                      >
                        {statusLabel(status)}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
              <Text style={styles.hint}>
                Tap a student to cycle Blank → Present → Absent.
              </Text>
            </>
          ) : null}
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, gap: spacing.md },
  dateField: { gap: spacing.xs },
  dateLabel: {
    fontSize: 13,
    fontWeight: "600",
    color: colors.text,
  },
  dateButton: {
    minHeight: 44,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: spacing.md,
    backgroundColor: colors.inputBg,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  dateValue: { fontSize: 15, color: colors.text, fontWeight: "500" },
  dateChevron: { fontSize: 13, fontWeight: "600", color: colors.primary },
  pickerWrap: { gap: spacing.sm },
  hint: { fontSize: 13, color: colors.muted },
  error: { color: colors.danger, fontSize: 13 },
  message: { color: colors.success, fontSize: 13 },
  holidayBanner: {
    backgroundColor: "#FEF3C7",
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#F59E0B",
    padding: spacing.md,
  },
  holidayText: { color: "#B45309", fontSize: 13, fontWeight: "600" },
  actions: { flexDirection: "row", gap: spacing.sm, flexWrap: "wrap" },
  list: { gap: spacing.sm, paddingBottom: spacing.xl },
  row: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.card,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
  },
  present: { backgroundColor: "#DCFCE7", borderColor: colors.success },
  absent: { backgroundColor: "#FEE2E2", borderColor: colors.danger },
  name: { fontSize: 16, fontWeight: "600", color: colors.text },
  meta: { fontSize: 13, color: colors.muted, marginTop: 2 },
  badge: {
    fontSize: 13,
    fontWeight: "700",
    color: colors.muted,
    minWidth: 64,
    textAlign: "right",
  },
  badgePresent: { color: colors.success },
  badgeAbsent: { color: colors.danger },
});
