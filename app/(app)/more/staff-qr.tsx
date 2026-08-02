import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import {
  Alert,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
} from "react-native";
import QRCode from "react-native-qrcode-svg";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ScreenState } from "@/components/ui/screen-state";
import { handleApiError } from "@/lib/api/errors";
import { attendanceApi, schoolApi } from "@/lib/api/school";
import { colors, spacing } from "@/lib/theme";
import { str } from "@/lib/types";

function formatRotatedAt(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function StaffQrScreen() {
  const qc = useQueryClient();
  const [rotating, setRotating] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const qrQuery = useQuery({
    queryKey: ["staff-qr"],
    queryFn: () => attendanceApi.staffQr(),
  });
  const schoolQuery = useQuery({
    queryKey: ["school-me"],
    queryFn: () => schoolApi.me(),
  });

  const link = qrQuery.data?.qr.link ?? "";
  const rotatedAt = qrQuery.data?.qr.rotatedAt ?? "";
  const schoolName = str(schoolQuery.data?.school.name);

  async function onShare() {
    if (!link) return;
    try {
      await Share.share({
        message: `${schoolName || "School"} staff punch link:\n${link}`,
        url: link,
      });
    } catch {
      // user cancelled
    }
  }

  function onRotate() {
    Alert.alert(
      "Regenerate QR",
      "The old QR poster will stop working. Continue?",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Regenerate",
          style: "destructive",
          onPress: () => {
            void (async () => {
              setRotating(true);
              setError("");
              setMessage("");
              try {
                await attendanceApi.rotateStaffQr();
                setMessage(
                  "New QR code generated. Share or replace the old poster.",
                );
                await qc.invalidateQueries({ queryKey: ["staff-qr"] });
              } catch (err) {
                setError(
                  handleApiError(err, "Failed to regenerate punch QR"),
                );
              } finally {
                setRotating(false);
              }
            })();
          },
        },
      ],
    );
  }

  const loadError =
    handleApiError(qrQuery.error, "Failed to load punch QR") ||
    handleApiError(schoolQuery.error, "Failed to load school");

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <ScreenState
        loading={qrQuery.isLoading || schoolQuery.isLoading}
        error={loadError}
      />

      {message ? <Text style={styles.message}>{message}</Text> : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}

      {link ? (
        <Card title={schoolName || "Staff punch"}>
          <Text style={styles.subtitle}>
            Staff scan this code to punch in / out.
          </Text>
          <View style={styles.qrWrap}>
            <QRCode value={link} size={220} />
          </View>
          {rotatedAt ? (
            <Text style={styles.meta}>
              Last rotated {formatRotatedAt(rotatedAt)}
            </Text>
          ) : null}
          <Text style={styles.link} selectable>
            {link}
          </Text>
          <Button title="Share link" onPress={onShare} />
          <Button
            title="Regenerate QR"
            variant="danger"
            loading={rotating}
            onPress={onRotate}
          />
        </Card>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing.lg, gap: spacing.md, paddingBottom: 40 },
  subtitle: { fontSize: 14, color: colors.muted },
  qrWrap: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: spacing.lg,
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
  },
  meta: { fontSize: 13, color: colors.muted, textAlign: "center" },
  link: {
    fontSize: 12,
    color: colors.primary,
    textAlign: "center",
  },
  message: { color: colors.success, fontSize: 13 },
  error: { color: colors.danger, fontSize: 13 },
});
