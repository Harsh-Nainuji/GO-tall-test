import React from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  ViewStyle,
  StyleProp,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { skyColors, skyFonts, skyGradients, skyRadii, skyShadows } from '../../lib/theme';

export interface PrimaryPillButtonProps {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'ghost';
  loading?: boolean;
  disabled?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
  testID?: string;
}

export default function PrimaryPillButton({
  title,
  onPress,
  variant = 'primary',
  loading = false,
  disabled = false,
  leftIcon,
  rightIcon,
  style,
  accessibilityLabel,
  testID,
}: PrimaryPillButtonProps) {
  const isDisabled = disabled || loading;

  const content = (
    <View style={styles.innerRow}>
      {loading ? (
        <ActivityIndicator
          size="small"
          color={variant === 'primary' ? '#FFFFFF' : skyColors.primaryBlue}
        />
      ) : (
        <>
          {leftIcon ? <View style={styles.iconSlot}>{leftIcon}</View> : null}
          <Text
            style={[
              styles.label,
              variant === 'primary'
                ? styles.primaryLabel
                : variant === 'secondary'
                ? styles.secondaryLabel
                : styles.ghostLabel,
            ]}
            numberOfLines={1}
          >
            {title}
          </Text>
          {rightIcon ? <View style={styles.iconSlot}>{rightIcon}</View> : null}
        </>
      )}
    </View>
  );

  if (variant === 'primary') {
    return (
      <TouchableOpacity
        testID={testID}
        activeOpacity={0.85}
        disabled={isDisabled}
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel || title}
        accessibilityState={{ disabled: isDisabled, busy: loading }}
        style={[styles.touchBase, isDisabled && styles.disabled, style]}
      >
        <LinearGradient
          colors={[...skyGradients.primaryCta]}
          start={{ x: 0.5, y: 0 }}
          end={{ x: 0.5, y: 1 }}
          style={[styles.pillBase, styles.primaryShadow]}
        >
          {content}
        </LinearGradient>
      </TouchableOpacity>
    );
  }

  return (
    <TouchableOpacity
      testID={testID}
      activeOpacity={0.8}
      disabled={isDisabled}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel || title}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      style={[
        styles.touchBase,
        styles.pillBase,
        variant === 'secondary' ? styles.secondaryBg : styles.ghostBg,
        isDisabled && styles.disabled,
        style,
      ]}
    >
      {content}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  touchBase: {
    borderRadius: skyRadii.pill,
  },
  pillBase: {
    minHeight: 50,
    paddingHorizontal: 20,
    paddingVertical: 15,
    borderRadius: skyRadii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryShadow: {
    ...skyShadows.cta,
  },
  secondaryBg: {
    backgroundColor: skyColors.surfaceTint,
    borderWidth: 1,
    borderColor: skyColors.borderInput,
  },
  ghostBg: {
    backgroundColor: 'transparent',
  },
  innerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  iconSlot: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    fontFamily: skyFonts.bold,
    fontSize: 15,
    letterSpacing: -0.1,
  },
  primaryLabel: {
    color: '#FFFFFF',
  },
  secondaryLabel: {
    color: skyColors.primaryBlue,
  },
  ghostLabel: {
    color: skyColors.textSecondary,
  },
  disabled: {
    opacity: 0.5,
  },
});
