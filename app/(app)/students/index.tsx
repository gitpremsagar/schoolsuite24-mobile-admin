import { useQuery, useQueryClient } from "@tanstack/react-query";
import * as DocumentPicker from "expo-document-picker";
import { File } from "expo-file-system";
import * as FileSystem from "expo-file-system/legacy";
import { Link, router } from "expo-router";
import * as Sharing from "expo-sharing";
import { useMemo, useState } from "react";
import {
  Alert,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import * as XLSX from "xlsx";
import { Button } from "@/components/ui/button";
import { ChipSelect } from "@/components/ui/chip-select";
import { ScreenState } from "@/components/ui/screen-state";
import { TextField } from "@/components/ui/text-field";
import { handleApiError } from "@/lib/api/errors";
import { schoolApi } from "@/lib/api/school";
import { formatClassLabel } from "@/lib/class-levels";
import {
  buildStudentImportTemplateWorkbook,
  parseStudentImportBuffer,
} from "@/lib/student-import";
import { colors, spacing } from "@/lib/theme";
import { arr, obj, str, type Row } from "@/lib/types";

const ALL = "__all__";

function studentName(s: Row): string {
  return str(obj(s.user).name);
}

function studentClassLabel(s: Row): string {
  const enrollments = arr(s.enrollments);
  const current = enrollments[0];
  const klass = current ? obj(current.class) : {};
  const level = str(klass.classLevel || klass.name);
  const section = str(klass.section);
  return level || klass.name
    ? formatClassLabel(level || str(klass.name), section || null)
    : "—";
}

function studentClassId(s: Row): string {
  const enrollments = arr(s.enrollments);
  const current = enrollments[0];
  const klass = current ? obj(current.class) : {};
  return str(current?.classId || klass.id);
}

export default function StudentsListScreen() {
  const qc = useQueryClient();
  const [query, setQuery] = useState("");
  const [yearId, setYearId] = useState(ALL);
  const [classId, setClassId] = useState(ALL);
  const [importing, setImporting] = useState(false);
  const [sharingTemplate, setSharingTemplate] = useState(false);
  const [importMessage, setImportMessage] = useState("");

  const yearsQuery = useQuery({
    queryKey: ["academic-years"],
    queryFn: () => schoolApi.academicYears.list(),
  });

  const currentYearId = useMemo(() => {
    const years = yearsQuery.data?.academicYears ?? [];
    const current = years.find((y) => y.isCurrent);
    return str(current?.id) || str(years[0]?.id) || "";
  }, [yearsQuery.data]);

  const effectiveYear = yearId === ALL ? currentYearId : yearId;

  const classesQuery = useQuery({
    queryKey: ["classes", effectiveYear],
    queryFn: () => schoolApi.classes.list(effectiveYear || undefined),
    enabled: !!effectiveYear || yearId === ALL,
  });

  const studentsQuery = useQuery({
    queryKey: ["students", effectiveYear],
    queryFn: () =>
      schoolApi.students.list(
        effectiveYear ? { academicYearId: effectiveYear } : { all: true },
      ),
  });

  const error =
    handleApiError(yearsQuery.error, "Failed to load years") ||
    handleApiError(classesQuery.error, "Failed to load classes") ||
    handleApiError(studentsQuery.error, "Failed to load students");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (studentsQuery.data?.students ?? []).filter((s) => {
      if (classId !== ALL && studentClassId(s) !== classId) return false;
      if (!q) return true;
      const name = studentName(s).toLowerCase();
      const admission = str(s.admissionNumber).toLowerCase();
      const email = str(obj(s.user).email).toLowerCase();
      return name.includes(q) || admission.includes(q) || email.includes(q);
    });
  }, [studentsQuery.data, query, classId]);

  const yearOptions = [
    { label: "Current year", value: ALL },
    ...(yearsQuery.data?.academicYears ?? []).map((y) => ({
      label: str(y.name),
      value: str(y.id),
    })),
  ];

  const classOptions = [
    { label: "All classes", value: ALL },
    ...(classesQuery.data?.classes ?? []).map((c) => ({
      label: formatClassLabel(str(c.classLevel || c.name), str(c.section)),
      value: str(c.id),
    })),
  ];

  const loading =
    yearsQuery.isLoading || classesQuery.isLoading || studentsQuery.isLoading;

  async function shareTemplate() {
    setSharingTemplate(true);
    setImportMessage("");
    try {
      const wb = buildStudentImportTemplateWorkbook();
      const base64 = XLSX.write(wb, { type: "base64", bookType: "xlsx" });
      const path = `${FileSystem.cacheDirectory}student-import-template.xlsx`;
      await FileSystem.writeAsStringAsync(path, base64, {
        encoding: FileSystem.EncodingType.Base64,
      });
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(path, {
          mimeType:
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          UTI: "com.microsoft.excel.xlsx",
          dialogTitle: "Student import template",
        });
      } else {
        Alert.alert("Saved", "Template written to app cache.");
      }
    } catch (err) {
      Alert.alert("Error", handleApiError(err, "Failed to share template"));
    } finally {
      setSharingTemplate(false);
    }
  }

  async function importExcel() {
    setImporting(true);
    setImportMessage("");
    try {
      const picked = await DocumentPicker.getDocumentAsync({
        type: [
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          "application/vnd.ms-excel",
          "text/csv",
          "*/*",
        ],
        copyToCacheDirectory: true,
        multiple: false,
      });
      if (picked.canceled || !picked.assets?.[0]) return;

      const asset = picked.assets[0];
      const file = new File(asset.uri);
      const buffer = await file.arrayBuffer();
      const rows = parseStudentImportBuffer(buffer);
      const total = rows.length;
      const batchSize = 10;
      let created = 0;
      const allFailed: Array<{ row: number; email?: string; error: string }> =
        [];

      for (let start = 0; start < total; start += batchSize) {
        const batch = rows.slice(start, start + batchSize);
        const rowOffset = start + 2;
        const result = await schoolApi.students.bulkCreate(
          batch as Array<Record<string, unknown>>,
          { rowOffset },
        );
        created += result.created;
        allFailed.push(...result.failed);
      }

      const failHint =
        allFailed.length > 0
          ? ` ${allFailed.length} failed (e.g. row ${allFailed[0].row}: ${allFailed[0].error}).`
          : "";
      setImportMessage(`Imported ${created} of ${total} students.${failHint}`);
      await qc.invalidateQueries({ queryKey: ["students"] });
    } catch (err) {
      Alert.alert(
        "Import failed",
        handleApiError(err, "Failed to import students"),
      );
    } finally {
      setImporting(false);
    }
  }

  return (
    <View style={styles.screen}>
      <View style={styles.filters}>
        <TextField
          placeholder="Search name, admission, email"
          value={query}
          onChangeText={setQuery}
        />
        <ChipSelect
          options={yearOptions}
          value={yearId}
          onChange={(v) => {
            setYearId(v);
            setClassId(ALL);
          }}
        />
        <ChipSelect
          options={classOptions}
          value={classId}
          onChange={setClassId}
        />
        <Button
          title="Add student"
          onPress={() => router.push("/(app)/students/create")}
        />
        <View style={styles.importRow}>
          <Button
            title="Template"
            variant="secondary"
            loading={sharingTemplate}
            onPress={shareTemplate}
          />
          <Button
            title="Import Excel"
            variant="secondary"
            loading={importing}
            onPress={importExcel}
          />
        </View>
        {importMessage ? (
          <Text style={styles.importMessage}>{importMessage}</Text>
        ) : null}
      </View>

      <ScreenState
        loading={loading}
        error={error}
        empty={!loading && !error && filtered.length === 0}
        emptyLabel="No students found."
      />

      {!loading && !error ? (
        <FlatList
          data={filtered}
          keyExtractor={(item) => str(item.id)}
          contentContainerStyle={styles.list}
          refreshing={studentsQuery.isRefetching}
          onRefresh={() => void studentsQuery.refetch()}
          renderItem={({ item }) => (
            <Link href={`/(app)/students/${str(item.id)}`} asChild>
              <Pressable style={styles.row}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.name}>{studentName(item)}</Text>
                  <Text style={styles.meta}>
                    {studentClassLabel(item)}
                    {str(item.admissionNumber)
                      ? ` · ${str(item.admissionNumber)}`
                      : ""}
                  </Text>
                </View>
                <Text style={styles.chevron}>›</Text>
              </Pressable>
            </Link>
          )}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  filters: { padding: spacing.lg, gap: spacing.md },
  importRow: { flexDirection: "row", gap: spacing.sm },
  importMessage: { color: colors.success, fontSize: 13 },
  list: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xl,
    gap: spacing.sm,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.card,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
  },
  name: { fontSize: 16, fontWeight: "600", color: colors.text },
  meta: { fontSize: 13, color: colors.muted, marginTop: 2 },
  chevron: { fontSize: 22, color: colors.muted },
});
