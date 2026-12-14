import { CameraView, useCameraPermissions } from "expo-camera";
import * as Haptics from "expo-haptics";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useRef, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { handleApiError } from "@/lib/api/errors";
import { attendanceApi } from "@/lib/api/school";
import { colors, spacing } from "@/lib/theme";
import { obj, str } from "@/lib/types";

const PREFIX = "schoolsuite-staff-id:";

function readIdCardToken(scanned: string): string | null {
  const value = scanned.trim();
  if (!value) return null;
  if (value.startsWith(PREFIX)) {
    const secret = value.slice(PREFIX.length).trim();
    return secret ? value : null;
  }
  if (value.includes("://") || value.includes("token=") || /\s/.test(value)) {
    return null;
  }
  return value;
}

function formatTime(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

type ScanResult = {
  action: "PUNCH_IN" | "PUNCH_OUT";
  name: string;
  employeeCode: string;
  staffType: string;
  punchInAt: string | null;
  punchOutAt: string | null;
};

export default function IdCardScanScreen() {
  const qc = useQueryClient();
  const [permission, requestPermission] = useCameraPermissions();
  const [scanning, setScanning] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<ScanResult | null>(null);
  const [error, setError] = useState("");
  const busyRef = useRef(false);

  const scanAgain = useCallback(() => {
    setResult(null);
    setError("");
    setScanning(true);
  }, []);

  const submit = useCallback(
    async (token: string) => {
      if (busyRef.current) return;
      busyRef.current = true;
      setScanning(false);
      setSubmitting(true);
      setError("");
      try {
        const data = await attendanceApi.idCardPunch(token);
        const attendance = obj(data.attendance);
        const staff = obj(data.staff);
        setResult({
          action: data.action,
          name: str(staff.name) || "Staff",
          employeeCode: str(staff.employeeCode),
          staffType: str(staff.staffType),
          punchInAt: str(attendance.punchInAt) || null,
          punchOutAt: str(attendance.punchOutAt) || null,
        });
        await Haptics.notificationAsync(
          Haptics.NotificationFeedbackType.Success,
        );
        await qc.invalidateQueries({ queryKey: ["attendance-staff"] });
      } catch (err) {
        setResult(null);
        setError(handleApiError(err, "Could not record this ID card punch"));
        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      } finally {
        setSubmitting(false);
        busyRef.current = false;
      }
    },
    [qc],
  );

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
    >
      <Card
        title="Scan staff ID card"
        subtitle="Point the camera at a staff ID-card QR. First scan of the day punches in, the next scan punches out."
      />

      {scanning && permission?.granted ? (
        <View style={styles.cameraFrame}>
          <CameraView
            style={StyleSheet.absoluteFill}
            facing="back"
            barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
            onBarcodeScanned={({ data }) => {
              if (busyRef.current || !scanning) return;
              const token = readIdCardToken(data);
              if (!token) {
                setScanning(false);
                setResult(null);
                setError(
                  data.includes("qr-punch") || data.includes("mobileteacher://")
                    ? "That is the school wall QR. Scan a staff ID card instead."
                    : "That QR code is not a staff ID card.",
                );
                return;
              }
              void submit(token);
            }}
          />
        </View>
      ) : null}

      {scanning && !permission?.granted ? (
        <Card
          title="Camera access needed"
          subtitle={
            permission?.canAskAgain === false
              ? "Enable camera access for this app in your device settings, then come back."
              : "Allow camera access so you can scan staff ID cards."
          }
        >
          <Button
            title="Allow camera"
            disabled={permission?.canAskAgain === false}
            onPress={() => void requestPermission()}
          />
        </Card>
      ) : null}

      {submitting ? (
        <Card title="Recording punch…" subtitle="Please wait a moment." />
      ) : null}

      {result ? (
        <Card
          title={result.action === "PUNCH_IN" ? "Punched in" : "Punched out"}
          subtitle={`${result.name}${result.employeeCode ? ` · ${result.employeeCode}` : ""}`}
        >
          <Text style={styles.meta}>
            In {formatTime(result.punchInAt)} · Out {formatTime(result.punchOutAt)}
          </Text>
          <Button title="Scan again" onPress={scanAgain} />
        </Card>
      ) : null}

      {error ? (
        <Card title="Scan failed" subtitle={error}>
          <Button title="Scan again" variant="secondary" onPress={scanAgain} />
        </Card>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: {
    padding: spacing.lg,
    gap: spacing.lg,
    paddingBottom: spacing.xl,
  },
  cameraFrame: {
    height: 340,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: "hidden",
    backgroundColor: colors.card,
  },
  meta: { fontSize: 14, color: colors.text, fontWeight: "600" },
});
