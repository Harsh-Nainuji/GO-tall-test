import React from 'react';
import { Platform, StyleSheet, View, ViewStyle, StyleProp } from 'react-native';

export interface SkyCardProps {
  children: React.ReactNode;
  radius?: number;
  padding?: number;
  paddingHorizontal?: number;
  paddingTop?: number;
  paddingBottom?: number;
  style?: StyleProp<ViewStyle>;
  innerStyle?: StyleProp<ViewStyle>;
  testID?: string;
}

/**
 * Zero-double-outline white surface card matching the designer's HTML spec:
 * - Outer layer owns ONLY the soft navy shadow (never overflow: 'hidden')
 * - Inner layer owns opaque #FFFFFF fill, borderRadius clipping, and subtle hairline border on iOS
 *   (Android uses soft elevation alone or clean 1px border without harsh gray halo)
 */
export default function SkyCard({
  children,
  radius = 24,
  padding,
  paddingHorizontal,
  paddingTop,
  paddingBottom,
  style,
  innerStyle,
  testID,
}: SkyCardProps) {
  return (
    <View testID={testID} style={[styles.shadowHost, { borderRadius: radius }, style]}>
      <View
        style={[
          styles.surfaceClip,
          { borderRadius: radius },
          padding !== undefined ? { padding } : null,
          paddingHorizontal !== undefined ? { paddingHorizontal } : null,
          paddingTop !== undefined ? { paddingTop } : null,
          paddingBottom !== undefined ? { paddingBottom } : null,
          innerStyle,
        ]}
      >
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  shadowHost: {
    width: '100%',
    maxWidth: '100%',
    backgroundColor: '#FFFFFF',
    overflow: 'visible',
    ...Platform.select({
      ios: {
        shadowColor: '#041E3A',
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.045,
        shadowRadius: 24,
      },
      android: {
        elevation: 2,
        shadowColor: 'rgba(4, 30, 58, 0.25)',
      },
      default: {
        boxShadow: '0px 8px 28px rgba(4, 30, 58, 0.045)',
      } as any,
    }),
  },
  surfaceClip: {
    backgroundColor: '#FFFFFF',
    overflow: 'hidden',
    ...Platform.select({
      ios: {
        borderWidth: 1,
        borderColor: 'rgba(4, 30, 58, 0.06)',
      },
      android: {
        borderWidth: 1,
        borderColor: 'rgba(4, 30, 58, 0.045)',
      },
      default: {
        borderWidth: 1,
        borderColor: 'rgba(4, 30, 58, 0.06)',
      },
    }),
  },
});
