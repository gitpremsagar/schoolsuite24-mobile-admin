import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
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
import { ChipSelect } from "@/components/ui/chip-select";
import { ScreenState } from "@/components/ui/screen-state";
import { TextField } from "@/components/ui/text-field";
import { handleApiError } from "@/lib/api/errors";
import { schoolApi } from "@/lib/api/school";
import { colors, spacing } from "@/lib/theme";
import { obj, str } from "@/lib/types";

export default function EditStaffScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const qc = useQueryClient();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);
  const [form, setForm] = useState({
    name: "",
    email: "",
    password: "",
    phone: "",
    staffType: "TEACHER",
    employeeCode: "",
    designation: "",
    department: "",
    isCurrentlyWorking: true,
  });

  const query = useQuery({
    queryKey: ["staff", id],
    queryFn: () => schoolApi.staff.get(id!),
    enabled: !!id,
  });

  useEffect(() => {
    if (!query.data?.staff || ready) return;
    const s = query.data.staff;
    const user = obj(s.user);
    setForm({
      name: str(user.name),
      email: str(user.email),
      password: "",
      phone: str(user.phone),
      staffType: str(s.staffType) || "TEACHER",
      employeeCode: str(s.employeeCode),
      designation: str(s.designation),
      department: str(s.department),
      isCurrentlyWorking: s.isCurrentlyWorking !== false,
    });
    setReady(true);
  }, [query.data, ready]);

  async function onSave() {
    setSaving(true);
    setError("");
    try {
      await schoolApi.staff.update(id!, {
        name: form.name.trim(),
        email: form.email.trim(),
        ...(form.password ? { password: form.password } : {}),
        phone: form.phone || null,
        staffType: form.staffType,
        employeeCode: form.employeeCode,
        designation: form.designation || null,
        department: form.department || null,
        isCurrentlyWorking: form.isCurrentlyWorking,
      });
      await qc.invalidateQueries({ queryKey: ["staff"] });
      await qc.invalidateQueries({ queryKey: ["staff", id] });
      Alert.alert("Saved", "Staff updated.");
      router.back();
    } catch (err) {
      setError(handleApiError(err, "Failed to update staff"));
    } finally {
      setSaving(false);
    }
  }

  const loadError = query.error
    ? handleApiError(query.error, "Failed to load staff")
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
            <TextField
              label="Name"
              value={form.name}
              onChangeText={(name) => setForm((p) => ({ ...p, name }))}
            />
            <TextField
              label="Email"
              autoCapitalize="none"
              value={form.email}
              onChangeText={(email) => setForm((p) => ({ ...p, email }))}
            />
            <TextField
              label="New password (optional)"
              secureTextEntry
              value={form.password}
              onChangeText={(password) => setForm((p) => ({ ...p, password }))}
            />
            <TextField
              label="Phone"
              value={form.phone}
              onChangeText={(phone) => setForm((p) => ({ ...p, phone }))}
            />
            <ChipSelect
              label="Type"
              options={[
                { label: "Teacher", value: "TEACHER" },
                { label: "Employee", value: "EMPLOYEE" },
              ]}
              value={form.staffType}
              onChange={(staffType) => setForm((p) => ({ ...p, staffType }))}
            />
            <TextField
              label="Employee code"
              value={form.employeeCode}
              onChangeText={(employeeCode) =>
                setForm((p) => ({ ...p, employeeCode }))
              }
            />
            <TextField
              label="Designation"
              value={form.designation}
              onChangeText={(designation) =>
                setForm((p) => ({ ...p, designation }))
              }
            />
            <TextField
              label="Department"
              value={form.department}
              onChangeText={(department) =>
                setForm((p) => ({ ...p, department }))
              }
            />
            <View style={styles.switchRow}>
              <Text style={styles.switchLabel}>Currently working</Text>
              <Switch
                value={form.isCurrentlyWorking}
                onValueChange={(isCurrentlyWorking) =>
                  setForm((p) => ({ ...p, isCurrentlyWorking }))
                }
              />
            </View>
            {error ? <Text style={styles.error}>{error}</Text> : null}
            <Button title="Save changes" loading={saving} onPress={onSave} />
          </>
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing.lg, gap: spacing.md, paddingBottom: 40 },
  switchRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  switchLabel: { fontSize: 14, fontWeight: "600", color: colors.text },
  error: { color: colors.danger, fontSize: 13 },
});
