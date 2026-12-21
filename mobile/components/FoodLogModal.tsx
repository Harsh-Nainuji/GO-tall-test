import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Check, Globe, Plus, Search, ShieldCheck, Sparkles } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import BottomSheet from './ui/BottomSheet';
import { useAppStore, LoggedMeal } from '../lib/store';
import { estimateMealMacros } from '../lib/gemini';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { getLocalTodayDateStr } from '../lib/dates';
import { skyColors, skyFonts } from '../lib/theme';

export interface FoodLogModalProps {
  visible: boolean;
  onClose: () => void;
  initialFood?: FoodItem | null;
  editingMeal?: LoggedMeal | null;
  targetDate?: string;
}

export interface FoodItem {
  id: string;
  name: string;
  serving_size?: string;
  baseQuantity?: number;
  unitLabel?: string;
  category?: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  calcium?: number;
  zinc?: number;
  vitaminD3?: number;
  clinicalRationale?: string;
  source?: 'admin' | 'user' | 'ai_estimate';
  isVerified?: boolean;
}

const COMMON_UNITS = ['serving', 'g', 'ml', 'piece', 'roll', 'bowl', 'cup'];

export function parseServingBasis(
  servingStr?: string,
  explicitBaseQty?: number,
  explicitUnit?: string
): { baseQty: number; unitLabel: string } {
  if (explicitBaseQty && explicitBaseQty > 0 && explicitUnit) {
    return { baseQty: explicitBaseQty, unitLabel: explicitUnit };
  }
  const raw = String(servingStr || '1 serving').trim();
  const match = raw.match(/^(\d+(?:\.\d+)?)\s*([a-zA-Z]+(?:\s+[a-zA-Z]+)?)/);
  if (match) {
    const qty = Math.max(0.1, Number(match[1]) || 1);
    const unit = match[2].trim();
    return { baseQty: qty, unitLabel: unit };
  }
  return { baseQty: 1, unitLabel: raw || 'serving' };
}

export const DEFAULT_PRESETS: FoodItem[] = [
  { id: 'p1', name: 'Boiled Eggs', serving_size: '2 large', baseQuantity: 2, unitLabel: 'piece', category: 'High Protein', calories: 140, protein: 12, carbs: 1, fat: 10, source: 'admin', isVerified: true },
  { id: 'p2', name: 'Paneer Tikka', serving_size: '150g', baseQuantity: 150, unitLabel: 'g', category: 'High Protein', calories: 320, protein: 22, carbs: 6, fat: 24, source: 'admin', isVerified: true },
  { id: 'p3', name: 'Greek Yogurt', serving_size: '200g', baseQuantity: 200, unitLabel: 'g', category: 'High Protein', calories: 130, protein: 20, carbs: 8, fat: 0, source: 'admin', isVerified: true },
  { id: 'p4', name: 'Dal Tadka & Rice', serving_size: '1 bowl', baseQuantity: 1, unitLabel: 'bowl', category: 'Growth Micronutrients', calories: 380, protein: 14, carbs: 62, fat: 8, source: 'admin', isVerified: true },
  { id: 'p5', name: 'Whole Milk', serving_size: '250ml', baseQuantity: 250, unitLabel: 'ml', category: 'Bone Mineralization', calories: 152, protein: 8, carbs: 12, fat: 8, source: 'admin', isVerified: true },
  { id: 'p6', name: 'Chicken Breast', serving_size: '150g', baseQuantity: 150, unitLabel: 'g', category: 'High Protein', calories: 247, protein: 46, carbs: 0, fat: 5, source: 'admin', isVerified: true },
  { id: 'p7', name: 'Atlantic Salmon Fillet', serving_size: '150g', baseQuantity: 150, unitLabel: 'g', category: 'Bone Mineralization', calories: 280, protein: 34, carbs: 0, fat: 15, source: 'admin', isVerified: true },
];

