import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Check } from 'lucide-react-native';
import { MappedDisplayPlan } from '../../lib/plans-mapper';
import { haptics } from '../../lib/animations';
import { skyColors, skyFonts } from '../../lib/theme';

interface DynamicPlansListProps {
  plans: MappedDisplayPlan[];
  selectedId: string;
  activePlanId?: string;
  onSelect: (planId: string) => void;
}

/**
 * Shared light sky-blue dynamic plans list following plans.html.
 * Used by BOTH onboarding paywall.tsx and membership.tsx so any custom admin plan
 * (e.g., ₹400 Starter Plus) renders identically everywhere.
 */
export default function DynamicPlansList({
  plans,
  selectedId,
  activePlanId,
  onSelect,
}: DynamicPlansListProps) {
  return (
    <View style={styles.list}>
      {plans.map((plan) => {
        const isSelected = plan.id === selectedId;
        const isCurrent = Boolean(activePlanId && plan.id === activePlanId);

        return (
          <TouchableOpacity
            key={plan.id}
            activeOpacity={0.86}
            onPress={() => {
              haptics.selection();
              onSelect(plan.id);
            }}
            style={[styles.card, isSelected && styles.cardSelected]}
            accessibilityRole="radio"
            accessibilityState={{ selected: isSelected }}
          >
            {/* Badges */}
            {(plan.badge || isCurrent) && (
              <View style={styles.badgeRow}>
                {plan.badge ? (
                  <View
                    style={[
                      styles.badgePill,
                      { backgroundColor: plan.badgeColor || skyColors.primaryBlue },
                    ]}
                  >
                    <Text style={styles.badgeText}>{plan.badge}</Text>
                  </View>
                ) : null}
                {isCurrent ? (
                  <View style={styles.currentPill}>
                    <Text style={styles.currentText}>CURRENT PLAN</Text>
                  </View>
                ) : null}
              </View>
            )}

            {/* Header Row: Radio + Title + Dynamic Price */}
            <View style={styles.headerRow}>
              <View style={[styles.radio, isSelected && styles.radioSelected]}>
                {isSelected ? <View style={styles.radioDot} /> : null}
              </View>

              <View style={styles.titleCol}>
                <Text style={styles.planName}>{plan.name}</Text>
                <Text style={styles.planDesc} numberOfLines={2}>
                  {plan.desc}
                </Text>
              </View>

              <View style={styles.priceCol}>
                <Text style={styles.priceText}>{plan.price}</Text>
                <Text style={styles.periodText}>{plan.period}</Text>
              </View>
            </View>

            {/* Feature Checkmarks */}
            <View style={styles.featureList}>
              {plan.features.map((feat, idx) => (
                <View key={`${plan.id}-f-${idx}`} style={styles.featureRow}>
                  <View style={styles.checkCircle}>
                    <Check size={11} color={skyColors.primaryBlue} strokeWidth={3} />
                  </View>
                  <Text style={styles.featureText}>{feat}</Text>
                </View>
              ))}
            </View>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: 12 },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 18,
    borderWidth: 1.5,
    borderColor: '#E2EEFC',
    shadowColor: '#158DF2',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.06,
    shadowRadius: 14,
    elevation: 2,
    gap: 12,
  },
  cardSelected: {
    borderColor: skyColors.primaryBlue,
    borderWidth: 2,
    backgroundColor: '#FBFDFF',
    shadowOpacity: 0.14,
    elevation: 4,
  },
  badgeRow: { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
  badgePill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  badgeText: {
    fontFamily: skyFonts.bold,
    fontSize: 10,
    color: '#FFFFFF',
    letterSpacing: 0.4,
  },
  currentPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: '#D1FAE5',
  },
  currentText: {
    fontFamily: skyFonts.bold,
    fontSize: 10,
    color: '#047857',
    letterSpacing: 0.3,
  },
  headerRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  radio: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: '#CBD9EA',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  radioSelected: { borderColor: skyColors.primaryBlue },
  radioDot: {
    width: 11,
    height: 11,
    borderRadius: 5.5,
    backgroundColor: skyColors.primaryBlue,
  },
  titleCol: { flex: 1, gap: 3 },
  planName: {
    fontFamily: skyFonts.bold,
    fontSize: 16,
    color: skyColors.textNavy,
  },
  planDesc: {
    fontFamily: skyFonts.regular,
    fontSize: 12.5,
    color: skyColors.textSecondary,
    lineHeight: 17,
  },
  priceCol: { alignItems: 'flex-end' },
  priceText: {
    fontFamily: skyFonts.extraBold,
    fontSize: 19,
    color: skyColors.textNavy,
    fontVariant: ['tabular-nums'],
  },
  periodText: {
    fontFamily: skyFonts.medium,
    fontSize: 10.5,
    color: skyColors.textSecondary,
    marginTop: 1,
    textAlign: 'right',
  },
  featureList: {
    gap: 7,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#EFF5FC',
  },
  featureRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  checkCircle: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#EBF4FE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  featureText: {
    fontFamily: skyFonts.medium,
    fontSize: 12.5,
    color: skyColors.textNavy,
    flex: 1,
  },
});
