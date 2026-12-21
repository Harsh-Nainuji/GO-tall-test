// ✓ Modal rules applied — GlassCard, ScrollView, 85% maxHeight, SlideInDown
import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  TextInput,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
} from 'react-native';
import { Search, Plus, Check, X, Sparkles, AlertCircle, Globe, ShieldCheck } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import BottomSheet from './ui/BottomSheet';
import SkeletonShimmer from './ui/SkeletonShimmer';
import { useAppStore, LoggedMeal } from '../lib/store';
import { formatMacro } from '../lib/growth-calc';
import { estimateMealMacros } from '../lib/gemini';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { colors } from '../lib/theme';
import { getLocalTodayDateStr } from '../lib/dates';

interface FoodLogModalProps {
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
  { id: 'p1', name: 'Greek Yogurt 0%', serving_size: '200g', category: 'High Protein', calories: 120, protein: 22, carbs: 8, fat: 0, calcium: 250, clinicalRationale: 'Casein & whey protein matrix for sustained skeletal repair' },
  { id: 'p2', name: 'Boiled Eggs (2)', serving_size: '2 large eggs', category: 'High Protein', calories: 156, protein: 13, carbs: 1, fat: 11, calcium: 50, clinicalRationale: 'Complete amino acid profile rich in leucine and choline' },
  { id: 'p3', name: 'Whole Milk', serving_size: '250ml', category: 'Bone Mineralization', calories: 152, protein: 8, carbs: 12, fat: 8, calcium: 300, clinicalRationale: 'High bioavailability calcium with vitamin D cofactor' },
  { id: 'p4', name: 'Paneer / Cottage Cheese', serving_size: '150g', category: 'Bedtime Anabolic', calories: 260, protein: 20, carbs: 4, fat: 18, calcium: 400, clinicalRationale: 'Slow-digesting micellar casein protects nocturnal growth pulse' },
  { id: 'p5', name: 'Chicken Breast', serving_size: '150g', category: 'High Protein', calories: 247, protein: 46, carbs: 0, fat: 5, calcium: 20, clinicalRationale: 'Lean structural protein essential for collagen type II synthesis' },
  { id: 'p6', name: 'Atlantic Salmon Fillet', serving_size: '150g', category: 'Bone Mineralization', calories: 280, protein: 34, carbs: 0, fat: 15, calcium: 15, vitaminD3: 600, clinicalRationale: 'High natural Vitamin D3 and Omega-3 for osteoblast activation' },
  { id: 'p7', name: 'Pumpkin Seeds (Pepitas)', serving_size: '30g', category: 'Growth Micronutrients', calories: 160, protein: 9, carbs: 4, fat: 13, zinc: 2.2, clinicalRationale: 'Dense zinc source supporting pediatric pituitary somatotropin' },
];

const MEAL_CATEGORIES: LoggedMeal['category'][] = ['Breakfast', 'Lunch', 'Dinner', 'Snack'];
const FOOD_CATEGORY_FILTERS = ['All', 'High Protein', 'Bone Mineralization', 'Bedtime Anabolic', 'Growth Micronutrients'];

