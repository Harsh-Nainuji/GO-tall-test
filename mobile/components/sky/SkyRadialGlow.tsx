import React from 'react';
import { StyleSheet, View, ViewStyle, StyleProp } from 'react-native';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';

export interface SkyRadialGlowProps {
  opacity?: number;
  heightRatio?: number; // e.g. 0.70 for 70% radial spread
  style?: StyleProp<ViewStyle>;
  borderRadius?: number;
}

/**
 * True SVG RadialGradient matching the designer's CSS:
 * radial-gradient(110% 70% at 50% 0%, rgba(21, 141, 242, 0.13) 0%, rgba(255, 255, 255, 0) 68%)
 */
export default function SkyRadialGlow({
  opacity = 0.13,
  heightRatio = 0.7,
  style,
  borderRadius = 0,
}: SkyRadialGlowProps) {
  const gradId = `skyGlow_${Math.round(opacity * 100)}_${Math.round(heightRatio * 100)}`;
  return (
    <View
      pointerEvents="none"
      style={[
        StyleSheet.absoluteFill,
        { borderRadius, overflow: 'hidden' },
        style,
      ]}
    >
      <Svg width="100%" height="100%" preserveAspectRatio="none">
        <Defs>
          <RadialGradient
            id={gradId}
            cx="50%"
            cy="0%"
            rx="110%"
            ry={`${Math.round(heightRatio * 100)}%`}
            fx="50%"
            fy="0%"
          >
            <Stop offset="0%" stopColor="#158DF2" stopOpacity={opacity} />
            <Stop offset="68%" stopColor="#FFFFFF" stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${gradId})`} />
      </Svg>
    </View>
  );
}
