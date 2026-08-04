import { useQuery, useQueryClient } from "@tanstack/react-query";
import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import { useMemo, useState } from "react";
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Button } from "@/components/ui/button";
import { ChipSelect } from "@/components/ui/chip-select";
import { DateField } from "@/components/ui/date-field";
import { ScreenState } from "@/components/ui/screen-state";
import { TextField } from "@/components/ui/text-field";
import { handleApiError } from "@/lib/api/errors";
import { schoolApi } from "@/lib/api/school";
import { formatClassLabel } from "@/lib/class-levels";
import {
  buildFeeNoticeHtml,
  buildStudentDueNotice,
  studentsWithDues,
  type FeeNoticeStudent,
} from "@/lib/fee-notice";
import { colors, spacing } from "@/lib/theme";
import { num, obj, str, type Row } from "@/lib/types";

type FeeStatus = "PAID" | "PARTIAL" | "UNPAID" | "WAIVED";
type MonthCol = { year: number; month: number; key: string; label: string };

const ALL = "__all__";

function todayInput() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function toDateInput(iso: string | null | undefined) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function statusLetter(status: FeeStatus): string {
  switch (status) {
    case "PAID":
      return "P";
    case "PARTIAL":
      return "H";
    case "WAIVED":
      return "W";
    default:
      return "U";
  }
}

function statusColor(status: FeeStatus) {
  switch (status) {
    case "PAID":
      return { bg: "#DCFCE7", border: colors.success };
    case "PARTIAL":
      return { bg: "#FEF3C7", border: colors.warning };
    case "WAIVED":
      return { bg: "#E0E7FF", border: "#4338CA" };
    default:
      return { bg: "#FEE2E2", border: colors.danger };
  }
}

/** Resolve class monthly fee from cell + student fallback. */
function resolveFeeAmount(cell: Row, student: Row): number | null {
  if (cell.feeAmount != null && !Number.isNaN(num(cell.feeAmount))) {
    return num(cell.feeAmount);
  }
  const paid = num(cell.amountPaid);
  const due = cell.amountDue != null ? num(cell.amountDue) : null;
  const status = (str(cell.status) || "UNPAID") as FeeStatus;
  if (due != null) {
    if (status === "PAID" || status === "WAIVED") {
      return paid > 0 ? paid : due;
    }
    return paid + due;
  }
  if (student.monthlyFee != null && !Number.isNaN(num(student.monthlyFee))) {
    return num(student.monthlyFee);
  }
  return null;
}

function defaultPaidAmount(
  status: FeeStatus,
  feeAmount: number | null,
  amountPaid: number,
): string {
  if (status === "PAID") {
    return feeAmount != null ? String(feeAmount) : amountPaid ? String(amountPaid) : "";
  }
  if (status === "PARTIAL") {
    return amountPaid ? String(amountPaid) : "";
  }
  if (status === "UNPAID") {
    // Opening unpaid → typically mark as paid with full class fee.
    return feeAmount != null ? String(feeAmount) : "";
  }
  return amountPaid ? String(amountPaid) : feeAmount != null ? String(feeAmount) : "";
}

