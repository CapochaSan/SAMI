import { forwardRef } from "react";
import {
  KeyboardTypeOptions,
  StyleSheet,
  Text,
  TextInput,
  View
} from "react-native";
import { COLORS, SIZES, TYPOGRAPHY } from "../theme/tokens";

export interface AccessibleInputProps {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  error?: string | null;
  keyboardType?: KeyboardTypeOptions;
  secureTextEntry?: boolean;
  autoCapitalize?: "none" | "sentences" | "words" | "characters";
  autoCorrect?: boolean;
  multiline?: boolean;
  testID?: string;
}

export const AccessibleInput = forwardRef<TextInput, AccessibleInputProps>(
  function AccessibleInput(
    {
      label,
      value,
      onChangeText,
      placeholder,
      error,
      keyboardType = "default",
      secureTextEntry = false,
      autoCapitalize = "sentences",
      autoCorrect = true,
      multiline = false,
      testID
    },
    ref
  ) {
    return (
      <View style={styles.wrapper}>
        <Text style={styles.label}>{label}</Text>
        <TextInput
          ref={ref}
          testID={testID}
          accessibilityLabel={label}
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={COLORS.textMuted}
          keyboardType={keyboardType}
          secureTextEntry={secureTextEntry}
          autoCapitalize={autoCapitalize}
          autoCorrect={autoCorrect}
          multiline={multiline}
          textAlignVertical={multiline ? "top" : "center"}
          style={[
            styles.input,
            multiline ? styles.multilineInput : null,
            error ? styles.inputError : null
          ]}
        />
        {error ? <Text style={styles.errorText}>{error}</Text> : null}
      </View>
    );
  }
);

const styles = StyleSheet.create({
  wrapper: {
    marginBottom: SIZES.gapMd
  },
  label: {
    fontSize: TYPOGRAPHY.label,
    fontWeight: "600",
    color: COLORS.textPrimary,
    marginBottom: 6
  },
  input: {
    minHeight: SIZES.minTouchHeight,
    borderWidth: SIZES.inputBorderWidth,
    borderColor: COLORS.border,
    borderRadius: SIZES.borderRadius,
    backgroundColor: COLORS.white,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: TYPOGRAPHY.input,
    color: COLORS.textPrimary
  },
  multilineInput: {
    minHeight: 112,
    paddingTop: 14
  },
  inputError: {
    borderColor: COLORS.danger
  },
  errorText: {
    marginTop: 6,
    fontSize: TYPOGRAPHY.body,
    color: COLORS.danger,
    fontWeight: "600"
  }
});
