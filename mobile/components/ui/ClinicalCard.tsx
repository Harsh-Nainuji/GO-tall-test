import React from 'react';
import { StyleSheet, View, ViewStyle, StyleProp } from 'react-native';
import { skyColors, skyRadii, skyShadows } from '../../lib/theme';

export interface ClinicalCardProps {
  children: React.ReactNode;
  variant?: 'default' | 'tinted' | 'danger';
  padding?: number;
  radius?: number;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export default function ClinicalCard({
  children,
  variant = 'default',
  padding = 20,
  radius = skyRadii.xl,
  style,
  testID,
}: ClinicalCardProps) {
  const variantStyle =
    variant === 'tinted'
      ? styles.tinted
      : variant === 'danger'
      ? styles.danger
      : styles.default;

  return (
    <View
      testID={testID}
      style={[
        styles.base,
        variantStyle,
        { padding, borderRadius: radius },
        style,
      ]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  base: {
    borderWidth: 1,
    ...skyShadows.card,
  },
  default: {
    backgroundColor: skyColors.surfaceWhite,
    borderColor: skyColors.borderSubtle,
  },
  tinted: {
    backgroundColor: skyColors.surfaceTint,
    borderColor: skyColors.borderInput,
  },
  danger: {
    backgroundColor: skyColors.dangerSoft,
    borderColor: 'rgba(225, 29, 72, 0.16)',
  },
});
