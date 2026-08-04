import DateTimePicker, {
  type DateTimePickerEvent,
} from "@react-native-community/datetimepicker";
import { useState } from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { Button } from "@/components/ui/button";
import { colors, spacing } from "@/lib/theme";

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
  if (!iso) return "Select date";
  return parseDateInput(iso).toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

type Props = {
  label?: string;
  value: string;
  onChange: (value: string) => void;
};

export function DateField({ label, value, onChange }: Props) {
  const [open, setOpen] = useState(false);

  function onPickerChange(event: DateTimePickerEvent, selected?: Date) {
    if (Platform.OS === "android") {
      setOpen(false);
    }
    if (event.type === "dismissed") {
      setOpen(false);
      return;
    }
    if (selected) {
      onChange(toDateInput(selected));
    }
  }

  return (
    <View style={styles.wrap}>
      {label ? <Text style={styles.label}>{label}</Text> : null}
      <Pressable style={styles.button} onPress={() => setOpen(true)}>
        <Text style={[styles.value, !value ? styles.placeholder : null]}>
          {formatDisplayDate(value)}
        </Text>
        <Text style={styles.chevron}>Change</Text>
      </Pressable>
      {open ? (
        <View style={styles.pickerWrap}>
          <DateTimePicker
            value={parseDateInput(value || toDateInput(new Date()))}
            mode="date"
            display={Platform.OS === "ios" ? "spinner" : "default"}
            onChange={onPickerChange}
          />
          {Platform.OS === "ios" ? (
            <Button
              title="Done"
              variant="secondary"
              onPress={() => setOpen(false)}
            />
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.xs },
  label: {
    fontSize: 13,
    fontWeight: "600",
    color: colors.text,
  },
  button: {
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
  value: { fontSize: 15, color: colors.text, fontWeight: "500" },
  placeholder: { color: colors.muted, fontWeight: "400" },
  chevron: { fontSize: 13, fontWeight: "600", color: colors.primary },
  pickerWrap: { gap: spacing.sm },
});
