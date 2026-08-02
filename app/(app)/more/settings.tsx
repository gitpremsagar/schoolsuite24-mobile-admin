import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from "react-native";
import { Button } from "@/components/ui/button";
import { ScreenState } from "@/components/ui/screen-state";
import { TextField } from "@/components/ui/text-field";
import { handleApiError } from "@/lib/api/errors";
import { schoolApi } from "@/lib/api/school";
import { colors, spacing } from "@/lib/theme";
import { str } from "@/lib/types";

const FIELDS: Array<{ key: string; label: string }> = [
  { key: "name", label: "School name" },
  { key: "code", label: "Code" },
  { key: "email", label: "Email" },
  { key: "phone", label: "Phone" },
  { key: "addressLine1", label: "Address line 1" },
  { key: "addressLine2", label: "Address line 2" },
  { key: "city", label: "City" },
  { key: "state", label: "State" },
  { key: "country", label: "Country" },
  { key: "postalCode", label: "Postal code" },
];

export default function SettingsScreen() {
  const qc = useQueryClient();
  const [form, setForm] = useState<Record<string, string>>({});
  const [establishedYear, setEstablishedYear] = useState("");
  const [saturdayIsWorkingDay, setSaturdayIsWorkingDay] = useState(true);
  const [adminPassword, setAdminPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);

  const query = useQuery({
    queryKey: ["school-me"],
    queryFn: () => schoolApi.me(),
  });

  useEffect(() => {
    if (!query.data?.school || ready) return;
    const school = query.data.school;
    const next: Record<string, string> = {};
    for (const f of FIELDS) next[f.key] = str(school[f.key]);
    setForm(next);
    setEstablishedYear(str(school.establishedYear));
    setSaturdayIsWorkingDay(school.saturdayIsWorkingDay !== false);
    setReady(true);
  }, [query.data, ready]);

  async function onSave() {
    if (!adminPassword.trim()) {
      setError("Enter your admin password to save settings.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const body: Record<string, unknown> = {};
      for (const f of FIELDS) body[f.key] = form[f.key] ?? "";
      body.establishedYear = establishedYear ? Number(establishedYear) : null;
      body.saturdayIsWorkingDay = saturdayIsWorkingDay;
      body.adminPassword = adminPassword;
      await schoolApi.updateMe(body);
      setAdminPassword("");
      await qc.invalidateQueries({ queryKey: ["school-me"] });
      Alert.alert("Saved", "School profile updated.");
    } catch (err) {
      setError(handleApiError(err, "Failed to update school"));
    } finally {
      setSaving(false);
    }
  }

  const loadError = query.error
    ? handleApiError(query.error, "Failed to load school")
    : "";

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView
        style={styles.screen}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <ScreenState loading={query.isLoading || !ready} error={loadError} />
        {ready ? (
          <>
            {FIELDS.map((f) => (
              <TextField
                key={f.key}
                label={f.label}
                value={form[f.key] ?? ""}
                onChangeText={(v) =>
                  setForm((p) => ({ ...p, [f.key]: v }))
                }
              />
            ))}
            <TextField
              label="Established year"
              keyboardType="number-pad"
              value={establishedYear}
              onChangeText={setEstablishedYear}
            />
            <View style={styles.switchRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.switchLabel}>Saturday is a working day</Text>
                <Text style={styles.switchHint}>
                  Affects attendance calendars and timetables
                </Text>
              </View>
              <Switch
                value={saturdayIsWorkingDay}
                onValueChange={setSaturdayIsWorkingDay}
              />
            </View>
            <TextField
              label="Admin password *"
              secureTextEntry
              value={adminPassword}
              onChangeText={setAdminPassword}
            />
            {error ? <Text style={styles.error}>{error}</Text> : null}
            <Button title="Save settings" loading={saving} onPress={onSave} />
          </>
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing.lg, gap: spacing.md, paddingBottom: 40 },
  error: { color: colors.danger, fontSize: 13 },
  switchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    backgroundColor: colors.card,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
  },
  switchLabel: { fontSize: 14, fontWeight: "600", color: colors.text },
  switchHint: { fontSize: 12, color: colors.muted, marginTop: 2 },
});
