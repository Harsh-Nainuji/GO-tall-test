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
import { AlertCircle, Info } from 'lucide-react-native';
import { skyColors, skyFonts, skyRadii } from '../../lib/theme';

export interface StateBannerProps {
  type: 'loading' | 'empty' | 'error' | 'info';
  title: string;
  message?: string;
  actionLabel?: string;
  onAction?: () => void;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export default function StateBanner({
  type,
  title,
  message,
  actionLabel,
  onAction,
  style,
  testID,
}: StateBannerProps) {
  const isError = type === 'error';

  return (
    <View
      testID={testID}
      style={[
        styles.container,
        isError ? styles.errorBox : styles.neutralBox,
        style,
      ]}
    >
      <View style={styles.row}>
        {type === 'loading' ? (
          <ActivityIndicator size="small" color={skyColors.primaryBlue} />
        ) : isError ? (
          <AlertCircle size={18} color={skyColors.dangerRed} />
        ) : (
          <Info size={18} color={skyColors.primaryBlue} />
        )}
        <View style={styles.textWrap}>
          <Text style={[styles.title, isError && styles.errorTitle]}>{title}</Text>
          {message ? <Text style={styles.message}>{message}</Text> : null}
        </View>
      </View>

      {actionLabel && onAction ? (
        <TouchableOpacity
          onPress={onAction}
          activeOpacity={0.8}
          style={[styles.actionBtn, isError && styles.errorActionBtn]}
          accessibilityRole="button"
          accessibilityLabel={actionLabel}
        >
          <Text style={[styles.actionLabel, isError && styles.errorActionLabel]}>
            {actionLabel}
          </Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderRadius: skyRadii.md,
    padding: 14,
    borderWidth: 1,
  },
  neutralBox: {
    backgroundColor: skyColors.surfaceTint,
    borderColor: skyColors.borderInput,
  },
  errorBox: {
    backgroundColor: skyColors.dangerSoft,
    borderColor: 'rgba(225, 29, 72, 0.18)',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  textWrap: {
    flex: 1,
  },
  title: {
    fontFamily: skyFonts.semiBold,
    fontSize: 14,
    color: skyColors.textNavy,
  },
  errorTitle: {
    color: skyColors.dangerRed,
  },
  message: {
    fontFamily: skyFonts.regular,
    fontSize: 13,
    color: skyColors.textSecondary,
    marginTop: 2,
    lineHeight: 18,
  },
  actionBtn: {
    alignSelf: 'flex-start',
    marginTop: 10,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: skyRadii.pill,
    backgroundColor: skyColors.surfaceWhite,
  },
  errorActionBtn: {
    backgroundColor: skyColors.surfaceWhite,
  },
  actionLabel: {
    fontFamily: skyFonts.semiBold,
    fontSize: 12.5,
    color: skyColors.primaryBlue,
  },
  errorActionLabel: {
    color: skyColors.dangerRed,
  },
});
