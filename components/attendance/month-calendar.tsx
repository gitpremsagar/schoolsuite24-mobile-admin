import { Pressable, StyleSheet, Text, View } from "react-native";
import { colors, spacing } from "@/lib/theme";

export type CalendarDayStatus = "PRESENT" | "ABSENT" | null;

type Props = {
  year: number;
  month: number;
  /** Map of day-of-month (1–31) → attendance status */
  marks: Record<string, CalendarDayStatus>;
  /** YYYY-MM-DD keys that are holidays (API Sundays ∪ declared) */
  holidayKeys: Set<string>;
  onPressDay?: (day: number) => void;
};

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function dateKey(year: number, month: number, day: number) {
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** UTC Sunday check for YYYY-MM-DD (fallback if API omits holidays). */
function isSundayKey(key: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key);
  if (!m) return false;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return d.getUTCDay() === 0;
}

export function isHolidayKey(key: string, holidayKeys: Set<string>): boolean {
  return holidayKeys.has(key) || isSundayKey(key);
}

function statusLetter(status: CalendarDayStatus, holiday: boolean) {
  if (holiday) return "H";
  if (status === "PRESENT") return "P";
  if (status === "ABSENT") return "A";
  return "";
}

export function MonthCalendar({
  year,
  month,
  marks,
  holidayKeys,
  onPressDay,
}: Props) {
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  // Week starts Sunday to match holiday Sundays visually
  const firstWeekday = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();

  const cells: Array<{ day: number | null }> = [];
  for (let i = 0; i < firstWeekday; i++) cells.push({ day: null });
  for (let day = 1; day <= daysInMonth; day++) cells.push({ day });
  while (cells.length % 7 !== 0) cells.push({ day: null });

  return (
    <View style={styles.wrap}>
      <View style={styles.weekRow}>
        {WEEKDAYS.map((d) => (
          <Text
            key={d}
            style={[styles.weekday, d === "Sun" && styles.weekdayHoliday]}
          >
            {d}
          </Text>
        ))}
      </View>
      <View style={styles.grid}>
        {cells.map((cell, idx) => {
          if (cell.day == null) {
            return <View key={`e-${idx}`} style={styles.cell} />;
          }
          const day = cell.day;
          const key = dateKey(year, month, day);
          const holiday = isHolidayKey(key, holidayKeys);
          const status = marks[String(day)] ?? null;
          const disabled = holiday || !onPressDay;

          return (
            <Pressable
              key={key}
              disabled={disabled}
              onPress={() => onPressDay?.(day)}
              style={[
                styles.cell,
                styles.dayCell,
                holiday && styles.holiday,
                !holiday && status === "PRESENT" && styles.present,
                !holiday && status === "ABSENT" && styles.absent,
              ]}
            >
              <Text style={[styles.dayNum, holiday && styles.holidayText]}>
                {day}
              </Text>
              <Text
                style={[
                  styles.mark,
                  holiday && styles.holidayText,
                  !holiday && status === "PRESENT" && styles.presentText,
                  !holiday && status === "ABSENT" && styles.absentText,
                ]}
              >
                {statusLetter(status, holiday)}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <View style={styles.legend}>
        <Text style={styles.legendItem}>P Present</Text>
        <Text style={styles.legendItem}>A Absent</Text>
        <Text style={[styles.legendItem, styles.holidayText]}>H Holiday</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    backgroundColor: colors.card,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.sm,
  },
  weekRow: {
    flexDirection: "row",
  },
  weekday: {
    flex: 1,
    textAlign: "center",
    fontSize: 11,
    fontWeight: "700",
    color: colors.muted,
    marginBottom: 4,
  },
  weekdayHoliday: {
    color: "#B45309",
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
  },
  cell: {
    width: `${100 / 7}%` as unknown as number,
    aspectRatio: 1,
    padding: 2,
  },
  dayCell: {
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bg,
    alignItems: "center",
    justifyContent: "center",
  },
  holiday: {
    backgroundColor: "#FEF3C7",
    borderColor: "#F59E0B",
  },
  present: {
    backgroundColor: "#DCFCE7",
    borderColor: colors.success,
  },
  absent: {
    backgroundColor: "#FEE2E2",
    borderColor: colors.danger,
  },
  dayNum: {
    fontSize: 11,
    color: colors.muted,
    fontWeight: "600",
  },
  mark: {
    fontSize: 13,
    fontWeight: "800",
    color: colors.text,
    minHeight: 16,
  },
  holidayText: {
    color: "#B45309",
  },
  presentText: {
    color: colors.success,
  },
  absentText: {
    color: colors.danger,
  },
  legend: {
    flexDirection: "row",
    justifyContent: "space-around",
    paddingTop: spacing.xs,
  },
  legendItem: {
    fontSize: 11,
    color: colors.muted,
    fontWeight: "600",
  },
});
