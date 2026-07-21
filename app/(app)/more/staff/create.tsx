import { useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState } from "react";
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
import { TextField } from "@/components/ui/text-field";
import { handleApiError } from "@/lib/api/errors";
import { schoolApi } from "@/lib/api/school";
import { colors, spacing } from "@/lib/theme";

export default function CreateStaffScreen() {
  const qc = useQueryClient();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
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

  async function onSave() {
    if (!form.name || !form.email || !form.password || !form.employeeCode) {
      setError("Name, email, password, and employee code are required.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      await schoolApi.staff.create({
        name: form.name.trim(),
        email: form.email.trim(),
        password: form.password,
        staffType: form.staffType,
        employeeCode: form.employeeCode.trim(),
        ...(form.phone ? { phone: form.phone } : {}),
        ...(form.designation ? { designation: form.designation } : {}),
        ...(form.department ? { department: form.department } : {}),
        isCurrentlyWorking: form.isCurrentlyWorking,
      });
      await qc.invalidateQueries({ queryKey: ["staff"] });
      Alert.alert("Created", "Staff member created.");
      router.back();
    } catch (err) {
      setError(handleApiError(err, "Failed to create staff"));
    } finally {
      setSaving(false);
    }
  }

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
        <TextField
          label="Name *"
          value={form.name}
          onChangeText={(name) => setForm((p) => ({ ...p, name }))}
        />
        <TextField
          label="Email *"
          autoCapitalize="none"
          keyboardType="email-address"
          value={form.email}
          onChangeText={(email) => setForm((p) => ({ ...p, email }))}
        />
        <TextField
          label="Password *"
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
          label="Employee code *"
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
          onChangeText={(department) => setForm((p) => ({ ...p, department }))}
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
        <Button title="Create staff" loading={saving} onPress={onSave} />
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
