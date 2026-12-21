import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View, ViewStyle, StyleProp } from 'react-native';
import { skyColors, skyFonts, skyRadii } from '../../lib/theme';

export interface DayStripItem {
  key: string;
  shortDay: string; // e.g. "WE"
  dayNumber: string; // e.g. "09"
  completed?: boolean;
}

export interface WeeklyDayStripProps {
  days: DayStripItem[];
  selectedKey: string;
  onSelectDay: (key: string) => void;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export default function WeeklyDayStrip({
  days,
  selectedKey,
  onSelectDay,
  style,
  testID,
}: WeeklyDayStripProps) {
  return (
    <View testID={testID} style={[styles.row, style]}>
      {days.map((item) => {
        const isActive = item.key === selectedKey;
        return (
          <TouchableOpacity
            key={item.key}
            activeOpacity={0.8}
            onPress={() => onSelectDay(item.key)}
            accessibilityRole="button"
            accessibilityLabel={`${item.shortDay} ${item.dayNumber}`}
            accessibilityState={{ selected: isActive }}
            style={[styles.pill, isActive ? styles.pillActive : styles.pillInactive]}
          >
            <Text style={[styles.dayText, isActive && styles.dayTextActive]}>
              {item.shortDay}
            </Text>
            <Text style={styles.numText}>{item.dayNumber}</Text>
            <View
              style={[
                styles.dot,
                isActive
                  ? styles.dotActive
                  : item.completed
                  ? styles.dotDone
                  : styles.dotIdle,
              ]}
            />
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  pill: {
    flex: 1,
    borderRadius: skyRadii.md,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    paddingHorizontal: 4,
    gap: 4,
    borderWidth: 1.5,
  },
  pillInactive: {
    backgroundColor: skyColors.bgApp,
    borderColor: 'transparent',
  },
  pillActive: {
    backgroundColor: skyColors.surfaceWhite,
    borderColor: skyColors.primaryBlue,
    shadowColor: skyColors.primaryBlue,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.14,
    shadowRadius: 12,
    elevation: 3,
  },
  dayText: {
    fontFamily: skyFonts.bold,
    fontSize: 10.5,
    color: skyColors.textTertiary,
    textTransform: 'uppercase',
  },
  dayTextActive: {
    color: skyColors.primaryBlue,
  },
  numText: {
    fontFamily: skyFonts.extraBold,
    fontSize: 14,
    color: skyColors.textNavy,
    fontVariant: ['tabular-nums'],
  },
  dot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    marginTop: 2,
  },
  dotIdle: {
    backgroundColor: '#CBD5E1',
  },
  dotDone: {
    backgroundColor: skyColors.successGreen,
  },
  dotActive: {
    backgroundColor: skyColors.primaryBlue,
  },
});
