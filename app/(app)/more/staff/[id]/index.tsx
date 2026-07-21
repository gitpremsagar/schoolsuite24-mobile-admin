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
import { colors, spacing } from "@/lib/theme";
import { obj, str } from "@/lib/types";

export default function StaffDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const qc = useQueryClient();
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  const query = useQuery({
    queryKey: ["staff", id],
    queryFn: () => schoolApi.staff.get(id!),
    enabled: !!id,
  });

  const error = query.error
    ? handleApiError(query.error, "Failed to load staff")
    : "";
  const staff = query.data?.staff;
  const user = obj(staff?.user);

  async function deactivate() {
    setBusy(true);
    try {
      await schoolApi.staff.remove(id!);
      await qc.invalidateQueries({ queryKey: ["staff"] });
      Alert.alert("Done", "Staff deactivated.");
      router.back();
    } catch (err) {
      Alert.alert("Error", handleApiError(err, "Failed to deactivate"));
    } finally {
      setBusy(false);
    }
  }

  async function purge() {
    if (!password.trim()) {
      Alert.alert("Password required", "Enter your admin password.");
      return;
    }
    setBusy(true);
    try {
      await schoolApi.staff.purge(id!, password);
      await qc.invalidateQueries({ queryKey: ["staff"] });
      Alert.alert("Deleted", "Staff permanently deleted.");
      router.replace("/(app)/more/staff");
    } catch (err) {
      Alert.alert("Error", handleApiError(err, "Failed to delete staff"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <ScreenState loading={query.isLoading} error={error} />
      {staff ? (
        <>
          <Card>
            <Text style={styles.name}>{str(user.name)}</Text>
            <Text style={styles.meta}>{str(user.email)}</Text>
            <Text style={styles.meta}>Type: {str(staff.staffType)}</Text>
            <Text style={styles.meta}>Code: {str(staff.employeeCode)}</Text>
            <Text style={styles.meta}>
              Designation: {str(staff.designation) || "—"}
            </Text>
            <Text style={styles.meta}>
              Department: {str(staff.department) || "—"}
            </Text>
            <Text style={styles.meta}>
              Status: {user.isActive === false ? "Inactive" : "Active"}
            </Text>
          </Card>

          <Button
            title="Edit staff"
            onPress={() => router.push(`/(app)/more/staff/${id}/edit`)}
          />
          {user.isActive !== false ? (
            <Button
              title="Deactivate"
              variant="secondary"
              loading={busy}
              onPress={deactivate}
            />
          ) : null}

          <Card title="Danger zone" subtitle="Permanently delete this staff member">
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
              loading={busy}
              onPress={purge}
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