export default function FoodLogModal({
  visible,
  onClose,
  initialFood,
  editingMeal,
  targetDate,
}: FoodLogModalProps) {
  const addMeal = useAppStore((s) => s.addMeal);
  const updateMeal = useAppStore((s) => s.updateMeal);
  const addSharedFood = useAppStore((s) => s.addSharedFood);
  const liveStoreMeals = useAppStore((s) => s.livePresetMeals);
  const fetchLiveContent = useAppStore((s) => s.fetchLiveContent);
  const user = useAppStore((s) => s.user);

  const [searchQuery, setSearchQuery] = useState('');
  const [remoteResults, setRemoteResults] = useState<FoodItem[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [quickAddedId, setQuickAddedId] = useState<string | null>(null);

  // Quick Entry Form State (top — matches reference screenshot)
  const [mealName, setMealName] = useState('');
  const [protein, setProtein] = useState('');
  const [carbs, setCarbs] = useState('');
  const [fat, setFat] = useState('');
  const [calories, setCalories] = useState('');
  const [quantityInput, setQuantityInput] = useState('1');
  const [unitLabel, setUnitLabel] = useState('serving');
  const [baseNutrition, setBaseNutrition] = useState<{
    baseQty: number;
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
  } | null>(null);
  const [saveToSharedCatalog, setSaveToSharedCatalog] = useState(false);
  const [isAiEstimate, setIsAiEstimate] = useState(false);
  const [isEstimatingAi, setIsEstimatingAi] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const activeQueryId = useRef(0);
  const debounceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const resetForm = () => {
    setMealName('');
    setProtein('');
    setCarbs('');
    setFat('');
    setCalories('');
    setQuantityInput('1');
    setUnitLabel('serving');
    setBaseNutrition(null);
    setSaveToSharedCatalog(false);
    setIsAiEstimate(false);
    setFormError(null);
  };

  useEffect(() => {
    if (visible) {
      fetchLiveContent().catch(() => {});
      setFormError(null);
      if (editingMeal) {
        const qty = editingMeal.quantity || 1;
        setMealName(editingMeal.name);
        setProtein(String(editingMeal.protein));
        setCarbs(String(editingMeal.carbs));
        setFat(String(editingMeal.fat));
        setCalories(String(editingMeal.calories));
        setQuantityInput(String(qty));
        setUnitLabel(editingMeal.unitLabel || 'serving');
        setBaseNutrition({
          baseQty: qty,
          calories: Number(editingMeal.calories) || 0,
          protein: Number(editingMeal.protein) || 0,
          carbs: Number(editingMeal.carbs) || 0,
          fat: Number(editingMeal.fat) || 0,
        });
      } else if (initialFood) {
        handleSelectFood(initialFood);
      }
    } else {
      setSearchQuery('');
      setRemoteResults([]);
      setQuickAddedId(null);
      resetForm();
    }
  }, [visible, initialFood, editingMeal]);

  const masterCatalog: FoodItem[] = useMemo(() => {
    const list: FoodItem[] = [];
    const seen = new Set<string>();
    const pushItem = (m: any) => {
      const norm = String(m?.name || '').trim().toLowerCase();
      if (!norm || seen.has(norm)) return;
      seen.add(norm);
      list.push({
        id: String(m.id),
        name: String(m.name).trim(),
        serving_size: m.serving_size || m.servingSize || '1 serving',
        baseQuantity: Number(m.baseQuantity ?? m.base_quantity) || undefined,
        unitLabel: m.unitLabel || m.unit_label || undefined,
        category: m.category || 'High Protein',
        calories: Number(m.calories) || 0,
        protein: Number(m.protein) || 0,
        carbs: Number(m.carbs) || 0,
        fat: Number(m.fat) || 0,
        source: m.source || 'admin',
        isVerified: m.isVerified !== false && m.is_verified !== false,
      });
    };
    if (Array.isArray(liveStoreMeals)) liveStoreMeals.forEach(pushItem);
    DEFAULT_PRESETS.forEach(pushItem);
    return list;
  }, [liveStoreMeals]);

  useEffect(() => {
    if (debounceTimer.current) clearTimeout(debounceTimer.current);
    const q = searchQuery.trim();
    if (!q) {
      setRemoteResults([]);
      setIsSearching(false);
      return;
    }

    const qId = ++activeQueryId.current;
    setIsSearching(true);
    debounceTimer.current = setTimeout(async () => {
      if (isSupabaseConfigured()) {
        try {
          const { data } = await supabase
            .from('meals')
            .select('*')
            .is('user_id', null)
            .eq('active', true)
            .ilike('name', `%${q}%`)
            .limit(20);
          if (qId === activeQueryId.current && Array.isArray(data)) {
            setRemoteResults(
              data.map((m: any) => ({
                id: String(m.id),
                name: String(m.name),
                serving_size: m.serving_size || '1 serving',
                baseQuantity: Number(m.base_quantity) || undefined,
                unitLabel: m.unit_label || undefined,
                category: m.category || 'High Protein',
                calories: Number(m.calories) || 0,
                protein: Number(m.protein) || 0,
                carbs: Number(m.carbs) || 0,
                fat: Number(m.fat) || 0,
                source: m.source || 'admin',
                isVerified: m.is_verified !== false,
              }))
            );
          }
        } catch {}
      }
      if (qId === activeQueryId.current) setIsSearching(false);
    }, 180);

    return () => {
      if (debounceTimer.current) clearTimeout(debounceTimer.current);
    };
  }, [searchQuery]);

  const displayedPresets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return masterCatalog.slice(0, 12);
    const seen = new Set<string>();
    const merged: FoodItem[] = [];
    for (const item of [...remoteResults, ...masterCatalog]) {
      const norm = item.name.trim().toLowerCase();
      if (!norm.includes(q) || seen.has(norm)) continue;
      seen.add(norm);
      merged.push(item);
    }
    return merged;
  }, [searchQuery, masterCatalog, remoteResults]);

  const handleSelectFood = (item: FoodItem) => {
    Haptics.selectionAsync().catch(() => {});
    const basis = parseServingBasis(item.serving_size, item.baseQuantity, item.unitLabel);
    setMealName(item.name);
    setQuantityInput(String(basis.baseQty));
    setUnitLabel(basis.unitLabel);
    setBaseNutrition({
      baseQty: basis.baseQty,
      calories: Number(item.calories) || 0,
      protein: Number(item.protein) || 0,
      carbs: Number(item.carbs) || 0,
      fat: Number(item.fat) || 0,
    });
    setCalories(String(Math.round(Number(item.calories) || 0)));
    setProtein(String(Math.round((Number(item.protein) || 0) * 10) / 10));
    setCarbs(String(Math.round((Number(item.carbs) || 0) * 10) / 10));
    setFat(String(Math.round((Number(item.fat) || 0) * 10) / 10));
    setSaveToSharedCatalog(false);
    setIsAiEstimate(item.source === 'ai_estimate');
    setFormError(null);
  };

  const handleQuantityChange = (text: string) => {
    setQuantityInput(text);
    const parsedQty = parseFloat(text);
    if (!baseNutrition || !Number.isFinite(parsedQty) || parsedQty <= 0) return;
    const ratio = parsedQty / (baseNutrition.baseQty || 1);
    setCalories(String(Math.round(baseNutrition.calories * ratio)));
    setProtein(String(Math.round(baseNutrition.protein * ratio * 10) / 10));
    setCarbs(String(Math.round(baseNutrition.carbs * ratio * 10) / 10));
    setFat(String(Math.round(baseNutrition.fat * ratio * 10) / 10));
  };

  const handleQuickAdd = (item: FoodItem) => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    setQuickAddedId(item.id);
    const basis = parseServingBasis(item.serving_size, item.baseQuantity, item.unitLabel);

    addMeal({
      name: item.name,
      calories: Math.round(Number(item.calories) || 0),
      protein: Math.round((Number(item.protein) || 0) * 10) / 10,
      carbs: Math.round((Number(item.carbs) || 0) * 10) / 10,
      fat: Math.round((Number(item.fat) || 0) * 10) / 10,
      category: 'Snack',
      quantity: basis.baseQty,
      unitLabel: basis.unitLabel,
      servingSize: item.serving_size || `${basis.baseQty} ${basis.unitLabel}`,
      foodId: item.id,
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      date: targetDate || getLocalTodayDateStr(),
    });

    setTimeout(() => {
      setQuickAddedId(null);
      onClose();
    }, 350);
  };

  const handleEstimateWithAi = async () => {
    const queryName = mealName.trim() || searchQuery.trim();
    if (!queryName || isEstimatingAi) return;
    setMealName(queryName);
    setFormError(null);
    setIsEstimatingAi(true);
    try {
      const est = await estimateMealMacros(queryName);
      setQuantityInput(String(est.baseQuantity));
      setUnitLabel(est.unitLabel);
      setBaseNutrition({
        baseQty: est.baseQuantity,
        calories: est.calories,
        protein: est.protein,
        carbs: est.carbs,
        fat: est.fat,
      });
      setCalories(String(est.calories));
      setProtein(String(est.protein));
      setCarbs(String(est.carbs));
      setFat(String(est.fat));
      setIsAiEstimate(true);
    } catch {
      setFormError('Could not estimate nutrition right now. Please enter values manually.');
    } finally {
      setIsEstimatingAi(false);
    }
  };

  const handleSaveMeal = async () => {
    const cleanName = mealName.trim();
    if (!cleanName || isSaving) {
      if (!cleanName) setFormError('Please enter a meal name.');
      return;
    }

    const qty = Math.max(0.01, parseFloat(quantityInput) || 1);
    const calNum = Math.round(Number(calories) || 0);
    const protNum = Math.round((Number(protein) || 0) * 10) / 10;
    const carbNum = Math.round((Number(carbs) || 0) * 10) / 10;
    const fatNum = Math.round((Number(fat) || 0) * 10) / 10;

    if (calNum < 0 || protNum < 0 || carbNum < 0 || fatNum < 0) {
      setFormError('Values cannot be negative.');
      return;
    }

    setIsSaving(true);
    setFormError(null);

    try {
      if (editingMeal) {
        const res = await updateMeal(editingMeal.id, {
          name: cleanName,
          calories: calNum,
          protein: protNum,
          carbs: carbNum,
          fat: fatNum,
          quantity: qty,
          unitLabel,
          servingSize: `${qty} ${unitLabel}`,
        });
        if (!res.synced && res.error) {
          setFormError(res.error);
          return;
        }
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        resetForm();
        onClose();
        return;
      }

      let sharedFoodId: string | undefined;
      if (saveToSharedCatalog) {
        if (!user?.id) {
          setFormError('Sign in to save foods to the shared catalog.');
          return;
        }
        const sharedRes = await addSharedFood({
          name: cleanName,
          servingSize: `${qty} ${unitLabel}`,
          baseQuantity: qty,
          unitLabel,
          category: 'High Protein',
          calories: calNum,
          protein: protNum,
          carbs: carbNum,
          fat: fatNum,
          source: isAiEstimate ? 'ai_estimate' : 'user',
        });
        if (sharedRes.error) {
          setFormError(sharedRes.error);
          return;
        }
        sharedFoodId = sharedRes.food?.id;
      }

      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      addMeal({
        name: cleanName,
        calories: calNum,
        protein: protNum,
        carbs: carbNum,
        fat: fatNum,
        category: 'Lunch',
        quantity: qty,
        unitLabel,
        servingSize: `${qty} ${unitLabel}`,
        foodId: sharedFoodId,
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        date: targetDate || getLocalTodayDateStr(),
      });

      resetForm();
      setSearchQuery('');
      onClose();
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title={editingMeal ? 'Edit Meal' : 'Add Meal'}
      scrollable={true}
      variant="sky"
    >
      <View style={styles.container}>
        {formError ? (
          <View style={styles.errorBanner}>
            <Text style={styles.errorText}>{formError}</Text>
          </View>
        ) : null}

        {/* 1. Meal Name Input (Top — exact reference screenshot) */}
        <TextInput
          value={mealName}
          onChangeText={(t) => {
            setMealName(t);
            setFormError(null);
          }}
          placeholder="Meal name (e.g., Paneer Bhurji)"
          placeholderTextColor={skyColors.textTertiary}
          style={styles.nameInput}
        />

        {/* 2. 2x2 Macro Inputs Grid */}
        <View style={styles.macroGrid}>
          <View style={styles.macroRow}>
            <View style={styles.macroField}>
              <Text style={styles.fieldLabel}>Protein (g)</Text>
              <TextInput
                value={protein}
                onChangeText={setProtein}
                placeholder="0"
                placeholderTextColor={skyColors.textTertiary}
                keyboardType="decimal-pad"
                style={styles.fieldInput}
              />
            </View>
            <View style={styles.macroField}>
              <Text style={styles.fieldLabel}>Carbs (g)</Text>
              <TextInput
                value={carbs}
                onChangeText={setCarbs}
                placeholder="0"
                placeholderTextColor={skyColors.textTertiary}
                keyboardType="decimal-pad"
                style={styles.fieldInput}
              />
            </View>
          </View>

          <View style={styles.macroRow}>
            <View style={styles.macroField}>
              <Text style={styles.fieldLabel}>Fats (g)</Text>
              <TextInput
                value={fat}
                onChangeText={setFat}
                placeholder="0"
                placeholderTextColor={skyColors.textTertiary}
                keyboardType="decimal-pad"
                style={styles.fieldInput}
              />
            </View>
            <View style={styles.macroField}>
              <Text style={styles.fieldLabel}>Calories (kcal)</Text>
              <TextInput
                value={calories}
                onChangeText={setCalories}
                placeholder="0"
                placeholderTextColor={skyColors.textTertiary}
                keyboardType="number-pad"
                style={styles.fieldInput}
              />
            </View>
          </View>
        </View>

        {/* Quantity/unit scaler shows cleanly once a food is selected or edited */}
        {(baseNutrition || saveToSharedCatalog) && (
          <View style={styles.scaleRow}>
            <Text style={styles.scaleLabel}>Qty</Text>
            <TextInput
              value={quantityInput}
              onChangeText={handleQuantityChange}
              keyboardType="decimal-pad"
              style={styles.scaleInput}
            />
            <View style={styles.unitChipsWrap}>
              {COMMON_UNITS.slice(0, 5).map((u) => (
                <TouchableOpacity
                  key={u}
                  onPress={() => setUnitLabel(u)}
                  style={[styles.unitChip, unitLabel === u && styles.unitChipActive]}
                >
                  <Text style={[styles.unitChipText, unitLabel === u && styles.unitChipTextActive]}>
                    {u}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        )}

        {/* Optional AI estimate notice & shared-catalog toggle */}
        {isAiEstimate ? (
          <View style={styles.estimateBadge}>
            <Sparkles size={12} color={skyColors.primaryBlue} />
            <Text style={styles.estimateText}>AI Estimate — review or edit values before saving</Text>
          </View>
        ) : null}

        {!editingMeal && mealName.trim().length >= 2 && (
          <View style={styles.utilityRow}>
            <TouchableOpacity
              onPress={handleEstimateWithAi}
              disabled={isEstimatingAi}
              style={styles.utilityPill}
              activeOpacity={0.8}
            >
              {isEstimatingAi ? (
                <ActivityIndicator size="small" color={skyColors.primaryBlue} />
              ) : (
                <>
                  <Sparkles size={13} color={skyColors.primaryBlue} />
                  <Text style={styles.utilityText}>Estimate macros</Text>
                </>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => setSaveToSharedCatalog((v) => !v)}
              style={[styles.utilityPill, saveToSharedCatalog && styles.utilityPillActive]}
              activeOpacity={0.8}
            >
              <Globe size={13} color={saveToSharedCatalog ? '#FFFFFF' : skyColors.primaryBlue} />
              <Text style={[styles.utilityText, saveToSharedCatalog && { color: '#FFFFFF' }]}>
                Share to catalog
              </Text>
            </TouchableOpacity>
          </View>
        )}

        {/* 3. Full-Width Bright Blue Pill CTA */}
        <TouchableOpacity
          onPress={handleSaveMeal}
          disabled={isSaving}
          activeOpacity={0.86}
          style={styles.addBtn}
        >
          {isSaving ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <Text style={styles.addBtnText}>{editingMeal ? 'Save Changes' : 'Add Meal'}</Text>
          )}
        </TouchableOpacity>

        {/* 4. Search Preset Foods (Bottom — exact reference screenshot) */}
        {!editingMeal && (
          <>
            <View style={styles.searchWrap}>
              <Search size={17} color={skyColors.textTertiary} />
              <TextInput
                value={searchQuery}
                onChangeText={setSearchQuery}
                placeholder="Search preset foods..."
                placeholderTextColor={skyColors.textTertiary}
                style={styles.searchInput}
              />
              {isSearching ? <ActivityIndicator size="small" color={skyColors.primaryBlue} /> : null}
            </View>

            <Text style={styles.presetHeading}>Predefined foods</Text>

            {displayedPresets.length === 0 ? (
              <View style={styles.notFoundCard}>
                <Text style={styles.notFoundTitle}>No matching food found</Text>
                <Text style={styles.notFoundSub}>
                  Fill the form above and tap &ldquo;Share to catalog&rdquo; to add &ldquo;{searchQuery.trim()}&rdquo; for everyone.
                </Text>
                <TouchableOpacity
                  onPress={() => {
                    setMealName(searchQuery.trim());
                    setSaveToSharedCatalog(true);
                  }}
                  style={styles.notFoundBtn}
                >
                  <Text style={styles.notFoundBtnText}>Use &ldquo;{searchQuery.trim()}&rdquo; above</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <View style={styles.presetList}>
                {displayedPresets.map((item) => {
                  const isAdded = quickAddedId === item.id;
                  return (
                    <TouchableOpacity
                      key={item.id}
                      onPress={() => handleSelectFood(item)}
                      activeOpacity={0.82}
                      style={styles.presetCard}
                    >
                      <View style={{ flex: 1, gap: 2 }}>
                        <View style={styles.presetNameRow}>
                          <Text style={styles.presetName} numberOfLines={1}>
                            {item.name} ({item.serving_size || `${item.baseQuantity || 1} ${item.unitLabel || 'serving'}`})
                          </Text>
                          {item.isVerified === false ? (
                            <Text style={styles.communityTag}>Community</Text>
                          ) : (
                            <ShieldCheck size={12} color={skyColors.primaryBlue} />
                          )}
                        </View>
                        <Text style={styles.presetMeta}>
                          {Math.round(item.calories)} kcal · {item.protein}g P · {item.carbs}g C · {item.fat}g F
                        </Text>
                      </View>

                      <TouchableOpacity
                        onPress={() => handleQuickAdd(item)}
                        style={[styles.presetPlusBtn, isAdded && { backgroundColor: '#10B981' }]}
                        accessibilityRole="button"
                        accessibilityLabel={`Quick add ${item.name}`}
                      >
                        {isAdded ? (
                          <Check size={16} color="#FFFFFF" strokeWidth={2.6} />
                        ) : (
                          <Plus size={18} color={skyColors.primaryBlue} strokeWidth={2.4} />
                        )}
                      </TouchableOpacity>
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}
          </>
        )}
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  container: { gap: 12, paddingBottom: 20 },
  errorBanner: {
    backgroundColor: '#FFE4E9',
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: '#FDA4AF',
  },
  errorText: { fontFamily: skyFonts.medium, fontSize: 12.5, color: '#BE123C' },
  nameInput: {
    height: 48,
    borderRadius: 14,
    backgroundColor: '#F3F8FF',
    borderWidth: 1,
    borderColor: '#E2EEFC',
    paddingHorizontal: 14,
    fontFamily: skyFonts.regular,
    fontSize: 14.5,
    color: skyColors.textNavy,
  },
  macroGrid: { gap: 10 },
  macroRow: { flexDirection: 'row', gap: 10 },
  macroField: {
    flex: 1,
    backgroundColor: '#F3F8FF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2EEFC',
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  fieldLabel: {
    fontFamily: skyFonts.medium,
    fontSize: 11.5,
    color: skyColors.textSecondary,
    marginBottom: 2,
  },
  fieldInput: {
    fontFamily: skyFonts.bold,
    fontSize: 15,
    color: skyColors.textNavy,
    padding: 0,
  },
  scaleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  scaleLabel: { fontFamily: skyFonts.semiBold, fontSize: 12, color: skyColors.textSecondary },
  scaleInput: {
    width: 60,
    height: 34,
    borderRadius: 10,
    backgroundColor: '#F3F8FF',
    borderWidth: 1,
    borderColor: '#DCE7F5',
    textAlign: 'center',
    fontFamily: skyFonts.bold,
    fontSize: 13,
    color: skyColors.textNavy,
  },
  unitChipsWrap: { flexDirection: 'row', gap: 6, flexWrap: 'wrap', flex: 1 },
  unitChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: '#F3F8FF',
    borderWidth: 1,
    borderColor: '#E2EEFC',
  },
  unitChipActive: { backgroundColor: skyColors.primaryBlue, borderColor: skyColors.primaryBlue },
  unitChipText: { fontFamily: skyFonts.medium, fontSize: 11.5, color: skyColors.textSecondary },
  unitChipTextActive: { color: '#FFFFFF' },
  estimateBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#EBF4FE',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
  },
  estimateText: { fontFamily: skyFonts.medium, fontSize: 11.5, color: skyColors.primaryBlue },
  utilityRow: { flexDirection: 'row', gap: 8 },
  utilityPill: {
    flex: 1,
    height: 36,
    borderRadius: 999,
    backgroundColor: '#EBF4FE',
    borderWidth: 1,
    borderColor: '#CFE4FC',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  utilityPillActive: {
    backgroundColor: skyColors.primaryBlue,
    borderColor: skyColors.primaryBlue,
  },
  utilityText: { fontFamily: skyFonts.semiBold, fontSize: 12, color: skyColors.primaryBlue },
  addBtn: {
    height: 50,
    borderRadius: 999,
    backgroundColor: skyColors.primaryBlue,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
    shadowColor: skyColors.primaryBlue,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.24,
    shadowRadius: 12,
    elevation: 4,
  },
  addBtnText: { fontFamily: skyFonts.bold, fontSize: 15.5, color: '#FFFFFF' },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    height: 44,
    borderRadius: 999,
    backgroundColor: '#F3F8FF',
    borderWidth: 1,
    borderColor: '#E2EEFC',
    paddingHorizontal: 14,
    marginTop: 6,
  },
  searchInput: {
    flex: 1,
    fontFamily: skyFonts.regular,
    fontSize: 14,
    color: skyColors.textNavy,
    padding: 0,
  },
  presetHeading: {
    fontFamily: skyFonts.semiBold,
    fontSize: 13,
    color: skyColors.textSecondary,
    marginTop: 2,
  },
  presetList: { gap: 9 },
  presetCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#F6FAFF',
    borderRadius: 16,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: '#E6EFFA',
  },
  presetNameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  presetName: {
    fontFamily: skyFonts.bold,
    fontSize: 14,
    color: skyColors.textNavy,
    flexShrink: 1,
  },
  communityTag: {
    fontFamily: skyFonts.semiBold,
    fontSize: 9.5,
    color: '#B45309',
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 999,
  },
  presetMeta: {
    fontFamily: skyFonts.regular,
    fontSize: 12,
    color: skyColors.textSecondary,
  },
  presetPlusBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#EBF4FE',
    borderWidth: 1,
    borderColor: '#D4E8FD',
    alignItems: 'center',
    justifyContent: 'center',
  },
  notFoundCard: {
    backgroundColor: '#F6FAFF',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2EEFC',
    alignItems: 'center',
    gap: 6,
  },
  notFoundTitle: { fontFamily: skyFonts.bold, fontSize: 14, color: skyColors.textNavy },
  notFoundSub: {
    fontFamily: skyFonts.regular,
    fontSize: 12.5,
    color: skyColors.textSecondary,
    textAlign: 'center',
    lineHeight: 18,
  },
  notFoundBtn: {
    marginTop: 6,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: '#EBF4FE',
  },
  notFoundBtnText: { fontFamily: skyFonts.semiBold, fontSize: 12.5, color: skyColors.primaryBlue },
});
