import { useQuery } from "@tanstack/react-query";
import { Link, router } from "expo-router";
import { useMemo, useState } from "react";
import {
  FlatList,
  Pressable,
  StyleSheet,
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
  const [query, setQuery] = useState("");
  const [yearId, setYearId] = useState(ALL);
  const [classId, setClassId] = useState(ALL);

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
  list: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xl, gap: spacing.sm },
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
