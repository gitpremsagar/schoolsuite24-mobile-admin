import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useState } from "react";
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
import { formatClassLabel } from "@/lib/class-levels";
import { colors, spacing } from "@/lib/theme";
import { arr, obj, str } from "@/lib/types";

export default function EditStudentScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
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
  const [ready, setReady] = useState(false);

  const studentQuery = useQuery({
    queryKey: ["student", id],
    queryFn: () => schoolApi.students.get(id!),
    enabled: !!id,
  });
  const yearsQuery = useQuery({
    queryKey: ["academic-years"],
    queryFn: () => schoolApi.academicYears.list(),
  });
  const classesQuery = useQuery({
    queryKey: ["classes", form.academicYearId],
    queryFn: () => schoolApi.classes.list(form.academicYearId || undefined),
  });

  useEffect(() => {
    if (!studentQuery.data?.student || ready) return;
    const s = studentQuery.data.student;
    const user = obj(s.user);
    const enrollment = arr(s.enrollments)[0];
    const enr = enrollment ? obj(enrollment) : {};
    setForm({
      name: str(user.name),
      email: str(user.email),
      password: "",
      phone: str(user.phone),
      admissionNumber: str(s.admissionNumber),
      rollNumber: str(s.rollNumber),
      fatherName: str(s.fatherName),
      motherName: str(s.motherName),
      academicYearId: str(enr.academicYearId),
      classId: str(enr.classId),
      isCurrentlyStudying: s.isCurrentlyStudying !== false,
    });
    setReady(true);
  }, [studentQuery.data, ready]);

  const yearOptions = useMemo(
    () =>
      (yearsQuery.data?.academicYears ?? []).map((y) => ({
        label: str(y.name),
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
    setSaving(true);
    setError("");
    try {
      await schoolApi.students.update(id!, {
        name: form.name.trim(),
        email: form.email.trim(),
        ...(form.password ? { password: form.password } : {}),
        phone: form.phone || null,
        admissionNumber: form.admissionNumber || null,
        rollNumber: form.rollNumber || null,
        fatherName: form.fatherName || null,
        motherName: form.motherName || null,
        isCurrentlyStudying: form.isCurrentlyStudying,
        ...(form.classId && form.academicYearId
          ? { classId: form.classId, academicYearId: form.academicYearId }
          : {}),
      });
      await qc.invalidateQueries({ queryKey: ["student", id] });
      await qc.invalidateQueries({ queryKey: ["students"] });
      Alert.alert("Saved", "Student updated.");
      router.back();
    } catch (err) {
      setError(handleApiError(err, "Failed to update student"));
    } finally {
      setSaving(false);
    }
  }

  const loadError = studentQuery.error
    ? handleApiError(studentQuery.error, "Failed to load student")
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
        <ScreenState loading={studentQuery.isLoading || !ready} error={loadError} />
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
              onChangeText={(rollNumber) =>
                setForm((p) => ({ ...p, rollNumber }))
              }
            />
            <TextField
              label="Father's name"
              value={form.fatherName}
              onChangeText={(fatherName) =>
                setForm((p) => ({ ...p, fatherName }))
              }
            />
            <TextField
              label="Mother's name"
              value={form.motherName}
              onChangeText={(motherName) =>
                setForm((p) => ({ ...p, motherName }))
              }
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
