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
import { ScreenState } from "@/components/ui/screen-state";
import { handleApiError } from "@/lib/api/errors";
import { attendanceApi } from "@/lib/api/school";
import { formatClassLabel } from "@/lib/class-levels";
import { colors, spacing } from "@/lib/theme";
import { obj, str } from "@/lib/types";

type Status = "PRESENT" | "ABSENT";

function dateKey(year: number, month: number, day: number) {
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function cycleStatus(current: Status | null): Status | null {
  if (current == null) return "PRESENT";
  if (current === "PRESENT") return "ABSENT";
  return null;
}

function statusLetter(status: Status | null, holiday: boolean) {
  if (holiday) return "H";
  if (status === "PRESENT") return "P";
  if (status === "ABSENT") return "A";
  return "";
}

type Props = {
  classId: string | null;
  year: number;
  month: number;
  searchQuery?: string;
};

export function MonthRegister({
  classId,
  year,
  month,
  searchQuery = "",
}: Props) {
  const qc = useQueryClient();
  const [marks, setMarks] = useState<
    Record<string, Record<string, Status | null>>
  >({});
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const query = useQuery({
    queryKey: ["attendance-register", year, month, classId],
    queryFn: () => attendanceApi.classMonth(classId, year, month),
  });

  const holidayKeys = useMemo(
    () => new Set(query.data?.holidays ?? []),
    [query.data?.holidays],
  );

  const daysInMonth =
    query.data?.daysInMonth ?? new Date(Date.UTC(year, month, 0)).getUTCDate();

  useEffect(() => {
    const next: Record<string, Record<string, Status | null>> = {};
    for (const s of query.data?.students ?? []) {
      const id = str(s.studentProfileId);
      const dayMap = obj(s.days);
      const mapped: Record<string, Status | null> = {};
      for (let day = 1; day <= daysInMonth; day++) {
        const status = dayMap[String(day)];
        mapped[String(day)] =
          status === "PRESENT" || status === "ABSENT"
            ? (status as Status)
            : null;
      }
      next[id] = mapped;
    }
    setMarks(next);
    setDirty(false);
    setError("");
    setMessage("");
  }, [query.data, daysInMonth]);

  const students = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return (query.data?.students ?? []).filter((s) => {
      if (!q) return true;
      return (
        str(s.name).toLowerCase().includes(q) ||
        str(s.rollNumber).toLowerCase().includes(q)
      );
    });
  }, [query.data, searchQuery]);

  const studentClassById = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of query.data?.students ?? []) {
      map.set(str(s.studentProfileId), str(s.classId));
    }
    return map;
  }, [query.data]);

  function toggleDay(studentProfileId: string, day: number) {
    const key = dateKey(year, month, day);
    if (isHolidayKey(key, holidayKeys)) return;
    setMarks((prev) => {
      const current = prev[studentProfileId]?.[String(day)] ?? null;
      return {
        ...prev,
        [studentProfileId]: {
          ...prev[studentProfileId],
          [String(day)]: cycleStatus(current),
        },
      };
    });
    setDirty(true);
    setMessage("");
  }

  async function save() {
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
        const studentClassId = studentClassById.get(studentId) || classId;
        if (!studentClassId) continue;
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
      setMessage("Attendance register saved.");
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["attendance-register"] }),
        qc.invalidateQueries({ queryKey: ["attendance-students"] }),
        qc.invalidateQueries({ queryKey: ["attendance-day-month"] }),
      ]);
    } catch (err) {
      setError(handleApiError(err, "Failed to save register"));
    } finally {
      setSaving(false);
    }
  }

  const loadError = query.error
    ? handleApiError(query.error, "Failed to load register")
    : "";

  return (
    <View style={styles.wrap}>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {message ? <Text style={styles.message}>{message}</Text> : null}

      {dirty ? (
        <Button title="Save register" loading={saving} onPress={save} />
      ) : null}

      <ScreenState
        loading={query.isLoading}
        error={loadError}
        empty={!query.isLoading && !loadError && students.length === 0}
        emptyLabel="No students for this filter."
      />

      {!query.isLoading && !loadError && students.length > 0 ? (
        <ScrollView contentContainerStyle={styles.list}>
          <Text style={styles.hint}>
            Tap a day cell to cycle blank → P → A. Holidays are locked.
          </Text>
          {students.map((s) => {
            const id = str(s.studentProfileId);
            const studentMarks = marks[id] ?? {};
            return (
              <View key={id} style={styles.card}>
                <Text style={styles.name}>{str(s.name)}</Text>
                <Text style={styles.meta}>
                  {formatClassLabel(
                    str(s.classLevel || s.className),
                    str(s.section) || null,
                  )}
                  {str(s.rollNumber) ? ` · Roll ${str(s.rollNumber)}` : ""}
                </Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.daysRow}
                >
                  {Array.from({ length: daysInMonth }, (_, i) => i + 1).map(
                    (day) => {
                      const key = dateKey(year, month, day);
                      const holiday = isHolidayKey(key, holidayKeys);
                      const status = studentMarks[String(day)] ?? null;
                      return (
                        <Pressable
                          key={day}
                          disabled={holiday}
                          onPress={() => toggleDay(id, day)}
                          style={[
                            styles.dayCell,
                            holiday && styles.dayHoliday,
                            status === "PRESENT" && styles.dayPresent,
                            status === "ABSENT" && styles.dayAbsent,
                          ]}
                        >
                          <Text style={styles.dayNum}>{day}</Text>
                          <Text
                            style={[
                              styles.dayLetter,
                              holiday && styles.dayLetterHoliday,
                              status === "PRESENT" && styles.dayLetterPresent,
                              status === "ABSENT" && styles.dayLetterAbsent,
                            ]}
                          >
                            {statusLetter(status, holiday)}
                          </Text>
                        </Pressable>
                      );
                    },
                  )}
                </ScrollView>
              </View>
            );
          })}
        </ScrollView>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, gap: spacing.md },
  list: { gap: spacing.md, paddingBottom: 40 },
  hint: { fontSize: 13, color: colors.muted },
  error: { color: colors.danger, fontSize: 13 },
  message: { color: colors.success, fontSize: 13 },
  card: {
    backgroundColor: colors.card,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.sm,
  },
  name: { fontSize: 15, fontWeight: "700", color: colors.text },
  meta: { fontSize: 12, color: colors.muted },
  daysRow: { gap: 6, paddingVertical: 2 },
  dayCell: {
    width: 36,
    height: 44,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.bg,
  },
  dayHoliday: {
    backgroundColor: "#FEF3C7",
    borderColor: "#F59E0B",
    opacity: 0.85,
  },
  dayPresent: {
    backgroundColor: "#DCFCE7",
    borderColor: colors.success,
  },
  dayAbsent: {
    backgroundColor: "#FEE2E2",
    borderColor: colors.danger,
  },
  dayNum: { fontSize: 10, color: colors.muted, fontWeight: "600" },
  dayLetter: { fontSize: 13, fontWeight: "800", color: colors.muted },
  dayLetterHoliday: { color: "#B45309" },
  dayLetterPresent: { color: colors.success },
  dayLetterAbsent: { color: colors.danger },
});
