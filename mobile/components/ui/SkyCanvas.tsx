import React from 'react';
import { StyleSheet, View, ViewStyle } from 'react-native';
import { SafeAreaView, Edge } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { skyColors, skyGradients } from '../../lib/theme';

export interface SkyCanvasProps {
  children: React.ReactNode;
  withTopGlow?: boolean;
  edges?: Edge[];
  style?: ViewStyle;
  contentStyle?: ViewStyle;
  testID?: string;
}

export default function SkyCanvas({
  children,
  withTopGlow = true,
  edges = ['top', 'left', 'right'],
  style,
  contentStyle,
  testID,
}: SkyCanvasProps) {
  return (
    <View style={[styles.root, style]} testID={testID}>
      {withTopGlow ? (
        <LinearGradient
          colors={[...skyGradients.heroGlow]}
          start={{ x: 0.5, y: 0 }}
          end={{ x: 0.5, y: 1 }}
          style={styles.topGlow}
          pointerEvents="none"
        />
      ) : null}
      <SafeAreaView edges={edges} style={[styles.safe, contentStyle]}>
        {children}
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: skyColors.bgApp,
  },
  topGlow: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 260,
  },
  safe: {
    flex: 1,
  },
});
