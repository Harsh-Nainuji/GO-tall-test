import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import Animated, { FadeInUp, useReducedMotion } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { ArrowLeft, ArrowRight, Share2, Volume2, VolumeX } from 'lucide-react-native';

import { useAppStore } from '../../lib/store';
import { queryGeminiAdvisor } from '../../lib/gemini';
import { getAdvisorPersona } from '../../lib/advisorPersona';
import { speakText, stopSpeech } from '../../lib/tts';
import { isSupabaseConfigured, supabase } from '../../lib/supabase';
import { useSafeLayout } from '../../hooks/useSafeLayout';
import { choreography, haptics } from '../../lib/animations';
import { skyColors, skyFonts } from '../../lib/theme';
import SkyRadialGlow from '../sky/SkyRadialGlow';
import { SparkleCoachIcon } from '../sky/TallgramIcons';

const DEFAULT_PROMPTS = [
  'How tall will I be?',
  'What stretches help posture?',
  'How does sleep affect growth?',
  'What nutrients support bone health?',
];

export interface AICoachScreenProps {
  showBackButton?: boolean;
  isTabScreen?: boolean;
}

function SendPlaneIcon({ color = '#FFFFFF' }: { color?: string }) {
  return (
    <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
      <Path
        d="M22 2 11 13"
        stroke={color}
        strokeWidth={2.4}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path
        d="M22 2 15 22 11 13 2 9z"
        stroke={color}
        strokeWidth={2.4}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export default function AICoachScreen({
  showBackButton = false,
  isTabScreen = false,
}: AICoachScreenProps) {
  const router = useRouter();
  const safeLayout = useSafeLayout();
  const reduceMotion = useReducedMotion();
  const scrollRef = useRef<any>(null);

  const quizData = useAppStore((s) => s.quizData);
  const chatMessages = useAppStore((s) => s.chatMessages);
  const addChatMessage = useAppStore((s) => s.addChatMessage);
  const getAiQuota = useAppStore((s) => s.getAiQuota);
  const incrementAiQuestionsUsed = useAppStore((s) => s.incrementAiQuestionsUsed);
  const subscriptionTier = useAppStore((s) => s.subscriptionTier) || 'Free Starter';

  const persona = getAdvisorPersona(quizData?.gender);
  const firstName = persona.name.replace(/^Dr\.\s*/i, '');
  const quota = getAiQuota();
  const isUnlimited = quota.remaining === 9999 || quota.limit === -1;
  const usedCount = Math.max(0, Number(quota.used) || 0);
  const limitCount = isUnlimited ? -1 : Math.max(1, Number(quota.limit) || 5);

  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [promptChips, setPromptChips] = useState<string[]>(DEFAULT_PROMPTS);

  useEffect(() => {
    let active = true;
    (async () => {
      if (!isSupabaseConfigured()) return;
      try {
        const { data } = await supabase
          .from('ai_prompt_chips')
          .select('prompt, label, sort_order')
          .eq('active', true)
          .order('sort_order', { ascending: true });
        if (active && Array.isArray(data) && data.length > 0) {
          const live = data
            .map((row: any) => String(row.prompt || row.label || '').trim())
            .filter(Boolean);
          if (live.length > 0) setPromptChips(live.slice(0, 6));
        }
      } catch {
        // Fallback silently to DEFAULT_PROMPTS matching ai-coach.html
      }
    })();
    return () => {
      active = false;
      stopSpeech();
    };
  }, []);

  const handleSend = async (overrideText?: string) => {
    const query = (overrideText ?? input).trim();
    if (!query || sending) return;

    if (quota.isExhausted) {
      haptics.warning();
      addChatMessage({
        role: 'assistant',
        text: `Daily AI quota reached (${usedCount}/${limitCount} used on ${subscriptionTier}). Resets in ${quota.resetCountdown || 'a few hours'}. Upgrade your plan for more daily questions.`,
        citation: 'Server Quota Enforced',
      });
      return;
    }

    haptics.ctaPress();
    setInput('');
    setSending(true);

    addChatMessage({ role: 'user', text: query });
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 80);

    try {
      const res = await queryGeminiAdvisor(query, {
        age: quizData?.age,
        gender: quizData?.gender || undefined,
        currentHeight: quizData?.currentHeight,
        growthRate: quizData?.growthRate,
      });

      if (res?.text) {
        incrementAiQuestionsUsed();
        addChatMessage({
          role: 'assistant',
          text: res.text,
          citation: res.citation || 'Tallgrame Clinical AI',
        });
      } else {
        addChatMessage({
          role: 'assistant',
          text:
            typeof res?.error === 'string' && res.error
              ? res.error
              : 'Could not reach the AI Coach endpoint right now. Please try again shortly.',
          citation: 'Connection Notice',
        });
      }
    } catch {
      addChatMessage({
        role: 'assistant',
        text: 'Could not reach the AI Coach endpoint right now. Please check your connection and try again.',
        citation: 'Connection Notice',
      });
    } finally {
      setSending(false);
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 120);
    }
  };

  const handleSpeak = (id: string, text: string) => {
    haptics.selection();
    if (speakingId === id) {
      stopSpeech();
      setSpeakingId(null);
      return;
    }
    setSpeakingId(id);
    speakText(text, { onDone: () => setSpeakingId(null) });
  };

  const bottomClearance = isTabScreen
    ? safeLayout.dockBottom + safeLayout.dockHeight + 14
    : safeLayout.sheetBottomPadding;

  return (
    <View style={styles.root}>
      <StatusBar style="dark" />
      <SkyRadialGlow opacity={0.12} heightRatio={0.55} />

      <SafeAreaView edges={['top', 'left', 'right']} style={styles.safe}>
        {/* Top Bar — exact ai-coach.html (spacer + centered title + dynamic quota pill) */}
        <Animated.View
          entering={reduceMotion ? undefined : choreography.header()}
          style={[styles.topBar, { paddingHorizontal: safeLayout.horizontalPadding }]}
        >
          <View style={styles.leftSlot}>
            {showBackButton ? (
              <TouchableOpacity
                onPress={() => {
                  haptics.selection();
                  router.back();
                }}
                style={styles.backBtn}
                accessibilityRole="button"
                accessibilityLabel="Back"
              >
                <ArrowLeft size={18} color={skyColors.textNavy} strokeWidth={2.4} />
              </TouchableOpacity>
            ) : null}
          </View>

          <Text style={styles.title}>AI Coach</Text>

          <TouchableOpacity
            onPress={() => {
              haptics.selection();
              router.push('/membership');
            }}
            style={styles.quotaPill}
            accessibilityRole="button"
            accessibilityLabel="View AI chat quota and plans"
          >
            <Text style={styles.quotaText}>
              {isUnlimited ? 'Unlimited' : `${quota.remaining} left`}
            </Text>
          </TouchableOpacity>
        </Animated.View>

        <KeyboardAvoidingView
          style={{ flex: 1, minWidth: 0 }}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <ScrollView
            ref={scrollRef}
            contentContainerStyle={[
              styles.scrollContent,
              { paddingHorizontal: safeLayout.horizontalPadding },
            ]}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {chatMessages.length === 0 ? (
              <Animated.View
                entering={reduceMotion ? undefined : choreography.hero()}
                style={styles.emptyState}
              >
                {/* 64x64 rounded-square sparkle badge — exact ai-coach.html */}
                <View style={styles.sparkleBadge}>
                  <SparkleCoachIcon size={30} color={skyColors.primaryBlue} />
                </View>

                <Text style={styles.heroHeading}>Meet {firstName}, your height coach.</Text>
                <Text style={styles.heroSub}>
                  Ask me anything about height, growth, or your journey!
                </Text>

                {/* Live Dynamic Plan Quota Summary */}
                <TouchableOpacity
                  onPress={() => {
                    haptics.selection();
                    router.push('/membership');
                  }}
                  style={styles.planUsagePill}
                  activeOpacity={0.82}
                >
                  <Text style={styles.planUsageText}>
                    {isUnlimited
                      ? `${subscriptionTier} • Unlimited chats`
                      : `${subscriptionTier} • ${usedCount}/${limitCount} used today`}
                  </Text>
                </TouchableOpacity>

                {/* 4 Predefined Quick-Chat Questions with right-arrow → — exact ai-coach.html */}
                <View style={styles.promptList}>
                  {promptChips.map((prompt, idx) => (
                    <Animated.View
                      key={prompt}
                      entering={reduceMotion ? undefined : choreography.card(idx)}
                      style={{ width: '100%' }}
                    >
                      <TouchableOpacity
                        activeOpacity={0.82}
                        onPress={() => handleSend(prompt)}
                        style={styles.promptBtn}
                        accessibilityRole="button"
                      >
                        <Text style={styles.promptText}>{prompt}</Text>
                        <ArrowRight size={16} color={skyColors.primaryBlue} strokeWidth={2.4} />
                      </TouchableOpacity>
                    </Animated.View>
                  ))}
                </View>

                <Text style={styles.coachNote}>Educational guidance • Not medical advice</Text>
              </Animated.View>
            ) : (
              <View style={styles.thread}>
                {/* Subtle compact usage chip at top of active conversation */}
                <TouchableOpacity
                  onPress={() => router.push('/membership')}
                  style={[styles.planUsagePill, { alignSelf: 'center', marginBottom: 4 }]}
                >
                  <Text style={styles.planUsageText}>
                    {isUnlimited
                      ? `${subscriptionTier} • Unlimited chats`
                      : `${subscriptionTier} • ${usedCount}/${limitCount} used • ${quota.remaining} left`}
                  </Text>
                </TouchableOpacity>

                {chatMessages.map((msg) => {
                  const isUser = msg.role === 'user';
                  return (
                    <Animated.View
                      key={msg.id}
                      entering={reduceMotion ? undefined : FadeInUp.duration(220)}
                      style={[styles.bubble, isUser ? styles.userBubble : styles.aiBubble]}
                    >
                      <Text style={[styles.bubbleText, isUser && styles.userBubbleText]}>
                        {msg.text}
                      </Text>
                      {!isUser ? (
                        <View style={styles.bubbleFooter}>
                          <Text style={styles.citation} numberOfLines={1}>
                            {msg.citation || 'Tallgrame Clinical AI'}
                          </Text>
                          <View style={styles.bubbleActions}>
                            <TouchableOpacity
                              onPress={() => handleSpeak(msg.id, msg.text)}
                              accessibilityRole="button"
                              accessibilityLabel="Listen"
                            >
                              {speakingId === msg.id ? (
                                <VolumeX size={15} color={skyColors.primaryBlue} />
                              ) : (
                                <Volume2 size={15} color={skyColors.textSecondary} />
                              )}
                            </TouchableOpacity>
                            <TouchableOpacity
                              onPress={() => Share.share({ message: msg.text }).catch(() => {})}
                              accessibilityRole="button"
                              accessibilityLabel="Share"
                            >
                              <Share2 size={14} color={skyColors.textSecondary} />
                            </TouchableOpacity>
                          </View>
                        </View>
                      ) : null}
                    </Animated.View>
                  );
                })}

                {sending ? (
                  <View style={[styles.bubble, styles.aiBubble, { flexDirection: 'row', gap: 8, alignItems: 'center' }]}>
                    <ActivityIndicator size="small" color={skyColors.primaryBlue} />
                    <Text style={[styles.bubbleText, { color: skyColors.textSecondary }]}>
                      {firstName} is thinking...
                    </Text>
                  </View>
                ) : null}
              </View>
            )}
          </ScrollView>

          {/* Bottom Pill Composer — exact ai-coach.html */}
          <View
            style={[
              styles.composerWrap,
              {
                paddingHorizontal: safeLayout.horizontalPadding,
                paddingBottom: bottomClearance,
              },
            ]}
          >
            <View style={styles.composer}>
              <TextInput
                value={input}
                onChangeText={setInput}
                placeholder={`Ask ${firstName} anything...`}
                placeholderTextColor={skyColors.textTertiary}
                returnKeyType="send"
                onSubmitEditing={() => handleSend()}
                style={styles.input}
              />
              <TouchableOpacity
                onPress={() => handleSend()}
                disabled={sending || !input.trim()}
                activeOpacity={0.85}
                accessibilityRole="button"
                accessibilityLabel="Send message"
              >
                <LinearGradient
                  colors={['#2B9BF7', '#158DF2']}
                  start={{ x: 0.5, y: 0 }}
                  end={{ x: 0.5, y: 1 }}
                  style={[styles.sendBtn, (!input.trim() || sending) && { opacity: 0.65 }]}
                >
                  <SendPlaneIcon color="#FFFFFF" />
                </LinearGradient>
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, width: '100%', backgroundColor: skyColors.bgApp, overflow: 'hidden' },
  safe: { flex: 1, width: '100%' },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 6,
    paddingBottom: 12,
  },
  leftSlot: { width: 70, alignItems: 'flex-start' },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(4, 30, 58, 0.06)',
  },
  title: {
    fontFamily: skyFonts.extraBold,
    fontSize: 18,
    color: skyColors.textNavy,
    letterSpacing: -0.3,
    textAlign: 'center',
  },
  quotaPill: {
    minWidth: 70,
    backgroundColor: '#FFFFFF',
    paddingVertical: 6,
    paddingHorizontal: 11,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(4, 30, 58, 0.06)',
    alignItems: 'center',
    shadowColor: '#041E3A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 1,
  },
  quotaText: { fontFamily: skyFonts.bold, fontSize: 11.5, color: skyColors.primaryBlue },
  scrollContent: { paddingBottom: 16, flexGrow: 1, width: '100%' },
  emptyState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 18,
    gap: 12,
    width: '100%',
  },
  sparkleBadge: {
    width: 64,
    height: 64,
    borderRadius: 22,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(4, 30, 58, 0.06)',
    shadowColor: '#041E3A',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.055,
    shadowRadius: 22,
    elevation: 3,
    marginBottom: 4,
  },
  heroHeading: {
    fontFamily: skyFonts.extraBold,
    fontSize: 24,
    color: skyColors.textNavy,
    textAlign: 'center',
    maxWidth: 265,
    lineHeight: 29,
    letterSpacing: -0.5,
  },
  heroSub: {
    fontFamily: skyFonts.medium,
    fontSize: 14,
    color: skyColors.textSecondary,
    textAlign: 'center',
    maxWidth: 270,
    lineHeight: 20,
  },
  planUsagePill: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: '#EBF4FE',
    borderWidth: 1,
    borderColor: '#CFE4FC',
    marginBottom: 4,
  },
  planUsageText: {
    fontFamily: skyFonts.semiBold,
    fontSize: 11,
    color: skyColors.primaryBlue,
  },
  promptList: { width: '100%', gap: 10, marginTop: 4 },
  promptBtn: {
    width: '100%',
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    paddingVertical: 14,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    borderWidth: 1,
    borderColor: 'rgba(4, 30, 58, 0.06)',
    shadowColor: '#041E3A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.035,
    shadowRadius: 10,
    elevation: 1,
  },
  promptText: {
    flex: 1,
    minWidth: 0,
    fontFamily: skyFonts.semiBold,
    fontSize: 14,
    color: skyColors.textNavy,
  },
  coachNote: {
    fontFamily: skyFonts.medium,
    fontSize: 11,
    color: skyColors.textTertiary,
    marginTop: 4,
    textAlign: 'center',
  },
  thread: { gap: 10, paddingTop: 8, width: '100%' },
  bubble: { borderRadius: 20, padding: 14, maxWidth: '88%' },
  userBubble: { alignSelf: 'flex-end', backgroundColor: skyColors.primaryBlue },
  aiBubble: {
    alignSelf: 'flex-start',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: 'rgba(4, 30, 58, 0.06)',
    shadowColor: '#041E3A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 1,
  },
  bubbleText: { fontFamily: skyFonts.medium, fontSize: 14, color: skyColors.textNavy, lineHeight: 20 },
  userBubbleText: { color: '#FFFFFF' },
  bubbleFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 8,
    gap: 10,
  },
  citation: { flex: 1, minWidth: 0, fontFamily: skyFonts.medium, fontSize: 11, color: skyColors.textTertiary },
  bubbleActions: { flexDirection: 'row', gap: 12 },
  composerWrap: { paddingTop: 8, width: '100%' },
  composer: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 999,
    paddingLeft: 18,
    paddingRight: 6,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: 'rgba(4, 30, 58, 0.06)',
    shadowColor: '#041E3A',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.05,
    shadowRadius: 22,
    elevation: 3,
    gap: 10,
  },
  input: {
    flex: 1,
    minWidth: 0,
    fontFamily: skyFonts.medium,
    fontSize: 14.5,
    color: skyColors.textNavy,
    paddingVertical: 8,
  },
  sendBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: skyColors.primaryBlue,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.28,
    shadowRadius: 12,
    elevation: 4,
  },
});
