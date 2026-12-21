import React, { useState } from 'react';
import {
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  View,
  ViewStyle,
  StyleProp,
} from 'react-native';
import { skyColors, skyFonts, skyRadii } from '../../lib/theme';

export interface SkyInputProps extends TextInputProps {
  label?: string;
  error?: string;
  leftIcon?: React.ReactNode;
  rightElement?: React.ReactNode;
  containerStyle?: StyleProp<ViewStyle>;
}

export default function SkyInput({
  label,
  error,
  leftIcon,
  rightElement,
  containerStyle,
  style,
  onFocus,
  onBlur,
  ...rest
}: SkyInputProps) {
  const [focused, setFocused] = useState(false);

  return (
    <View style={[styles.wrapper, containerStyle]}>
      {label ? <Text style={styles.label}>{label}</Text> : null}
      <View
        style={[
          styles.inputBox,
          focused && styles.inputBoxFocused,
          Boolean(error) && styles.inputBoxError,
        ]}
      >
        {leftIcon ? <View style={styles.leftSlot}>{leftIcon}</View> : null}
        <TextInput
          placeholderTextColor={skyColors.textTertiary}
          style={[styles.input, style]}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          {...rest}
        />
        {rightElement ? <View style={styles.rightSlot}>{rightElement}</View> : null}
      </View>
      {error ? <Text style={styles.errorText}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    width: '100%',
  },
  label: {
    fontFamily: skyFonts.semiBold,
    fontSize: 12.5,
    color: skyColors.textSecondary,
    marginBottom: 6,
  },
  inputBox: {
    minHeight: 46,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: skyColors.bgApp,
    borderRadius: skyRadii.md,
    borderWidth: 1,
    borderColor: skyColors.borderSubtle,
    paddingHorizontal: 15,
  },
  inputBoxFocused: {
    borderColor: skyColors.primaryBlue,
  },
  inputBoxError: {
    borderColor: skyColors.dangerRed,
  },
  leftSlot: {
    marginRight: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rightSlot: {
    marginLeft: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  input: {
    flex: 1,
    fontFamily: skyFonts.medium,
    fontSize: 14,
    color: skyColors.textNavy,
    paddingVertical: 13,
  },
  errorText: {
    fontFamily: skyFonts.medium,
    fontSize: 12,
    color: skyColors.dangerRed,
    marginTop: 5,
  },
});
