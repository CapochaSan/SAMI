import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
  ViewStyle
} from "react-native";
import { COLORS, SIZES, TYPOGRAPHY } from "../theme/tokens";

export type ButtonVariant = "primary" | "success" | "outline" | "danger";

export interface AccessibleButtonProps {
  label: string;
  icon?: string;
  onPress: () => void;
  variant?: ButtonVariant;
  disabled?: boolean;
  loading?: boolean;
  style?: ViewStyle;
  testID?: string;
}

export function AccessibleButton({
  label,
  icon,
  onPress,
  variant = "primary",
  disabled = false,
  loading = false,
  style,
  testID
}: AccessibleButtonProps) {
  const isDisabled = disabled || loading;

  const variantBg: Record<ButtonVariant, string> = {
    primary: COLORS.primary,
    success: COLORS.success,
    outline: COLORS.white,
    danger: COLORS.danger
  };

  const variantText: Record<ButtonVariant, string> = {
    primary: COLORS.white,
    success: COLORS.white,
    outline: COLORS.primary,
    danger: COLORS.white
  };

  const borderColor =
    variant === "outline" ? COLORS.primary : variantBg[variant];

  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      disabled={isDisabled}
      onPress={onPress}
      style={[
        styles.button,
        {
          backgroundColor: variantBg[variant],
          borderColor,
          opacity: isDisabled ? 0.65 : 1
        },
        style
      ]}
    >
      {loading ? (
        <ActivityIndicator color={variantText[variant]} />
      ) : (
        <View style={styles.content}>
          {icon ? (
            <Text style={[styles.icon, { color: variantText[variant] }]}>
              {icon}
            </Text>
          ) : null}
          <Text style={[styles.label, { color: variantText[variant] }]}>
            {label}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: SIZES.minTouchHeight,
    borderRadius: SIZES.borderRadius,
    borderWidth: SIZES.inputBorderWidth,
    paddingHorizontal: 18,
    paddingVertical: 12,
    alignItems: "center",
    justifyContent: "center"
  },
  content: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8
  },
  icon: {
    fontSize: 18,
    fontWeight: "700"
  },
  label: {
    fontSize: TYPOGRAPHY.label,
    fontWeight: "700",
    textAlign: "center"
  }
});
