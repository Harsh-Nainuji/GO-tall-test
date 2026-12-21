import React, { useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import BottomSheet from '../ui/BottomSheet';
import SkyInput from '../ui/SkyInput';
import PrimaryPillButton from '../ui/PrimaryPillButton';
import { DropletGlyphIcon } from '../sky/TallgramIcons';
import { useSafeLayout } from '../../hooks/useSafeLayout';
import { haptics } from '../../lib/animations';
import { skyColors, skyFonts } from '../../lib/theme';

interface WaterSizePickerProps {
  visible: boolean;
  onClose: () => void;
  onSelectAmount: (amount_ml: number, label?: string) => void;
}

const QUICK_OPTIONS = [
  { amount: 150, label: 'Small Cup' },
  { amount: 250, label: 'Glass' },
  { amount: 500, label: 'Bottle' },
  { amount: 750, label: 'Sport Flask' },
];

export default function WaterSizePicker({
  visible,
  onClose,
  onSelectAmount,
}: WaterSizePickerProps) {
  const safeLayout = useSafeLayout();
  const [customMl, setCustomMl] = useState('');

  const handleCustomAdd = () => {
    const ml = parseInt(customMl, 10);
    if (!Number.isFinite(ml) || ml < 10 || ml > 5000) {
      haptics.error();
      return;
    }
    haptics.success();
    onSelectAmount(ml, 'Custom');
    setCustomMl('');
  };

  return (
    <BottomSheet
      visible={visible}
      variant="sky"
      title="Add Water"
      subtitle="Choose a container or enter a custom amount"
      onClose={onClose}
    >
      <View style={[styles.wrap, { paddingBottom: safeLayout.sheetBottomPadding }]}>
        <View style={styles.grid}>
          {QUICK_OPTIONS.map((opt) => (
            <TouchableOpacity
              key={opt.amount}
              activeOpacity={0.82}
              onPress={() => {
                haptics.success();
                onSelectAmount(opt.amount, opt.label);
              }}
              style={styles.optCard}
              accessibilityRole="button"
              accessibilityLabel={`Add ${opt.amount} ml ${opt.label}`}
            >
              <View style={styles.dropWell}>
                <DropletGlyphIcon size={20} color={skyColors.primaryBlue} />
              </View>
              <Text style={styles.optAmount}>{opt.amount} ml</Text>
              <Text style={styles.optLabel}>{opt.label}</Text>
            </TouchableOpacity>
          ))}
        </View>

        <View style={styles.customRow}>
          <SkyInput
            label="Custom amount (ml)"
            placeholder="e.g. 350"
            value={customMl}
            onChangeText={setCustomMl}
            keyboardType="numeric"
          />
          <PrimaryPillButton
            title="Add Custom Water"
            onPress={handleCustomAdd}
            disabled={!customMl.trim()}
          />
        </View>
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 18 },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  optCard: {
    width: '48%',
    backgroundColor: skyColors.bgApp,
    borderRadius: 20,
    paddingVertical: 16,
    paddingHorizontal: 12,
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: 'rgba(4, 30, 58, 0.06)',
  },
  dropWell: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  optAmount: {
    fontFamily: skyFonts.extraBold,
    fontSize: 17,
    color: skyColors.textNavy,
    fontVariant: ['tabular-nums'],
  },
  optLabel: {
    fontFamily: skyFonts.medium,
    fontSize: 12.5,
    color: skyColors.textSecondary,
  },
  customRow: { gap: 12 },
});
