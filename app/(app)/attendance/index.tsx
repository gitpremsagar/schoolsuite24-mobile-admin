import { useQuery } from "@tanstack/react-query";
import { router, type Href } from "expo-router";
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
import { MonthRegister } from "@/components/attendance/month-register";
import { Button } from "@/components/ui/button";
import { ChipSelect } from "@/components/ui/chip-select";
import { ScreenState } from "@/components/ui/screen-state";
import { TextField } from "@/components/ui/text-field";
import { handleApiError } from "@/lib/api/errors";
import { attendanceApi, schoolApi } from "@/lib/api/school";
import { formatClassLabel } from "@/lib/class-levels";
import { colors, spacing } from "@/lib/theme";
import { obj, str, type Row } from "@/lib/types";

type Mode = "students" | "staff";
type StudentView = "day" | "register";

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

function pad2(n: number) {
  return String(n).padStart(2, "0");
}

function nowTimeInput() {
  const now = new Date();
  return `${pad2(now.getHours())}:${pad2(now.getMinutes())}`;
}

function isoToTimeInput(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

function localDateTimeIso(
  year: number,
  month: number,
  day: number,
  hhmm: string,
): string {
  const [h, m] = hhmm.split(":").map(Number);
  return new Date(year, month - 1, day, h || 0, m || 0, 0, 0).toISOString();
}

export default function AttendanceScreen() {
  const initial = currentYearMonth();
  const [mode, setMode] = useState<Mode>("students");
  const [studentView, setStudentView] = useState<StudentView>("day");
  const [year, setYear] = useState(initial.year);
  const [month, setMonth] = useState(initial.month);
  const [classId, setClassId] = useState(ALL);
  const [query, setQuery] = useState("");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [selectedStaff, setSelectedStaff] = useState<Row | null>(null);
  const [staffModal, setStaffModal] = useState<{
    staff: Row;
    day: number;
  } | null>(null);
  const [punchInTime, setPunchInTime] = useState("");
  const [punchOutTime, setPunchOutTime] = useState("");

  const classesQuery = useQuery({
    queryKey: ["classes"],
    queryFn: () => schoolApi.classes.list(),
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

  const staffRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (staffAttQuery.data?.staff ?? []).filter((s) => {
      if (!q) return true;
      return str(s.name).toLowerCase().includes(q);
    });
  }, [staffAttQuery.data, query]);

  const holidayKeys = useMemo(
    () => new Set(staffAttQuery.data?.holidays ?? []),
    [staffAttQuery.data?.holidays],
  );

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
      let punchInAt: string | null = null;
      let punchOutAt: string | null = null;
      if (status === "PRESENT") {
        const dayCell = obj(
          obj(staffModal.staff.days)[String(staffModal.day)],
        );
        punchInAt = punchInTime
          ? localDateTimeIso(year, month, staffModal.day, punchInTime)
          : str(dayCell.punchInAt) ||
            localDateTimeIso(year, month, staffModal.day, nowTimeInput());
        punchOutAt = punchOutTime
          ? localDateTimeIso(year, month, staffModal.day, punchOutTime)
          : str(dayCell.punchOutAt) || null;
      }
      await attendanceApi.saveStaffDay({
        staffProfileId: str(staffModal.staff.staffProfileId),
        date: key,
        status,
        punchInAt,
        punchOutAt,
      });
      setStaffModal(null);
      setMessage("Staff attendance updated.");
      await staffAttQuery.refetch();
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
    const dayCell = obj(obj(selectedStaffSynced.days)[String(day)]);
    setPunchInTime(isoToTimeInput(str(dayCell.punchInAt)) || nowTimeInput());
    setPunchOutTime(isoToTimeInput(str(dayCell.punchOutAt)));
    setStaffModal({ staff: selectedStaffSynced, day });
  }

  const loadError =
    mode === "staff"
      ? staffAttQuery.error
        ? handleApiError(staffAttQuery.error, "Failed to load staff attendance")
        : ""
      : "";

  const loading = mode === "staff" ? staffAttQuery.isLoading : false;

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
            setSelectedStaff(null);
            setMessage("");
            setError("");
          }}
        />

        {mode === "students" ? (
          <ChipSelect
            options={[
              { label: "Day", value: "day" },
              { label: "Register", value: "register" },
            ]}
            value={studentView}
            onChange={(v) => {
              setStudentView(v as StudentView);
              setMessage("");
              setError("");
            }}
          />
        ) : null}

        {mode === "staff" ? (
          <Button
            title="Scan staff ID card"
            onPress={() =>
              router.push("/(app)/attendance/id-card-scan" as Href)
            }
          />
        ) : null}

        {mode === "staff" ||
        (mode === "students" && studentView === "register") ? (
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

        {mode === "students" && studentView === "register" ? (
          <ChipSelect
            options={classOptions}
            value={classId}
            onChange={setClassId}
          />
        ) : null}

        {((mode === "students" && studentView === "register") ||
          (mode === "staff" && !selectedStaff)) && (
          <TextField
            placeholder="Search by name"
            value={query}
            onChangeText={setQuery}
          />
        )}

        {error ? <Text style={styles.error}>{error}</Text> : null}
        {message ? <Text style={styles.message}>{message}</Text> : null}
      </View>

      {mode === "students" && studentView === "day" ? (
        <View style={styles.classDayWrap}>
          <ClassDayAttendance classes={classesQuery.data?.classes ?? []} />
        </View>
      ) : null}

      {mode === "students" && studentView === "register" ? (
        <View style={styles.registerWrap}>
          <MonthRegister
            classId={classId === ALL ? null : classId}
            year={year}
            month={month}
            searchQuery={query}
          />
        </View>
      ) : null}

      {mode === "staff" ? (
        <ScreenState loading={loading} error={loadError} />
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
            <TextField
              label="Punch in (HH:MM)"
              value={punchInTime}
              onChangeText={setPunchInTime}
              placeholder="09:00"
            />
            <TextField
              label="Punch out (HH:MM)"
              value={punchOutTime}
              onChangeText={setPunchOutTime}
              placeholder="16:00"
            />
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
  classDayWrap: {
    flex: 1,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.lg,
  },
  registerWrap: {
    flex: 1,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.lg,
  },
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
