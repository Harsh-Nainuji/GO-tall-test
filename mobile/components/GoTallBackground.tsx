import React from 'react';
import { View, StyleSheet, StyleProp, ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import MotivationalPatternWallpaper from './MotivationalPatternWallpaper';
import { skyColors } from '../lib/theme';

interface GoTallBackgroundProps {
  children?: React.ReactNode;
  variant?: 'pattern' | 'plain';
  style?: StyleProp<ViewStyle>;
  patternOpacity?: number;
  gender?: 'male' | 'female';
}

/**
 * Tallgrame Unified Sky-Blue Ambient Background
 * Uses a single consistent sky-blue theme (#F3F8FF -> #FFFFFF with #158DF2 soft glow)
 * regardless of user gender.
 */
export default function GoTallBackground({
  children,
  variant = 'pattern',
  style,
  patternOpacity = 0.14,
}: GoTallBackgroundProps) {
  const baseColors = [skyColors.bgApp, '#F7FAFF', '#EBF4FE'] as const;
  const glowColors = [
    'transparent',
    'rgba(21, 141, 242, 0.05)',
    'rgba(43, 155, 247, 0.10)',
    'rgba(21, 141, 242, 0.14)',
  ] as const;

  return (
    <View style={[styles.container, style]}>
      <LinearGradient
        colors={baseColors}
        locations={[0.0, 0.55, 1.0]}
        start={{ x: 0.5, y: 0.0 }}
        end={{ x: 0.5, y: 1.0 }}
        style={StyleSheet.absoluteFill}
      />

      {variant === 'pattern' && (
        <MotivationalPatternWallpaper opacity={patternOpacity} />
      )}

      <LinearGradient
        colors={glowColors}
        locations={[0.0, 0.4, 0.72, 1.0]}
        start={{ x: 0.5, y: 0.0 }}
        end={{ x: 1.0, y: 1.0 }}
        style={styles.ambientBottomGlow}
        pointerEvents="none"
      />

      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    position: 'relative',
    backgroundColor: skyColors.bgApp,
  },
  ambientBottomGlow: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: '45%',
  },
});
