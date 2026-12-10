import { StyleSheet, Text, View } from "react-native";
import { COLORS, SIZES, TYPOGRAPHY } from "../theme/tokens";

export type AlertTone = "error" | "warning" | "success" | "info";

export interface AlertBannerProps {
  tone: AlertTone;
  message: string;
  detail?: string | null;
  testID?: string;
}

export function AlertBanner({
  tone,
  message,
  detail,
  testID
}: AlertBannerProps) {
  const palette: Record<AlertTone, { bg: string; border: string; text: string }> =
    {
      error: {
        bg: COLORS.dangerSoftBg,
        border: COLORS.danger,
        text: COLORS.danger
      },
      warning: {
        bg: COLORS.warningSoftBg,
        border: COLORS.warningText,
        text: COLORS.warningText
      },
      success: {
        bg: COLORS.successSoftBg,
        border: COLORS.success,
        text: COLORS.success
      },
      info: {
        bg: COLORS.primarySoftBg,
        border: COLORS.primary,
        text: COLORS.primary
      }
    };

  const colors = palette[tone];

  return (
    <View
      testID={testID}
      accessibilityRole="alert"
      style={[
        styles.banner,
        { backgroundColor: colors.bg, borderColor: colors.border }
      ]}
    >
      <Text style={[styles.message, { color: colors.text }]}>{message}</Text>
      {detail ? (
        <Text style={[styles.detail, { color: COLORS.textPrimary }]}>
          {detail}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    borderWidth: SIZES.inputBorderWidth,
    borderRadius: SIZES.borderRadius,
    padding: 14,
    marginBottom: SIZES.gapMd
  },
  message: {
    fontSize: TYPOGRAPHY.body,
    fontWeight: "700"
  },
  detail: {
    marginTop: 4,
    fontSize: TYPOGRAPHY.body
  }
});
