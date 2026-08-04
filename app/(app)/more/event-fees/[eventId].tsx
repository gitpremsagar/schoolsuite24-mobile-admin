import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams } from "expo-router";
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
import { colors, spacing } from "@/lib/theme";
import { num, obj, str, type Row } from "@/lib/types";

type FeeStatus = "PAID" | "PARTIAL" | "UNPAID" | "WAIVED";

const ALL = "__all__";

function todayInput() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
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

function parsePayment(raw: Row, feeAmount: number) {
  const status = (str(raw.status) || "UNPAID") as FeeStatus;
  return {
    status,
    amountDue: raw.amountDue != null ? num(raw.amountDue) : feeAmount,
    amountPaid: num(raw.amountPaid),
    feeAmount: raw.feeAmount != null ? num(raw.feeAmount) : feeAmount,
    notes: raw.notes ? str(raw.notes) : null,
  };
}

export default function EventFeeRegisterScreen() {
  const { eventId } = useLocalSearchParams<{ eventId: string }>();
  const qc = useQueryClient();
  const [classId, setClassId] = useState(ALL);
  const [query, setQuery] = useState("");
  const [editor, setEditor] = useState<Row | null>(null);
  const [editStatus, setEditStatus] = useState<FeeStatus>("PAID");
  const [editPaid, setEditPaid] = useState("");
  const [editPaidAt, setEditPaidAt] = useState(todayInput());
  const [editNotes, setEditNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const registerQuery = useQuery({
    queryKey: ["event-fee-register", eventId],
    queryFn: () => schoolApi.eventFees.register(eventId),
    enabled: !!eventId,
  });

  const feeAmount = num(obj(registerQuery.data?.event).amount);
  const eventName = str(obj(registerQuery.data?.event).name);

  const students = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (registerQuery.data?.students ?? [])
      .map((row) => {
        const payment = parsePayment(obj(row.payment), feeAmount);
        return {
          studentProfileId: str(row.studentProfileId || row.id),
          name: str(row.name),
          classId: str(row.classId),
          classLabel: str(row.classLabel),
          admissionNumber: str(row.admissionNumber),
          payment,
        };
      })
      .filter((s) => {
        if (classId !== ALL && s.classId !== classId) return false;
        if (!q) return true;
        return (
          s.name.toLowerCase().includes(q) ||
          s.admissionNumber.toLowerCase().includes(q)
        );
      });
  }, [registerQuery.data, query, classId, feeAmount]);

  const classOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of registerQuery.data?.students ?? []) {
      const id = str(s.classId);
      if (id && !map.has(id)) map.set(id, str(s.classLabel) || id);
    }
    return [
      { label: "All classes", value: ALL },
      ...[...map.entries()].map(([value, label]) => ({ value, label })),
    ];
  }, [registerQuery.data]);

  function openEditor(student: (typeof students)[0]) {
    const currentStatus = student.payment.status;
    const classFee =
      student.payment.feeAmount > 0 ? student.payment.feeAmount : feeAmount;
    const amountPaid = student.payment.amountPaid;
    const nextStatus: FeeStatus =
      currentStatus === "UNPAID" ? "PAID" : currentStatus;
    setEditor(student as unknown as Row);
    setEditStatus(nextStatus);
    if (nextStatus === "PAID") {
      setEditPaid(classFee ? String(classFee) : amountPaid ? String(amountPaid) : "");
    } else if (nextStatus === "PARTIAL") {
      setEditPaid(amountPaid ? String(amountPaid) : "");
    } else {
      setEditPaid(amountPaid ? String(amountPaid) : classFee ? String(classFee) : "");
    }
    setEditPaidAt(todayInput());
    setEditNotes(student.payment.notes ?? "");
    setError("");
    setMessage("");
  }

  async function savePayment() {
    if (!editor) return;
    setSaving(true);
    setError("");
    try {
      if (
        (editStatus === "PAID" || editStatus === "PARTIAL") &&
        !editPaidAt.trim()
      ) {
        setError("Payment date is required for Paid or Partial.");
        setSaving(false);
        return;
      }
      const amountPaid = Number(editPaid || 0);
      await schoolApi.eventFees.upsertPayment(eventId, {
        studentProfileId: str(editor.studentProfileId),
        status: editStatus,
        amountPaid: editStatus === "UNPAID" ? 0 : amountPaid,
        paidAt:
          editStatus === "PAID" ||
          editStatus === "PARTIAL" ||
          (editStatus === "WAIVED" && editPaidAt.trim())
            ? editPaidAt.trim()
            : null,
        notes: editNotes.trim() || null,
      });
      setMessage("Payment updated.");
      setEditor(null);
      await qc.invalidateQueries({ queryKey: ["event-fee-register", eventId] });
      await qc.invalidateQueries({ queryKey: ["event-fees"] });
    } catch (err) {
      setError(handleApiError(err, "Failed to save payment"));
    } finally {
      setSaving(false);
    }
  }

  const loadError = registerQuery.error
    ? handleApiError(registerQuery.error, "Failed to load register")
    : "";

  return (
    <View style={styles.screen}>
      <View style={styles.filters}>
        <Text style={styles.heading}>{eventName || "Event register"}</Text>
        {feeAmount ? (
          <Text style={styles.meta}>
            Amount ₹{feeAmount.toLocaleString("en-IN")}
          </Text>
        ) : null}
        <ChipSelect
          options={classOptions}
          value={classId}
          onChange={setClassId}
        />
        <TextField
          placeholder="Search student"
          value={query}
          onChangeText={setQuery}
        />
        {message ? <Text style={styles.message}>{message}</Text> : null}
      </View>

      <ScreenState
        loading={registerQuery.isLoading}
        error={loadError}
        empty={!registerQuery.isLoading && students.length === 0}
        emptyLabel="No applicable students."
      />

      <ScrollView contentContainerStyle={styles.list}>
        {students.map((s) => {
          const c = statusColor(s.payment.status);
          return (
            <Pressable
              key={s.studentProfileId}
              style={styles.row}
              onPress={() => openEditor(s)}
            >
              <View style={{ flex: 1 }}>
                <Text style={styles.name}>{s.name}</Text>
                <Text style={styles.meta}>
                  {s.classLabel}
                  {s.admissionNumber ? ` · ${s.admissionNumber}` : ""}
                </Text>
              </View>
              <View
                style={[
                  styles.badge,
                  { backgroundColor: c.bg, borderColor: c.border },
                ]}
              >
                <Text style={[styles.badgeText, { color: c.border }]}>
                  {s.payment.status}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </ScrollView>

      <Modal visible={!!editor} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.name}>{str(editor?.name)}</Text>
            {feeAmount ? (
              <Text style={styles.meta}>
                Event fee ₹{feeAmount.toLocaleString("en-IN")}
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
              onChange={(v) => {
                const next = v as FeeStatus;
                setEditStatus(next);
                if (next === "PAID" && feeAmount) {
                  const current = Number(editPaid || 0);
                  if (!editPaid.trim() || current === 0) {
                    setEditPaid(String(feeAmount));
                  }
                }
                if (next === "UNPAID") setEditPaid("0");
              }}
            />
            {editStatus === "PAID" || editStatus === "PARTIAL" ? (
              <TextField
                label="Amount paid (₹)"
                keyboardType="decimal-pad"
                value={editPaid}
                onChangeText={setEditPaid}
                placeholder={feeAmount ? String(feeAmount) : undefined}
              />
            ) : null}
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
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  filters: { padding: spacing.lg, gap: spacing.md },
  list: { paddingHorizontal: spacing.lg, paddingBottom: 40, gap: spacing.sm },
  heading: { fontSize: 18, fontWeight: "700", color: colors.text },
  name: { fontSize: 16, fontWeight: "600", color: colors.text },
  meta: { fontSize: 13, color: colors.muted },
  message: { color: colors.success, fontSize: 13 },
  error: { color: colors.danger, fontSize: 13 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.card,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  badge: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  badgeText: { fontSize: 11, fontWeight: "700" },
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
