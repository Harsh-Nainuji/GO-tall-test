import React from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import SkyRadialGlow from './sky/SkyRadialGlow';
import { skyColors } from '../lib/theme';

interface GlassBackgroundCanvasProps {
  children?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  variant?: 'pattern' | 'plain';
  gender?: 'male' | 'female';
}

/**
 * Tallgrame Master Sky-Blue Background Canvas
 * Unifies all onboarding, reveal, details, paywall, and workout category screens
 * with the #F3F8FF sky canvas and soft top radial glow.
 */
export default function GlassBackgroundCanvas({
  children,
  style,
}: GlassBackgroundCanvasProps) {
  return (
    <View style={[styles.container, style]}>
      <SkyRadialGlow heightRatio={0.42} opacity={0.16} />
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: skyColors.bgApp,
  },
});
