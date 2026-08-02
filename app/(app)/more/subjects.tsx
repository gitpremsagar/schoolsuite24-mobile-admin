import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ScreenState } from "@/components/ui/screen-state";
import { TextField } from "@/components/ui/text-field";
import { handleApiError } from "@/lib/api/errors";
import { schoolApi } from "@/lib/api/school";
import { colors, spacing } from "@/lib/theme";
import { str } from "@/lib/types";

export default function SubjectsScreen() {
  const qc = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");

  const query = useQuery({
    queryKey: ["subjects"],
    queryFn: () => schoolApi.subjects.list(),
  });

  const loadError = query.error
    ? handleApiError(query.error, "Failed to load subjects")
    : "";

  async function onCreate() {
    const trimmed = name.trim();
    if (!trimmed) {
      setError("Subject name is required.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      await schoolApi.subjects.create({ name: trimmed });
      setName("");
      setShowForm(false);
      await qc.invalidateQueries({ queryKey: ["subjects"] });
    } catch (err) {
      setError(handleApiError(err, "Failed to create subject"));
    } finally {
      setSaving(false);
    }
  }

  async function onSaveEdit() {
    if (!editingId) return;
    const trimmed = editName.trim();
    if (!trimmed) {
      setError("Subject name is required.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      await schoolApi.subjects.update(editingId, { name: trimmed });
      setEditingId(null);
      await qc.invalidateQueries({ queryKey: ["subjects"] });
    } catch (err) {
      setError(handleApiError(err, "Failed to update subject"));
    } finally {
      setSaving(false);
    }
  }

  function onDelete(id: string, subjectName: string) {
    Alert.alert("Delete subject", `Remove “${subjectName}”?`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: () => {
          void (async () => {
            try {
              await schoolApi.subjects.remove(id);
              await qc.invalidateQueries({ queryKey: ["subjects"] });
            } catch (err) {
              Alert.alert(
                "Error",
                handleApiError(err, "Failed to delete subject"),
              );
            }
          })();
        },
      },
    ]);
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Button
        title={showForm ? "Cancel" : "Add subject"}
        variant={showForm ? "secondary" : "primary"}
        onPress={() => {
          setShowForm((v) => !v);
          setError("");
        }}
      />

      {showForm ? (
        <Card title="New subject">
          <TextField
            label="Name"
            placeholder="Mathematics"
            value={name}
            onChangeText={setName}
          />
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <Button title="Create" loading={saving} onPress={onCreate} />
        </Card>
      ) : null}

      <ScreenState
        loading={query.isLoading}
        error={loadError}
        empty={!query.isLoading && (query.data?.subjects.length ?? 0) === 0}
        emptyLabel="No subjects yet."
      />

      {(query.data?.subjects ?? []).map((s) => (
        <Card key={str(s.id)}>
          <Text style={styles.title}>{str(s.name)}</Text>
          <View style={styles.actions}>
            <Button
              title="Rename"
              variant="secondary"
              onPress={() => {
                setEditingId(str(s.id));
                setEditName(str(s.name));
                setError("");
              }}
            />
            <Button
              title="Delete"
              variant="danger"
              onPress={() => onDelete(str(s.id), str(s.name))}
            />
          </View>
        </Card>
      ))}

      <Modal visible={!!editingId} transparent animationType="slide">
        <Pressable style={styles.modalBackdrop} onPress={() => setEditingId(null)}>
          <Pressable style={styles.modalCard} onPress={(e) => e.stopPropagation()}>
            <Text style={styles.title}>Rename subject</Text>
            <TextField label="Name" value={editName} onChangeText={setEditName} />
            {error ? <Text style={styles.error}>{error}</Text> : null}
            <Button title="Save" loading={saving} onPress={onSaveEdit} />
            <Button
              title="Cancel"
              variant="ghost"
              onPress={() => setEditingId(null)}
            />
          </Pressable>
        </Pressable>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing.lg, gap: spacing.md, paddingBottom: 40 },
  title: { fontSize: 16, fontWeight: "700", color: colors.text },
  actions: { flexDirection: "row", gap: spacing.sm, flexWrap: "wrap" },
  error: { color: colors.danger, fontSize: 13 },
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
