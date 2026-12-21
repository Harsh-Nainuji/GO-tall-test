import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import BottomSheet from './ui/BottomSheet';
import WheelTimePicker, { WheelTimeValue } from './WheelTimePicker';
import PrimaryPillButton from './ui/PrimaryPillButton';
import { useAppStore } from '../lib/store';
import { getLocalTodayDateStr } from '../lib/dates';
import { useSafeLayout } from '../hooks/useSafeLayout';
import { haptics } from '../lib/animations';
import { skyColors, skyFonts } from '../lib/theme';

interface SleepSchedulerModalProps {
  visible: boolean;
  onClose: () => void;
}

function toMinutes(t: WheelTimeValue, is24h: boolean): number {
  if (is24h) return t.hours * 60 + t.minutes;
  let h = t.hours % 12;
  if (t.period === 'PM') h += 12;
  return h * 60 + t.minutes;
}

function formatTime(t: WheelTimeValue, is24h: boolean): string {
  const h = is24h ? String(t.hours).padStart(2, '0') : String(t.hours);
  const m = String(t.minutes).padStart(2, '0');
  return is24h ? `${h}:${m}` : `${h}:${m} ${t.period || 'PM'}`;
}

export default function SleepSchedulerModal({ visible, onClose }: SleepSchedulerModalProps) {
  const safeLayout = useSafeLayout();
  const addSleepLog = useAppStore((s) => s.addSleepLog);
  const setSleepTargetHours = useAppStore((s) => s.setSleepTargetHours);

  const [step, setStep] = useState<'bedtime' | 'wakeup'>('bedtime');
  const [bedtime, setBedtime] = useState<WheelTimeValue>({ hours: 10, minutes: 30, period: 'PM' });
  const [wakeup, setWakeup] = useState<WheelTimeValue>({ hours: 7, minutes: 10, period: 'AM' });

  const { totalHours, hoursPart, minsPart } = useMemo(() => {
    let diff = toMinutes(wakeup, false) - toMinutes(bedtime, false);
    if (diff <= 0) diff += 1440;
    return {
      totalHours: Math.round((diff / 60) * 10) / 10,
      hoursPart: Math.floor(diff / 60),
      minsPart: diff % 60,
    };
  }, [bedtime, wakeup]);

  const handlePrimary = () => {
    if (step === 'bedtime') {
      haptics.selection();
      setStep('wakeup');
      return;
    }
    haptics.success();
    addSleepLog({
      date: getLocalTodayDateStr(),
      dayOfWeek: new Date().toLocaleDateString('en-US', { weekday: 'short' }),
      hours: totalHours,
      quality: totalHours >= 7.5 ? 'Deep Restorative' : 'Normal Rest',
      bedtime: formatTime(bedtime, false),
      wakeupTime: formatTime(wakeup, false),
    });
    setSleepTargetHours(Math.max(7, Math.min(10, Math.round(totalHours * 2) / 2)));
    setStep('bedtime');
    onClose();
  };

  return (
    <BottomSheet
      visible={visible}
      variant="sky"
      title={step === 'bedtime' ? 'What time did you go to sleep?' : 'What time did you wake up?'}
      subtitle={`${hoursPart}h ${minsPart}m total sleep`}
      onClose={() => {
        setStep('bedtime');
        onClose();
      }}
    >
      <View style={[styles.wrap, { paddingBottom: safeLayout.sheetBottomPadding }]}>
        <Text style={styles.bigTime}>
          {formatTime(step === 'bedtime' ? bedtime : wakeup, false)}
        </Text>

        <View style={styles.tabs}>
          <TouchableOpacity
            onPress={() => {
              haptics.selection();
              setStep('bedtime');
            }}
            style={[styles.tab, step === 'bedtime' && styles.tabActive]}
          >
            <Text style={[styles.tabText, step === 'bedtime' && styles.tabTextActive]}>
              Bedtime
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => {
              haptics.selection();
              setStep('wakeup');
            }}
            style={[styles.tab, step === 'wakeup' && styles.tabActive]}
          >
            <Text style={[styles.tabText, step === 'wakeup' && styles.tabTextActive]}>
              Wake Up
            </Text>
          </TouchableOpacity>
        </View>

        <WheelTimePicker
          value={step === 'bedtime' ? bedtime : wakeup}
          is24Hour={false}
          onChange={(val) => {
            if (step === 'bedtime') setBedtime(val);
            else setWakeup(val);
          }}
        />

        <PrimaryPillButton
          title={step === 'bedtime' ? 'Next' : 'Save Sleep Log'}
          onPress={handlePrimary}
        />
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: 16,
    alignItems: 'center',
  },
  bigTime: {
    fontFamily: skyFonts.extraBold,
    fontSize: 40,
    color: skyColors.textNavy,
    fontVariant: ['tabular-nums'],
    letterSpacing: -1,
  },
  tabs: {
    flexDirection: 'row',
    backgroundColor: skyColors.bgApp,
    borderRadius: 999,
    padding: 4,
    width: '100%',
  },
  tab: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 999,
    alignItems: 'center',
  },
  tabActive: {
    backgroundColor: '#FFFFFF',
  },
  tabText: {
    fontFamily: skyFonts.bold,
    fontSize: 13,
    color: skyColors.textSecondary,
  },
  tabTextActive: {
    color: skyColors.primaryBlue,
  },
});
