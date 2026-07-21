import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useMemo, useState } from "react";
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
import { formatClassLabel } from "@/lib/class-levels";
import { colors, spacing } from "@/lib/theme";
import { str } from "@/lib/types";

export default function CreateStudentScreen() {
  const qc = useQueryClient();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState({
    name: "",
    email: "",
    password: "",
    phone: "",
    admissionNumber: "",
    rollNumber: "",
    fatherName: "",
    motherName: "",
    academicYearId: "",
    classId: "",
    isCurrentlyStudying: true,
  });

  const yearsQuery = useQuery({
    queryKey: ["academic-years"],
    queryFn: () => schoolApi.academicYears.list(),
  });

  const classesQuery = useQuery({
    queryKey: ["classes", form.academicYearId],
    queryFn: () => schoolApi.classes.list(form.academicYearId || undefined),
  });

  const yearOptions = useMemo(
    () =>
      (yearsQuery.data?.academicYears ?? []).map((y) => ({
        label: str(y.name) + (y.isCurrent ? " (current)" : ""),
        value: str(y.id),
      })),
    [yearsQuery.data],
  );

  const classOptions = useMemo(
    () =>
      (classesQuery.data?.classes ?? [])
        .filter(
          (c) =>
            !form.academicYearId ||
            str(c.academicYearId) === form.academicYearId,
        )
        .map((c) => ({
          label: formatClassLabel(str(c.classLevel || c.name), str(c.section)),
          value: str(c.id),
        })),
    [classesQuery.data, form.academicYearId],
  );

  async function onSave() {
    if (!form.name.trim() || !form.email.trim() || !form.password) {
      setError("Name, email, and password are required.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      await schoolApi.students.create({
        name: form.name.trim(),
        email: form.email.trim(),
        password: form.password,
        ...(form.phone ? { phone: form.phone } : {}),
        ...(form.admissionNumber
          ? { admissionNumber: form.admissionNumber }
          : {}),
        ...(form.rollNumber ? { rollNumber: form.rollNumber } : {}),
        ...(form.fatherName ? { fatherName: form.fatherName } : {}),
        ...(form.motherName ? { motherName: form.motherName } : {}),
        isCurrentlyStudying: form.isCurrentlyStudying,
        ...(form.classId && form.academicYearId
          ? { classId: form.classId, academicYearId: form.academicYearId }
          : {}),
      });
      await qc.invalidateQueries({ queryKey: ["students"] });
      await qc.invalidateQueries({ queryKey: ["dashboard"] });
      Alert.alert("Created", "Student created successfully.");
      router.back();
    } catch (err) {
      setError(handleApiError(err, "Failed to create student"));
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
          keyboardType="phone-pad"
          value={form.phone}
          onChangeText={(phone) => setForm((p) => ({ ...p, phone }))}
        />
        <TextField
          label="Admission number"
          value={form.admissionNumber}
          onChangeText={(admissionNumber) =>
            setForm((p) => ({ ...p, admissionNumber }))
          }
        />
        <TextField
          label="Roll number"
          value={form.rollNumber}
          onChangeText={(rollNumber) => setForm((p) => ({ ...p, rollNumber }))}
        />
        <TextField
          label="Father's name"
          value={form.fatherName}
          onChangeText={(fatherName) => setForm((p) => ({ ...p, fatherName }))}
        />
        <TextField
          label="Mother's name"
          value={form.motherName}
          onChangeText={(motherName) => setForm((p) => ({ ...p, motherName }))}
        />

        <ChipSelect
          label="Academic year"
          options={yearOptions}
          value={form.academicYearId}
          onChange={(academicYearId) =>
            setForm((p) => ({ ...p, academicYearId, classId: "" }))
          }
        />
        <ChipSelect
          label="Class"
          options={classOptions}
          value={form.classId}
          onChange={(classId) => setForm((p) => ({ ...p, classId }))}
        />

        <View style={styles.switchRow}>
          <Text style={styles.switchLabel}>Currently studying</Text>
          <Switch
            value={form.isCurrentlyStudying}
            onValueChange={(isCurrentlyStudying) =>
              setForm((p) => ({ ...p, isCurrentlyStudying }))
            }
          />
        </View>

        {error ? <Text style={styles.error}>{error}</Text> : null}
        <Button title="Create student" loading={saving} onPress={onSave} />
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