export default function FeesScreen() {
  const qc = useQueryClient();
  const [yearId, setYearId] = useState(ALL);
  const [classId, setClassId] = useState(ALL);
  const [query, setQuery] = useState("");
  const [selectedStudent, setSelectedStudent] = useState<Row | null>(null);
  const [editor, setEditor] = useState<{
    month: MonthCol;
    cell: Row;
    feeAmount: number | null;
  } | null>(null);
  const [editStatus, setEditStatus] = useState<FeeStatus>("PAID");
  const [editPaid, setEditPaid] = useState("");
  const [editPaidAt, setEditPaidAt] = useState(todayInput());
  const [editNotes, setEditNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [noticeOpen, setNoticeOpen] = useState(false);
  const [noticeUpToKey, setNoticeUpToKey] = useState("");
  const [noticeDueDate, setNoticeDueDate] = useState("");
  const [noticeMode, setNoticeMode] = useState<"single" | "bulk">("bulk");
  const [generatingNotice, setGeneratingNotice] = useState(false);
  const [noticeError, setNoticeError] = useState("");

  const yearsQuery = useQuery({
    queryKey: ["academic-years"],
    queryFn: () => schoolApi.academicYears.list(),
  });
  const schoolQuery = useQuery({
    queryKey: ["school-me"],
    queryFn: () => schoolApi.me(),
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
    enabled: !!effectiveYear,
  });

  const feesQuery = useQuery({
    queryKey: ["fees", effectiveYear],
    queryFn: () => schoolApi.fees.register(effectiveYear || undefined),
    enabled: !!effectiveYear,
  });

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

  const months = (feesQuery.data?.months ?? []) as MonthCol[];

  const students = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (feesQuery.data?.students ?? []).filter((s) => {
      if (classId !== ALL && str(s.classId) !== classId) return false;
      if (!q) return true;
      return str(s.name).toLowerCase().includes(q);
    });
  }, [feesQuery.data, query, classId]);

  function openEditor(month: MonthCol, student: Row) {
    const monthsMap = obj(student.months);
    const cell = obj(monthsMap[month.key]);
    if (cell.isApplicable === false) return;
    const currentStatus = (str(cell.status) || "UNPAID") as FeeStatus;
    const feeAmount = resolveFeeAmount(cell, student);
    const amountPaid = num(cell.amountPaid);
    // Unpaid cells open ready to mark paid with class fee filled in.
    const nextStatus: FeeStatus =
      currentStatus === "UNPAID" ? "PAID" : currentStatus;
    setEditor({ month, cell, feeAmount });
    setEditStatus(nextStatus);
    setEditPaid(defaultPaidAmount(nextStatus, feeAmount, amountPaid));
    setEditPaidAt(toDateInput(str(cell.paidAt)) || todayInput());
    setEditNotes(str(cell.notes));
    setError("");
    setMessage("");
  }

  function onStatusChange(next: FeeStatus) {
    setEditStatus(next);
    const feeAmount = editor?.feeAmount ?? null;
    if (next === "PAID" && feeAmount != null) {
      const current = Number(editPaid || 0);
      if (!editPaid.trim() || current === 0) {
        setEditPaid(String(feeAmount));
      }
    }
    if (next === "UNPAID") {
      setEditPaid("0");
    }
  }

  async function savePayment() {
    if (!editor || !selectedStudent) return;
    setSaving(true);
    setError("");
    try {
      const feeAmount =
        editor.feeAmount != null
          ? editor.feeAmount
          : editor.cell.feeAmount != null
            ? num(editor.cell.feeAmount)
            : num(editor.cell.amountDue);
      const amountPaid = Number(editPaid || 0);
      if (
        (editStatus === "PAID" || editStatus === "PARTIAL") &&
        !editPaidAt.trim()
      ) {
        setError("Payment date is required for Paid or Partial.");
        setSaving(false);
        return;
      }
      await schoolApi.fees.upsertPayment({
        studentProfileId: str(
          selectedStudent.studentProfileId || selectedStudent.id,
        ),
        academicYearId: effectiveYear,
        year: editor.month.year,
        month: editor.month.month,
        status: editStatus,
        feeAmount,
        amountDue:
          editStatus === "PAID" || editStatus === "WAIVED"
            ? 0
            : Math.max(feeAmount - amountPaid, 0),
        amountPaid: editStatus === "UNPAID" ? 0 : amountPaid,
        paidAt:
          editStatus === "PAID" ||
          editStatus === "PARTIAL" ||
          (editStatus === "WAIVED" && editPaidAt.trim())
            ? editPaidAt.trim()
            : null,
        notes: editNotes.trim() || null,
      });
      setMessage("Fee payment updated.");
      setEditor(null);
      await qc.invalidateQueries({ queryKey: ["fees"] });
      // refresh selected student from cache after invalidate
      const refreshed = await schoolApi.fees.register(effectiveYear || undefined);
      const next = refreshed.students.find(
        (s) =>
          str(s.studentProfileId || s.id) ===
          str(selectedStudent.studentProfileId || selectedStudent.id),
      );
      if (next) setSelectedStudent(next);
    } catch (err) {
      setError(handleApiError(err, "Failed to save fee payment"));
    } finally {
      setSaving(false);
    }
  }

  const loadError = feesQuery.error
    ? handleApiError(feesQuery.error, "Failed to load fees")
    : "";

  function openNotice(mode: "single" | "bulk") {
    setNoticeMode(mode);
    setNoticeError("");
    const lastMonth = months[months.length - 1];
    setNoticeUpToKey(lastMonth?.key ?? "");
    const today = new Date();
    const due = new Date(today);
    due.setDate(due.getDate() + 7);
    const y = due.getFullYear();
    const m = String(due.getMonth() + 1).padStart(2, "0");
    const d = String(due.getDate()).padStart(2, "0");
    setNoticeDueDate(`${y}-${m}-${d}`);
    setNoticeOpen(true);
  }

  async function generateNotice() {
    setNoticeError("");
    if (!noticeUpToKey) {
      setNoticeError("Select the month up to which dues should be included.");
      return;
    }
    if (!noticeDueDate) {
      setNoticeError("Enter a due date (YYYY-MM-DD).");
      return;
    }

    const noticeStudents = students as FeeNoticeStudent[];
    const notices =
      noticeMode === "single" && selectedStudent
        ? (() => {
            const notice = buildStudentDueNotice(
              selectedStudent as FeeNoticeStudent,
              months,
              noticeUpToKey,
            );
            return notice ? [notice] : [];
          })()
        : studentsWithDues(noticeStudents, months, noticeUpToKey);

    if (notices.length === 0) {
      setNoticeError(
        noticeMode === "single"
          ? "This student has no unpaid or partial fees in the selected period."
          : "No students in the current list have dues in the selected period.",
      );
      return;
    }

    setGeneratingNotice(true);
    try {
      const school = obj(schoolQuery.data?.school);
      const address = [
        str(school.addressLine1),
        str(school.addressLine2),
        str(school.city),
        str(school.state),
        str(school.postalCode),
      ]
        .filter(Boolean)
        .join(", ");
      const html = buildFeeNoticeHtml({
        notices,
        school: {
          name: str(school.name) || "School",
          address: address || undefined,
          phone: str(school.phone) || undefined,
        },
        dueDate: noticeDueDate,
      });
      const file = await Print.printToFileAsync({ html });
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(file.uri, {
          mimeType: "application/pdf",
          UTI: "com.adobe.pdf",
          dialogTitle: "Fee due notice",
        });
      } else {
        await Print.printAsync({ uri: file.uri });
      }
      setNoticeOpen(false);
      setMessage(`Generated ${notices.length} fee due notice(s).`);
    } catch (err) {
      setNoticeError(handleApiError(err, "Failed to generate fee due notice"));
    } finally {
      setGeneratingNotice(false);
    }
  }

  return (
    <View style={styles.screen}>
      <View style={styles.filters}>
        <ChipSelect
          options={yearOptions}
          value={yearId}
          onChange={(v) => {
            setYearId(v);
            setClassId(ALL);
            setSelectedStudent(null);
          }}
        />
        <ChipSelect
          options={classOptions}
          value={classId}
          onChange={(v) => {
            setClassId(v);
            setSelectedStudent(null);
          }}
        />
        <TextField
          placeholder="Search student"
          value={query}
          onChangeText={setQuery}
        />
        {!selectedStudent ? (
          <Button
            title="Fee due notices"
            variant="secondary"
            onPress={() => openNotice("bulk")}
          />
        ) : null}
        {message ? <Text style={styles.message}>{message}</Text> : null}
        {error ? <Text style={styles.error}>{error}</Text> : null}
      </View>

      <ScreenState
        loading={feesQuery.isLoading || yearsQuery.isLoading}
        error={loadError}
      />

      {!feesQuery.isLoading && !loadError && !selectedStudent ? (
        <ScrollView contentContainerStyle={styles.list}>
          {students.map((s) => (
            <Pressable
              key={str(s.studentProfileId || s.id)}
              style={styles.row}
              onPress={() => setSelectedStudent(s)}
            >
              <View style={{ flex: 1 }}>
                <Text style={styles.name}>{str(s.name)}</Text>
                <Text style={styles.meta}>
                  {formatClassLabel(
                    str(s.classLevel || s.className),
                    str(s.section) || null,
                  )}
                </Text>
              </View>
              <Text style={styles.chevron}>›</Text>
            </Pressable>
          ))}
        </ScrollView>
      ) : null}

      {!feesQuery.isLoading && !loadError && selectedStudent ? (
        <ScrollView contentContainerStyle={styles.list}>
          <Button
            title="← Back to list"
            variant="ghost"
            onPress={() => setSelectedStudent(null)}
          />
          <Text style={styles.name}>{str(selectedStudent.name)}</Text>
          <Button
            title="Due notice PDF"
            variant="secondary"
            onPress={() => openNotice("single")}
          />
          <View style={styles.monthList}>
            {months.map((m) => {
              const cell = obj(obj(selectedStudent.months)[m.key]);
              const applicable = cell.isApplicable !== false;
              if (!applicable) {
                return (
                  <View
                    key={m.key}
                    style={[
                      styles.monthRow,
                      {
                        backgroundColor: colors.bg,
                        borderColor: colors.border,
                        opacity: 0.7,
                      },
                    ]}
                  >
                    <Text style={styles.monthLabel}>{m.label}</Text>
                    <Text style={styles.monthStatus}>N/A · Before admission</Text>
                  </View>
                );
              }
              const status = (str(cell.status) || "UNPAID") as FeeStatus;
              const colorsFor = statusColor(status);
              return (
                <Pressable
                  key={m.key}
                  style={[
                    styles.monthRow,
                    { backgroundColor: colorsFor.bg, borderColor: colorsFor.border },
                  ]}
                  onPress={() => openEditor(m, selectedStudent)}
                >
                  <Text style={styles.monthLabel}>{m.label}</Text>
                  <Text style={styles.monthStatus}>
                    {statusLetter(status)} · ₹
                    {num(cell.amountPaid).toLocaleString("en-IN")}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </ScrollView>
      ) : null}

      <Modal visible={!!editor} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.name}>{str(selectedStudent?.name)}</Text>
            <Text style={styles.meta}>{editor?.month.label}</Text>
            {editor?.feeAmount != null ? (
              <Text style={styles.meta}>
                Class fee ₹{editor.feeAmount.toLocaleString("en-IN")}
              </Text>
            ) : null}
            <ChipSelect
              label="Status"
              options={[
                { label: "Paid", value: "PAID" },
                { label: "Partial", value: "PARTIAL" },
                { label: "Unpaid", value: "UNPAID" },
                { label: "Waived", value: "WAIVED" },
              ]}
              value={editStatus}
              onChange={(v) => onStatusChange(v as FeeStatus)}
            />
            <TextField
              label="Amount paid (₹)"
              keyboardType="decimal-pad"
              value={editPaid}
              onChangeText={setEditPaid}
              placeholder={
                editor?.feeAmount != null ? String(editor.feeAmount) : undefined
              }
            />
            {editStatus === "PAID" ||
            editStatus === "PARTIAL" ||
            editStatus === "WAIVED" ? (
              <DateField
                label="Payment date"
                value={editPaidAt}
                onChange={setEditPaidAt}
              />
            ) : null}
            <TextField
              label="Notes"
              value={editNotes}
              onChangeText={setEditNotes}
            />
            {error ? <Text style={styles.error}>{error}</Text> : null}
            <Button title="Save" loading={saving} onPress={savePayment} />
            <Button
              title="Cancel"
              variant="ghost"
              onPress={() => setEditor(null)}
            />
          </View>
        </View>
      </Modal>

      <Modal visible={noticeOpen} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.name}>
              {noticeMode === "single"
                ? "Student fee due notice"
                : "Bulk fee due notices"}
            </Text>
            <ChipSelect
              label="Include dues up to"
              options={months.map((m) => ({ label: m.label, value: m.key }))}
              value={noticeUpToKey}
              onChange={setNoticeUpToKey}
            />
            <DateField
              label="Due date"
              value={noticeDueDate}
              onChange={setNoticeDueDate}
            />
            {noticeError ? (
              <Text style={styles.error}>{noticeError}</Text>
            ) : null}
            <Button
              title="Generate PDF"
              loading={generatingNotice}
              onPress={generateNotice}
            />
            <Button
              title="Cancel"
              variant="ghost"
              onPress={() => setNoticeOpen(false)}
            />
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  filters: { padding: spacing.lg, gap: spacing.md },
  list: { padding: spacing.lg, gap: spacing.sm, paddingBottom: 40 },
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
  monthList: { gap: spacing.sm },
  monthRow: {
    borderRadius: 10,
    borderWidth: 1,
    padding: spacing.md,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  monthLabel: { fontWeight: "600", color: colors.text },
  monthStatus: { color: colors.text, fontSize: 13 },
  message: { color: colors.success, fontSize: 13 },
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