export default function FoodLogModal({
  visible,
  onClose,
  initialFood,
  editingMeal,
  targetDate,
}: FoodLogModalProps) {
  const addMeal = useAppStore((state) => state.addMeal);
  const updateMeal = useAppStore((state) => state.updateMeal);
  const addSharedFood = useAppStore((state) => state.addSharedFood);
  const liveStoreMeals = useAppStore((state) => state.livePresetMeals);
  const fetchLiveContent = useAppStore((state) => state.fetchLiveContent);
  const user = useAppStore((state) => state.user);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState('All');
  const [isLoading, setIsLoading] = useState(false);
  const [quickAddedId, setQuickAddedId] = useState<string | null>(null);

  // Form values
  const [mealName, setMealName] = useState('');
  const [quantityInput, setQuantityInput] = useState('1');
  const [unitLabel, setUnitLabel] = useState('serving');
  const [baseNutrition, setBaseNutrition] = useState<{
    baseQty: number;
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
  } | null>(null);
  const [calories, setCalories] = useState('');
  const [protein, setProtein] = useState('');
  const [carbs, setCarbs] = useState('');
  const [fat, setFat] = useState('');
  const [category, setCategory] = useState<LoggedMeal['category']>('Breakfast');
  const [foodCategory, setFoodCategory] = useState('High Protein');

  // Missing-food / shared catalog & AI estimate state
  const [saveToSharedCatalog, setSaveToSharedCatalog] = useState(false);
  const [isAiEstimate, setIsAiEstimate] = useState(false);
  const [isEstimatingAi, setIsEstimatingAi] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Race-condition guard for async network requests
  const activeQueryId = useRef(0);
  const debounceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const resetForm = () => {
    setMealName('');
    setQuantityInput('1');
    setUnitLabel('serving');
    setBaseNutrition(null);
    setCalories('');
    setProtein('');
    setCarbs('');
    setFat('');
    setSaveToSharedCatalog(false);
    setIsAiEstimate(false);
    setFormError(null);
  };

  // 1. Silent sync / prefill on modal open
  useEffect(() => {
    if (visible) {
      fetchLiveContent().catch(() => {});
      setFormError(null);
      if (editingMeal) {
        setMealName(editingMeal.name);
        const qty = editingMeal.quantity || 1;
        setQuantityInput(String(qty));
        setUnitLabel(editingMeal.unitLabel || 'serving');
        setBaseNutrition({
          baseQty: qty,
          calories: Number(editingMeal.calories) || 0,
          protein: Number(editingMeal.protein) || 0,
          carbs: Number(editingMeal.carbs) || 0,
          fat: Number(editingMeal.fat) || 0,
        });
        setCalories(String(editingMeal.calories));
        setProtein(String(editingMeal.protein));
        setCarbs(String(editingMeal.carbs));
        setFat(String(editingMeal.fat));
        setCategory(editingMeal.category || 'Lunch');
        setSaveToSharedCatalog(false);
        setIsAiEstimate(false);
      } else if (initialFood) {
        handleSelectFood(initialFood);
      }
    } else {
      setSearchQuery('');
      setSelectedCategoryFilter('All');
      setQuickAddedId(null);
      resetForm();
    }
  }, [visible, initialFood, editingMeal]);

  // 2. Build unified in-memory candidate catalog (deduplicated)
  const masterCatalog: FoodItem[] = useMemo(() => {
    const list: FoodItem[] = [];
    const seenNames = new Set<string>();

    // Priority 1: live preset meals from Supabase/admin
    if (Array.isArray(liveStoreMeals)) {
      liveStoreMeals.forEach((m: any) => {
        const normName = String(m.name || '').trim().toLowerCase();
        if (normName && !seenNames.has(normName)) {
          seenNames.add(normName);
          list.push({
            id: String(m.id),
            name: String(m.name).trim(),
            serving_size: m.serving_size || m.servingSize || '100g',
            baseQuantity: Number(m.baseQuantity ?? m.base_quantity) || undefined,
            unitLabel: m.unitLabel || m.unit_label || undefined,
            category: m.category || 'High Protein',
            calories: Number(m.calories) || 0,
            protein: Number(m.protein) || 0,
            carbs: Number(m.carbs) || 0,
            fat: Number(m.fat) || 0,
            calcium: Number(m.calcium ?? 0),
            zinc: Number(m.zinc ?? 0),
            vitaminD3: Number(m.vitaminD3 ?? m.vitamin_d3 ?? 0),
            clinicalRationale: m.clinicalRationale || m.clinical_rationale || '',
            source: m.source || 'admin',
            isVerified: m.isVerified !== false && m.is_verified !== false,
          });
        }
      });
    }

    // Priority 2: default clinical presets for guaranteed fallback
    DEFAULT_PRESETS.forEach((p) => {
      const normName = p.name.trim().toLowerCase();
      if (!seenNames.has(normName)) {
        seenNames.add(normName);
        list.push(p);
      }
    });

    return list;
  }, [liveStoreMeals]);

  // 3. Smart weighted tokenized search + category filtering
  const [searchResults, setSearchResults] = useState<FoodItem[]>(masterCatalog);

  useEffect(() => {
    const queryTrimmed = searchQuery.trim().toLowerCase();
    const queryTokens = queryTrimmed.split(/\s+/).filter(Boolean);

    // Filter master catalog by active category first
    let pool = masterCatalog;
    if (selectedCategoryFilter !== 'All') {
      pool = pool.filter(
        (f) => (f.category || '').toLowerCase() === selectedCategoryFilter.toLowerCase()
      );
    }

    if (queryTokens.length === 0) {
      setSearchResults(pool);
      setIsLoading(false);
      return;
    }

    // Rank each food item with relevance score
    const scored: Array<{ item: FoodItem; score: number }> = [];

    pool.forEach((item) => {
      const nameLower = item.name.toLowerCase();
      const catLower = (item.category || '').toLowerCase();
      const ratLower = (item.clinicalRationale || '').toLowerCase();

      let score = 0;

      // Exact match gets highest score
      if (nameLower === queryTrimmed) {
        score += 1000;
      } else if (nameLower.startsWith(queryTrimmed)) {
        // Starts with prefix
        score += 500;
      }

      // Check tokens
      let allTokensMatch = true;
      queryTokens.forEach((token) => {
        if (nameLower.includes(token)) {
          score += 150;
          if (nameLower.startsWith(token)) score += 50;
        } else if (catLower.includes(token)) {
          score += 80;
        } else if (ratLower.includes(token)) {
          score += 40;
        } else {
          allTokensMatch = false;
        }
      });

      if (allTokensMatch) {
        score += 200;
      }

      if (score > 0) {
        scored.push({ item, score });
      }
    });

    // Sort descending by relevance score
    scored.sort((a, b) => b.score - a.score);
    const inMemoryMatches = scored.map((s) => s.item);

    setSearchResults(inMemoryMatches);

    // 4. Parallel race-condition safe Supabase query for large server datasets
    if (debounceTimer.current) clearTimeout(debounceTimer.current);

    if (isSupabaseConfigured() && inMemoryMatches.length < 5) {
      activeQueryId.current += 1;
      const myQueryId = activeQueryId.current;
      setIsLoading(true);

      debounceTimer.current = setTimeout(async () => {
        try {
          const { data, error } = await supabase
            .from('meals')
            .select('*')
            .is('user_id', null)
            .eq('active', true)
            .ilike('name', `%${queryTrimmed}%`)
            .limit(20);

          // Discard if user continued typing (new query dispatched)
          if (myQueryId !== activeQueryId.current) return;

          if (!error && data && data.length > 0) {
            const mappedDb = data.map((m: any) => ({
              id: String(m.id),
              name: String(m.name).trim(),
              serving_size: m.serving_size || '100g',
              baseQuantity: Number(m.base_quantity) || undefined,
              unitLabel: m.unit_label || undefined,
              category: m.category || 'High Protein',
              calories: Number(m.calories) || 0,
              protein: Number(m.protein) || 0,
              carbs: Number(m.carbs) || 0,
              fat: Number(m.fat) || 0,
              calcium: Number(m.calcium ?? 0),
              zinc: Number(m.zinc ?? 0),
              vitaminD3: Number(m.vitamin_d3 ?? 0),
              clinicalRationale: m.clinical_rationale || '',
              source: m.source || 'admin',
              isVerified: m.is_verified !== false,
            }));

            // Merge unique matches with in-memory matches
            const combinedMap = new Map<string, FoodItem>();
            inMemoryMatches.forEach((f) => combinedMap.set(f.name.toLowerCase(), f));
            mappedDb.forEach((f: FoodItem) => {
              if (!combinedMap.has(f.name.toLowerCase())) {
                combinedMap.set(f.name.toLowerCase(), f);
              }
            });

            setSearchResults(Array.from(combinedMap.values()));
          }
        } catch {
          // Graceful fallback to in-memory matches
        } finally {
          if (myQueryId === activeQueryId.current) {
            setIsLoading(false);
          }
        }
      }, 150);
    } else {
      setIsLoading(false);
    }

    return () => {
      if (debounceTimer.current) clearTimeout(debounceTimer.current);
    };
  }, [searchQuery, selectedCategoryFilter, masterCatalog]);

  // Autofill form when an item is tapped for quantity & unit customization
  const handleSelectFood = (item: FoodItem) => {
    Haptics.selectionAsync().catch(() => {});
    const basis = parseServingBasis(item.serving_size, item.baseQuantity, item.unitLabel);
    setMealName(item.name);
    setQuantityInput(String(basis.baseQty));
    setUnitLabel(basis.unitLabel);
    setFoodCategory(item.category || 'High Protein');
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

  // Scale macros proportionally when user edits quantity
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

  // 1-Tap Quick Add: logs immediately with food's default serving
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
      category,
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
    }, 450);
  };

  const handleEstimateWithAi = async () => {
    const queryName = mealName.trim();
    if (!queryName || isEstimatingAi) return;
    Haptics.selectionAsync().catch(() => {});
    setFormError(null);
    setIsEstimatingAi(true);
    try {
      const est = await estimateMealMacros(queryName);
      setQuantityInput(String(est.baseQuantity));
      setUnitLabel(est.unitLabel);
      setFoodCategory(est.category);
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
    if (!cleanName || isSaving) return;

    const qty = Math.max(0.01, parseFloat(quantityInput) || 1);
    const calNum = Math.round(Number(calories) || 0);
    const protNum = Math.round((Number(protein) || 0) * 10) / 10;
    const carbNum = Math.round((Number(carbs) || 0) * 10) / 10;
    const fatNum = Math.round((Number(fat) || 0) * 10) / 10;

    if (calNum < 0 || protNum < 0 || carbNum < 0 || fatNum < 0) {
      setFormError('Nutritional values cannot be negative.');
      return;
    }

    setIsSaving(true);
    setFormError(null);

    try {
      // Edit existing personal food log entry (without duplicating)
      if (editingMeal) {
        const res = await updateMeal(editingMeal.id, {
          name: cleanName,
          calories: calNum,
          protein: protNum,
          carbs: carbNum,
          fat: fatNum,
          category,
          quantity: qty,
          unitLabel,
          servingSize: `${qty} ${unitLabel}`,
        });
        if (!res.synced && res.error) {
          setFormError(res.error);
          setIsSaving(false);
          return;
        }
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        resetForm();
        onClose();
        return;
      }

      // Optionally save new missing food to shared catalog first
      let sharedFoodId: string | undefined;
      if (saveToSharedCatalog) {
        if (!user?.id) {
          setFormError('Sign in to contribute foods to the shared database, or uncheck Shared Catalog.');
          setIsSaving(false);
          return;
        }
        const sharedRes = await addSharedFood({
          name: cleanName,
          servingSize: `${qty} ${unitLabel}`,
          baseQuantity: qty,
          unitLabel,
          category: foodCategory,
          calories: calNum,
          protein: protNum,
          carbs: carbNum,
          fat: fatNum,
          source: isAiEstimate ? 'ai_estimate' : 'user',
        });
        if (sharedRes.error) {
          setFormError(sharedRes.error);
          setIsSaving(false);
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
        category,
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

  const handleCreateCustomFromQuery = () => {
    const clean = searchQuery.trim();
    if (!clean) return;
    Haptics.selectionAsync().catch(() => {});
    setMealName(clean);
    setQuantityInput('1');
    setUnitLabel('serving');
    setBaseNutrition(null);
    setCalories('');
    setProtein('');
    setCarbs('');
    setFat('');
    setSaveToSharedCatalog(true);
    setIsAiEstimate(false);
    setSearchQuery('');
  };

  return (
    <BottomSheet
      visible={visible}
      variant="sky"
      onClose={onClose}
      title={editingMeal ? 'Edit Logged Meal' : 'Add Meal'}
      scrollable={true}
    >
      <View style={styles.scrollContent}>
          {!editingMeal && (
          <>
          {/* Synchronized Live Search Bar */}
          <View style={styles.searchBox}>
            <Search size={16} color={colors.blue600} />
            <TextInput
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder="Search foods (e.g. spring rolls, milk, rice)..."
              placeholderTextColor={colors.slate400}
              style={styles.searchInput}
              autoCapitalize="none"
              autoCorrect={false}
            />
            {searchQuery.length > 0 && (
              <TouchableOpacity
                onPress={() => setSearchQuery('')}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <X size={16} color={colors.slate400} />
              </TouchableOpacity>
            )}
            {isLoading && <ActivityIndicator size="small" color={colors.blue600} />}
          </View>

          {/* Category Filter Chips */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.filterChipRow}
          >
            {FOOD_CATEGORY_FILTERS.map((cat) => {
              const isActive = selectedCategoryFilter === cat;
              return (
                <TouchableOpacity
                  key={cat}
                  onPress={() => {
                    Haptics.selectionAsync().catch(() => {});
                    setSelectedCategoryFilter(cat);
                  }}
                  style={[
                    styles.filterChip,
                    isActive && styles.filterChipActive,
                  ]}
                  activeOpacity={0.7}
                >
                  <Text
                    style={[
                      styles.filterChipText,
                      isActive && styles.filterChipTextActive,
                    ]}
                  >
                    {cat}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          {/* Suggested / Search Results Header */}
          <View style={styles.resultsHeaderRow}>
            <Text style={styles.sectionLabel}>
              {searchQuery.trim()
                ? `Results for "${searchQuery}" (${searchResults.length})`
                : selectedCategoryFilter !== 'All'
                ? `${selectedCategoryFilter} Foods (${searchResults.length})`
                : `Shared Food Catalog (${searchResults.length})`}
            </Text>
            <Text style={styles.resultsHeaderHint}>Tap to set qty • Tap + to quick log</Text>
          </View>

          {/* Results List */}
          {isLoading && searchResults.length === 0 ? (
            <View style={styles.skeletonList}>
              <SkeletonShimmer height={58} borderRadius={16} />
              <SkeletonShimmer height={58} borderRadius={16} />
              <SkeletonShimmer height={58} borderRadius={16} />
            </View>
          ) : searchResults.length > 0 ? (
            <View style={styles.resultsList}>
              {searchResults.slice(0, 15).map((item) => {
                const isQuickAdded = quickAddedId === item.id;
                return (
                  <TouchableOpacity
                    key={item.id}
                    onPress={() => handleSelectFood(item)}
                    style={[
                      styles.foodRow,
                      mealName === item.name && styles.foodRowSelected,
                    ]}
                    activeOpacity={0.7}
                  >
                    <View style={styles.foodInfo}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <Text style={styles.foodName} numberOfLines={1}>
                          {item.name}
                        </Text>
                        {item.isVerified === false && (
                          <View style={styles.communityTag}>
                            <Text style={styles.communityTagText}>
                              {item.source === 'ai_estimate' ? 'AI Est.' : 'Community'}
                            </Text>
                          </View>
                        )}
                      </View>
                      <View style={styles.foodSubtitleRow}>
                        {item.category && (
                          <View style={styles.catBadgePill}>
                            <Text style={styles.catBadgeText}>{item.category}</Text>
                          </View>
                        )}
                        <Text style={styles.foodServing} numberOfLines={1}>
                          {item.serving_size || '100g'}
                          {item.calcium ? ` • ${item.calcium}mg Ca` : ''}
                          {item.zinc ? ` • ${item.zinc}mg Zn` : ''}
                        </Text>
                      </View>
                      {item.clinicalRationale ? (
                        <Text style={styles.rationaleSnippet} numberOfLines={1}>
                          ✨ {item.clinicalRationale}
                        </Text>
                      ) : null}
                    </View>

                    <View style={styles.foodRightCol}>
                      <View style={styles.foodMacros}>
                        <Text style={styles.foodCalories}>{formatMacro(item.calories, 0)} kcal</Text>
                        <Text style={styles.foodProtein}>{formatMacro(item.protein)}g P</Text>
                      </View>

                      <TouchableOpacity
                        onPress={(e) => {
                          e.stopPropagation();
                          handleQuickAdd(item);
                        }}
                        style={[
                          styles.plusIconWrap,
                          isQuickAdded && styles.plusIconWrapSuccess,
                        ]}
                        activeOpacity={0.8}
                        accessibilityLabel={`Quick add ${item.name}`}
                      >
                        {isQuickAdded ? (
                          <Check size={14} color="#FFFFFF" strokeWidth={3} />
                        ) : (
                          <Plus size={14} color={colors.blue600} strokeWidth={2.5} />
                        )}
                      </TouchableOpacity>
                    </View>
                  </TouchableOpacity>
                );
              })}

              {searchQuery.trim().length >= 2 && (
                <TouchableOpacity
                  onPress={handleCreateCustomFromQuery}
                  style={styles.inlineMissingBtn}
                  activeOpacity={0.75}
                >
                  <Plus size={13} color="#2563EB" />
                  <Text style={styles.inlineMissingBtnText}>
                    Food not listed? Add &ldquo;{searchQuery.trim()}&rdquo; as a new food
                  </Text>
                </TouchableOpacity>
              )}
            </View>
          ) : (
            <View style={styles.emptyContainer}>
              <AlertCircle size={22} color={colors.slate400} />
              <Text style={styles.emptyText}>
                Food not found matching &ldquo;{searchQuery}&rdquo;.
              </Text>
              <TouchableOpacity
                onPress={handleCreateCustomFromQuery}
                style={styles.customAddBtn}
                activeOpacity={0.7}
              >
                <Plus size={14} color="#2563EB" />
                <Text style={styles.customAddBtnText}>
                  Food not found? Add &ldquo;{searchQuery}&rdquo;
                </Text>
              </TouchableOpacity>
            </View>
          )}
          </>
          )}

          {/* Custom / Quantity Edit / Log Section */}
          <View style={styles.formCard}>
            <View style={styles.formHeaderRow}>
              <Text style={styles.formTitle}>
                {editingMeal ? 'Update Food Entry' : mealName ? 'Quantity & Nutrition Details' : 'Add or Log Food'}
              </Text>
              {mealName.trim().length >= 2 && !editingMeal && (
                <TouchableOpacity
                  onPress={handleEstimateWithAi}
                  disabled={isEstimatingAi}
                  style={styles.aiEstimateBtn}
                  activeOpacity={0.75}
                >
                  {isEstimatingAi ? (
                    <ActivityIndicator size="small" color="#7C3AED" />
                  ) : (
                    <Sparkles size={13} color="#7C3AED" />
                  )}
                  <Text style={styles.aiEstimateBtnText}>
                    {isEstimatingAi ? 'Estimating...' : 'Estimate with AI'}
                  </Text>
                </TouchableOpacity>
              )}
            </View>

            {isAiEstimate && (
              <View style={styles.aiEstimateNotice}>
                <Sparkles size={13} color="#B45309" />
                <Text style={styles.aiEstimateNoticeText}>
                  AI Estimate — Please review and edit values before saving.
                </Text>
              </View>
            )}

            {formError && (
              <View style={styles.formErrorBox}>
                <AlertCircle size={14} color="#DC2626" />
                <Text style={styles.formErrorText}>{formError}</Text>
              </View>
            )}

            {/* Food Name */}
            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>FOOD NAME</Text>
              <TextInput
                value={mealName}
                onChangeText={setMealName}
                placeholder="e.g. Spring Rolls, Boiled Eggs, Whole Milk"
                placeholderTextColor={colors.slate400}
                style={styles.input}
              />
            </View>

            {/* Quantity & Serving Unit Row */}
            <View style={styles.qtyUnitRow}>
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={styles.fieldLabel}>QUANTITY</Text>
                <TextInput
                  value={quantityInput}
                  onChangeText={handleQuantityChange}
                  keyboardType="decimal-pad"
                  placeholder="1"
                  placeholderTextColor={colors.slate400}
                  style={styles.input}
                />
              </View>
              <View style={{ flex: 1.3, gap: 4 }}>
                <Text style={styles.fieldLabel}>SERVING UNIT</Text>
                <TextInput
                  value={unitLabel}
                  onChangeText={setUnitLabel}
                  placeholder="roll, g, ml, bowl"
                  placeholderTextColor={colors.slate400}
                  style={styles.input}
                />
              </View>
            </View>

            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
              {COMMON_UNITS.map((u) => (
                <TouchableOpacity
                  key={u}
                  onPress={() => {
                    Haptics.selectionAsync().catch(() => {});
                    setUnitLabel(u);
                  }}
                  style={[styles.unitChip, unitLabel === u && styles.unitChipActive]}
                >
                  <Text style={[styles.unitChipText, unitLabel === u && styles.unitChipTextActive]}>{u}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            {/* Meal Time Selector */}
            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>MEAL SLOT</Text>
              <View style={styles.categoryRow}>
                {MEAL_CATEGORIES.map((cat) => (
                  <TouchableOpacity
                    key={cat}
                    onPress={() => {
                      Haptics.selectionAsync().catch(() => {});
                      setCategory(cat);
                    }}
                    style={[
                      styles.categoryPill,
                      category === cat && styles.categoryPillActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.categoryPillText,
                        category === cat && styles.categoryPillTextActive,
                      ]}
                    >
                      {cat}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            {/* Nutrients Grid */}
            <View style={styles.nutrientsGrid}>
              <View style={styles.nutrientField}>
                <Text style={styles.fieldLabel}>CALORIES</Text>
                <TextInput
                  value={calories}
                  onChangeText={setCalories}
                  keyboardType="numeric"
                  placeholder="0"
                  placeholderTextColor={colors.slate400}
                  style={styles.nutrientInput}
                />
              </View>

              <View style={styles.nutrientField}>
                <Text style={styles.fieldLabel}>PROTEIN (G)</Text>
                <TextInput
                  value={protein}
                  onChangeText={setProtein}
                  keyboardType="numeric"
                  placeholder="0"
                  placeholderTextColor={colors.slate400}
                  style={styles.nutrientInput}
                />
              </View>

              <View style={styles.nutrientField}>
                <Text style={styles.fieldLabel}>CARBS (G)</Text>
                <TextInput
                  value={carbs}
                  onChangeText={setCarbs}
                  keyboardType="numeric"
                  placeholder="0"
                  placeholderTextColor={colors.slate400}
                  style={styles.nutrientInput}
                />
              </View>

              <View style={styles.nutrientField}>
                <Text style={styles.fieldLabel}>FAT (G)</Text>
                <TextInput
                  value={fat}
                  onChangeText={setFat}
                  keyboardType="numeric"
                  placeholder="0"
                  placeholderTextColor={colors.slate400}
                  style={styles.nutrientInput}
                />
              </View>
            </View>

            {/* Shared Catalog Opt-In (when adding new/custom food) */}
            {!editingMeal && (
              <TouchableOpacity
                onPress={() => {
                  Haptics.selectionAsync().catch(() => {});
                  setSaveToSharedCatalog(!saveToSharedCatalog);
                }}
                style={[styles.sharedToggleRow, saveToSharedCatalog && styles.sharedToggleRowActive]}
                activeOpacity={0.8}
              >
                <Globe size={15} color={saveToSharedCatalog ? '#0284C7' : '#64748B'} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.sharedToggleTitle}>
                    Save to Shared Food Database
                  </Text>
                  <Text style={styles.sharedToggleSub}>
                    Makes this food searchable for all Tallgrame users
                  </Text>
                </View>
                <View style={[styles.sharedCheck, saveToSharedCatalog && styles.sharedCheckActive]}>
                  {saveToSharedCatalog && <Check size={12} color="#FFFFFF" strokeWidth={3} />}
                </View>
              </TouchableOpacity>
            )}

            {/* Save Button */}
            <TouchableOpacity
              onPress={handleSaveMeal}
              disabled={!mealName.trim() || isSaving}
              style={[
                styles.saveButton,
                (!mealName.trim() || isSaving) && styles.saveButtonDisabled,
              ]}
              activeOpacity={0.8}
            >
              {isSaving ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Check size={16} color="#FFFFFF" strokeWidth={2.5} />
              )}
              <Text style={styles.saveButtonText}>
                {editingMeal
                  ? `Update "${mealName}"`
                  : mealName
                  ? `Log ${quantityInput || '1'} ${unitLabel} "${mealName}"`
                  : 'Save Food Entry'}
              </Text>
            </TouchableOpacity>
          </View>
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  keyboardContainer: {
    minHeight: 480,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingBottom: 28,
    gap: 10,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 10,
    shadowColor: '#2563EB',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 6,
    elevation: 2,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: colors.slate900,
    fontWeight: '500',
    padding: 0,
  },
  filterChipRow: {
    flexDirection: 'row',
    gap: 8,
    paddingVertical: 2,
  },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  filterChipActive: {
    backgroundColor: '#EFF6FF',
    borderColor: '#93C5FD',
  },
  filterChipText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748B',
  },
  filterChipTextActive: {
    color: '#2563EB',
  },
  resultsHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    marginTop: 4,
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: colors.slate600,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  resultsHeaderHint: {
    fontSize: 10,
    color: '#94A3B8',
    fontWeight: '500',
  },
  skeletonList: {
    gap: 10,
  },
  resultsList: {
    gap: 10,
  },
  foodRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 18,
    paddingHorizontal: 16,
    paddingVertical: 14,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
  },
  foodRowSelected: {
    borderColor: '#2563EB',
    backgroundColor: '#F0F9FF',
  },
  foodInfo: {
    flex: 1,
    gap: 4,
  },
  foodName: {
    fontSize: 15.5,
    fontWeight: '700',
    color: '#0F172A',
    letterSpacing: -0.2,
  },
  foodSubtitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'nowrap',
    marginTop: 2,
  },
  catBadgePill: {
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 8,
    borderWidth: 0.5,
    borderColor: '#BFDBFE',
  },
  catBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#2563EB',
  },
  foodServing: {
    fontSize: 12,
    color: '#64748B',
    fontWeight: '600',
    flexShrink: 1,
  },
  rationaleSnippet: {
    fontSize: 11,
    color: '#0284C7',
    fontWeight: '600',
    marginTop: 3,
  },
  foodRightCol: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginLeft: 12,
  },
  foodMacros: {
    alignItems: 'flex-end',
    minWidth: 56,
  },
  foodCalories: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0F172A',
  },
  foodProtein: {
    fontSize: 12,
    fontWeight: '700',
    color: '#2563EB',
    marginTop: 2,
  },
  plusIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  plusIconWrapSuccess: {
    backgroundColor: '#10B981',
    borderColor: '#059669',
  },
  emptyContainer: {
    alignItems: 'center',
    paddingVertical: 18,
    gap: 8,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  emptyText: {
    fontSize: 13,
    color: colors.slate600,
    textAlign: 'center',
  },
  customAddBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  customAddBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#2563EB',
  },
  formCard: {
    backgroundColor: 'rgba(255, 255, 255, 0.95)',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 20,
    padding: 16,
    gap: 12,
    marginTop: 8,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
  },
  formHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
  },
  formTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: colors.slate900,
  },
  formSubtitle: {
    fontSize: 11,
    color: '#64748B',
    fontWeight: '500',
  },
  fieldGroup: {
    gap: 4,
  },
  fieldLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: colors.slate600,
    letterSpacing: 0.5,
  },
  input: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 14,
    color: colors.slate900,
    fontWeight: '500',
  },
  categoryRow: {
    flexDirection: 'row',
    gap: 6,
  },
  categoryPill: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  categoryPillActive: {
    backgroundColor: colors.blue600,
    borderColor: colors.blue600,
  },
  categoryPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.slate600,
  },
  categoryPillTextActive: {
    color: '#FFFFFF',
  },
  nutrientsGrid: {
    flexDirection: 'row',
    gap: 8,
  },
  nutrientField: {
    flex: 1,
    gap: 4,
  },
  nutrientInput: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 8,
    fontSize: 14,
    fontWeight: '700',
    color: colors.slate900,
    textAlign: 'center',
  },
  saveButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.blue600,
    borderRadius: 16,
    paddingVertical: 12,
    marginTop: 4,
  },
  saveButtonDisabled: {
    backgroundColor: colors.slate400,
  },
  saveButtonText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  communityTag: {
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 6,
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  communityTagText: {
    fontSize: 9,
    fontWeight: '700',
    color: '#B45309',
  },
  inlineMissingBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#93C5FD',
    backgroundColor: '#EFF6FF',
    marginTop: 4,
  },
  inlineMissingBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#2563EB',
  },
  aiEstimateBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
    backgroundColor: '#F5F3FF',
    borderWidth: 1,
    borderColor: '#DDD6FE',
  },
  aiEstimateBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#7C3AED',
  },
  aiEstimateNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  aiEstimateNoticeText: {
    flex: 1,
    fontSize: 11,
    fontWeight: '600',
    color: '#B45309',
  },
  formErrorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  formErrorText: {
    flex: 1,
    fontSize: 11,
    fontWeight: '600',
    color: '#DC2626',
  },
  qtyUnitRow: {
    flexDirection: 'row',
    gap: 8,
  },
  unitChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  unitChipActive: {
    backgroundColor: '#EFF6FF',
    borderColor: '#2563EB',
  },
  unitChipText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#475569',
  },
  unitChipTextActive: {
    color: '#2563EB',
    fontWeight: '700',
  },
  sharedToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 10,
    borderRadius: 12,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  sharedToggleRowActive: {
    backgroundColor: '#F0F9FF',
    borderColor: '#7DD3FC',
  },
  sharedToggleTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0F172A',
  },
  sharedToggleSub: {
    fontSize: 10.5,
    color: '#64748B',
  },
  sharedCheck: {
    width: 20,
    height: 20,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
  },
  sharedCheckActive: {
    backgroundColor: '#0284C7',
    borderColor: '#0284C7',
  },
});
