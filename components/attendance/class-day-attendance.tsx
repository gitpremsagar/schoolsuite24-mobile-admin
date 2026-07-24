import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import {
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
import { TextField } from "@/components/ui/text-field";
import { handleApiError } from "@/lib/api/errors";
import { attendanceApi } from "@/lib/api/school";
import { formatClassLabel } from "@/lib/class-levels";
import { colors, spacing } from "@/lib/theme";
import { arr, obj, str, type Row } from "@/lib/types";

type Status = "PRESENT" | "ABSENT";

function todayInput() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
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

export function ClassDayAttendance({ classes }: { classes: Row[] }) {
  const qc = useQueryClient();
  const [classId, setClassId] = useState("");
  const [date, setDate] = useState(todayInput);
  const [dayMarks, setDayMarks] = useState<Record<string, Status | null>>({});
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const classOptions = useMemo(
    () =>
      classes.map((c) => ({
        label: formatClassLabel(str(c.classLevel || c.name), str(c.section)),
        value: str(c.id),
      })),
    [classes],
  );

  const dateYear = Number(date.slice(0, 4)) || new Date().getFullYear();
  const dateMonth = Number(date.slice(5, 7)) || new Date().getMonth() + 1;

  const holidaysQuery = useQuery({
    queryKey: ["attendance-students-holidays", dateYear, dateMonth, classId],
    queryFn: () =>
      attendanceApi.classMonth(classId || null, dateYear, dateMonth),
    enabled: /^\d{4}-\d{2}-\d{2}$/.test(date),
  });

  const holidayKeys = useMemo(
    () => new Set(holidaysQuery.data?.holidays ?? []),
    [holidaysQuery.data?.holidays],
  );

  const isHoliday = isHolidayKey(date, holidayKeys);

  const dayQuery = useQuery({
    queryKey: ["attendance-class-day", classId, date],
    queryFn: async () => {
      const res = await attendanceApi.classAttendance(classId, date);
      const list = arr(res.records);
      const initial: Record<string, Status | null> = {};
      for (const r of list) {
        const spid = str(r.studentProfileId);
        const att = obj(r.attendance);
        if (att.status === "PRESENT" || att.status === "ABSENT") {
          initial[spid] = att.status as Status;
        } else {
          initial[spid] = null;
        }
      }
      setDayMarks(initial);
      setDirty(false);
      return list;
    },
    enabled: !!classId && /^\d{4}-\d{2}-\d{2}$/.test(date) && !isHoliday,
  });

  useEffect(() => {
    setError("");
    setMessage("");
  }, [classId, date]);

  const records = dayQuery.data ?? [];
  const loadError = dayQuery.error
    ? handleApiError(dayQuery.error, "Failed to load class attendance")
    : "";

  function setAll(status: Status) {
    if (isHoliday) return;
    const next: Record<string, Status | null> = {};
    for (const r of records) {
      next[str(r.studentProfileId)] = status;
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
      const payload = records
        .map((r) => str(r.studentProfileId))
        .filter((id) => dayMarks[id] === "PRESENT" || dayMarks[id] === "ABSENT")
        .map((id) => ({
          studentProfileId: id,
          status: dayMarks[id] as Status,
        }));
      if (payload.length === 0) {
        setError("Mark at least one student.");
        setSaving(false);
        return;
      }
      await attendanceApi.saveStudentAttendance({
        classId,
        date,
        records: payload,
      });
      setDirty(false);
      setMessage(`Saved attendance for ${payload.length} student(s).`);
      await qc.invalidateQueries({ queryKey: ["attendance-class-day"] });
      await qc.invalidateQueries({ queryKey: ["attendance-students"] });
      await dayQuery.refetch();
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
      <TextField
        label="Date (YYYY-MM-DD)"
        value={date}
        onChangeText={setDate}
        placeholder={todayInput()}
        autoCapitalize="none"
      />

      {!classId ? (
        <Text style={styles.hint}>Select a class to take attendance.</Text>
      ) : null}

      {classId && isHoliday ? (
        <View style={styles.holidayBanner}>
          <Text style={styles.holidayText}>
            {date} is a holiday (Sunday or declared). Attendance cannot be
            marked.
          </Text>
        </View>
      ) : null}

      {error ? <Text style={styles.error}>{error}</Text> : null}
      {message ? <Text style={styles.message}>{message}</Text> : null}

      {classId && !isHoliday ? (
        <>
          <ScreenState
            loading={dayQuery.isLoading}
            error={loadError}
            empty={!dayQuery.isLoading && !loadError && records.length === 0}
            emptyLabel="No students enrolled in this class."
          />

          {!dayQuery.isLoading && !loadError && records.length > 0 ? (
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
                  title="Save class attendance"
                  loading={saving}
                  onPress={save}
                />
              ) : null}

              <ScrollView contentContainerStyle={styles.list}>
                {records.map((r) => {
                      const id = str(r.studentProfileId);
                      const student = obj(r.student);
                      const name =
                        str(obj(student.user).name) ||
                        str(r.name) ||
                        "Student";
                      const status = dayMarks[id] ?? null;
                  return (
                    <Pressable
                      key={id}
                      style={[
                        styles.row,
                        status === "PRESENT" && styles.present,
                        status === "ABSENT" && styles.absent,
                      ]}
                      onPress={() => toggleStudent(id)}
                    >
                      <View style={{ flex: 1 }}>
                        <Text style={styles.name}>{name}</Text>
                        <Text style={styles.meta}>
                          Roll: {str(r.rollNumber) || "—"}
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
