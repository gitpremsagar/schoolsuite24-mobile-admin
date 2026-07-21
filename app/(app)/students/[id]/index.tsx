import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import {
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ScreenState } from "@/components/ui/screen-state";
import { handleApiError } from "@/lib/api/errors";
import { schoolApi } from "@/lib/api/school";
import { formatClassLabel } from "@/lib/class-levels";
import { colors, spacing } from "@/lib/theme";
import { arr, obj, str } from "@/lib/types";

export default function StudentDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const qc = useQueryClient();
  const [password, setPassword] = useState("");
  const [purging, setPurging] = useState(false);

  const query = useQuery({
    queryKey: ["student", id],
    queryFn: () => schoolApi.students.get(id!),
    enabled: !!id,
  });

  const error = query.error
    ? handleApiError(query.error, "Failed to load student")
    : "";
  const student = query.data?.student;
  const user = obj(student?.user);
  const enrollment = arr(student?.enrollments)[0];
  const klass = enrollment ? obj(obj(enrollment).class) : {};

  async function onPurge() {
    if (!password.trim()) {
      Alert.alert("Password required", "Enter your admin password to delete.");
      return;
    }
    setPurging(true);
    try {
      await schoolApi.students.purge(id!, password);
      await qc.invalidateQueries({ queryKey: ["students"] });
      await qc.invalidateQueries({ queryKey: ["dashboard"] });
      Alert.alert("Deleted", "Student permanently deleted.");
      router.replace("/(app)/students");
    } catch (err) {
      Alert.alert("Error", handleApiError(err, "Failed to delete student"));
    } finally {
      setPurging(false);
    }
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <ScreenState loading={query.isLoading} error={error} />
      {student ? (
        <>
          <Card>
            <Text style={styles.name}>{str(user.name)}</Text>
            <Text style={styles.meta}>{str(user.email)}</Text>
            <Text style={styles.meta}>
              Class:{" "}
              {formatClassLabel(
                str(klass.classLevel || klass.name),
                str(klass.section),
              )}
            </Text>
            <Text style={styles.meta}>
              Admission: {str(student.admissionNumber) || "—"}
            </Text>
            <Text style={styles.meta}>
              Roll: {str(student.rollNumber) || "—"}
            </Text>
            <Text style={styles.meta}>Phone: {str(user.phone) || "—"}</Text>
            <Text style={styles.meta}>
              Father: {str(student.fatherName) || "—"}
            </Text>
            <Text style={styles.meta}>
              Mother: {str(student.motherName) || "—"}
            </Text>
          </Card>

          <Button
            title="Edit student"
            onPress={() => router.push(`/(app)/students/${id}/edit`)}
          />

          <Card title="Danger zone" subtitle="Permanently delete this student">
            <TextInput
              style={styles.input}
              placeholder="Admin password"
              placeholderTextColor={colors.muted}
              secureTextEntry
              value={password}
              onChangeText={setPassword}
            />
            <Button
              title="Delete permanently"
              variant="danger"
              loading={purging}
              onPress={onPurge}
            />
          </Card>
        </>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing.lg, gap: spacing.md },
  name: { fontSize: 20, fontWeight: "700", color: colors.text },
  meta: { fontSize: 14, color: colors.muted, marginTop: 4 },
  input: {
    minHeight: 44,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: spacing.md,
    color: colors.text,
    backgroundColor: colors.card,
  },
});
