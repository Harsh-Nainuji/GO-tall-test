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
import { ArrowLeft, Share2, Volume2, VolumeX } from 'lucide-react-native';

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

  const user = useAppStore((s) => s.user);
  const quizData = useAppStore((s) => s.quizData);
  const chatMessages = useAppStore((s) => s.chatMessages);
  const addChatMessage = useAppStore((s) => s.addChatMessage);
  const getAiQuota = useAppStore((s) => s.getAiQuota);
  const incrementAiQuestionsUsed = useAppStore((s) => s.incrementAiQuestionsUsed);
  const subscriptionTier = useAppStore((s) => s.subscriptionTier) || 'Free Starter';

  const persona = getAdvisorPersona(quizData?.gender);
  const coachName = persona.name.replace(/^Dr\.\s*/i, '');
  const userFirstName = (user?.name || '').trim().split(/\s+/)[0] || '';
  const quota = getAiQuota();
  const isUnlimited = quota.remaining === 9999 || quota.limit === -1;
  const usedCount = Math.max(0, Number(quota.used) || 0);
  const limitCount = isUnlimited ? -1 : Math.max(1, Number(quota.limit) || 5);

  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [promptChips, setPromptChips] = useState<string[]>(DEFAULT_PROMPTS);

  // Treat default seeded welcome message as clean Gemini empty state until user starts chatting
  const visibleMessages = chatMessages.filter((m) => m.id !== 'msg-welcome');
  const isEmptyState = visibleMessages.length === 0;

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
        // Fallback silently to DEFAULT_PROMPTS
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

      if (res?.text && !res?.error && !res?.quotaExhausted) {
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
            res?.text ||
            'Could not reach the AI Coach endpoint right now. Please try again shortly.',
          citation: res?.citation || 'Connection Notice',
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
    ? safeLayout.dockBottom + safeLayout.dockHeight + 12
    : safeLayout.sheetBottomPadding;

  return (
    <View style={styles.root}>
      <StatusBar style="dark" />
      <SkyRadialGlow opacity={0.1} heightRatio={0.5} />

      <SafeAreaView edges={['top', 'left', 'right']} style={styles.safe}>
        {/* Minimal Gemini-style Top Bar (Tallgrame Sky Colors) */}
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
            ) : (
              <View style={styles.brandMini}>
                <SparkleCoachIcon size={16} color={skyColors.primaryBlue} />
              </View>
            )}
          </View>

          <View style={styles.titleCenter}>
            <Text style={styles.title}>{coachName}</Text>
            <Text style={styles.titleSub}>AI Height Coach</Text>
          </View>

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
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 12}
        >
          {/* Main Canvas — Clean Gemini Empty Greeting or Editorial Thread */}
          <ScrollView
            ref={scrollRef}
            contentContainerStyle={[
              styles.scrollContent,
              { paddingHorizontal: safeLayout.horizontalPadding },
              isEmptyState && styles.scrollContentCentered,
            ]}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {isEmptyState ? (
              <Animated.View
                entering={reduceMotion ? undefined : choreography.hero()}
                style={styles.geminiHero}
              >
                <View style={styles.sparkleBadge}>
                  <SparkleCoachIcon size={28} color={skyColors.primaryBlue} />
                </View>

                <Text style={styles.greetingTitle}>
                  {userFirstName ? `Hi, ${userFirstName}` : `Hi, I'm ${coachName}`}
                </Text>
                <Text style={styles.greetingSub}>
                  How can I help your height journey today?
                </Text>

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

                <Text style={styles.coachNote}>Educational guidance • Not medical advice</Text>
              </Animated.View>
            ) : (
              <View style={styles.thread}>
                <TouchableOpacity
                  onPress={() => router.push('/membership')}
                  style={[styles.planUsagePill, { alignSelf: 'center', marginBottom: 6 }]}
                >
                  <Text style={styles.planUsageText}>
                    {isUnlimited
                      ? `${subscriptionTier} • Unlimited chats`
                      : `${subscriptionTier} • ${usedCount}/${limitCount} used • ${quota.remaining} left`}
                  </Text>
                </TouchableOpacity>

                {visibleMessages.map((msg) => {
                  const isUser = msg.role === 'user';
                  if (isUser) {
                    return (
                      <Animated.View
                        key={msg.id}
                        entering={reduceMotion ? undefined : FadeInUp.duration(220)}
                        style={styles.userRow}
                      >
                        <View style={styles.userBubble}>
                          <Text style={styles.userBubbleText}>{msg.text}</Text>
                        </View>
                      </Animated.View>
                    );
                  }

                  return (
                    <Animated.View
                      key={msg.id}
                      entering={reduceMotion ? undefined : FadeInUp.duration(240)}
                      style={styles.aiRow}
                    >
                      <View style={styles.aiAvatar}>
                        <SparkleCoachIcon size={15} color={skyColors.primaryBlue} />
                      </View>

                      <View style={styles.aiBody}>
                        <Text style={styles.aiText}>{msg.text}</Text>
                        <View style={styles.aiFooter}>
                          <View style={styles.aiActions}>
                            <TouchableOpacity
                              onPress={() => handleSpeak(msg.id, msg.text)}
                              style={styles.actionIconBtn}
                              accessibilityRole="button"
                              accessibilityLabel="Listen"
                            >
                              {speakingId === msg.id ? (
                                <VolumeX size={16} color={skyColors.primaryBlue} />
                              ) : (
                                <Volume2 size={16} color={skyColors.textSecondary} />
                              )}
                            </TouchableOpacity>
                            <TouchableOpacity
                              onPress={() => Share.share({ message: msg.text }).catch(() => {})}
                              style={styles.actionIconBtn}
                              accessibilityRole="button"
                              accessibilityLabel="Share"
                            >
                              <Share2 size={15} color={skyColors.textSecondary} />
                            </TouchableOpacity>
                          </View>
                          <Text style={styles.citation} numberOfLines={1}>
                            {msg.citation || 'Tallgrame Clinical AI'}
                          </Text>
                        </View>
                      </View>
                    </Animated.View>
                  );
                })}

                {sending ? (
                  <View style={styles.aiRow}>
                    <View style={styles.aiAvatar}>
                      <SparkleCoachIcon size={15} color={skyColors.primaryBlue} />
                    </View>
                    <View style={styles.thinkingRow}>
                      <ActivityIndicator size="small" color={skyColors.primaryBlue} />
                      <Text style={styles.thinkingText}>{coachName} is thinking...</Text>
                    </View>
                  </View>
                ) : null}
              </View>
            )}
          </ScrollView>

          {/* Bottom Dock: Quick-Question Buttons Directly ABOVE Gemini Pill Composer */}
          <View style={[styles.composerDock, { paddingBottom: bottomClearance }]}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={[
                styles.quickChipsRow,
                { paddingHorizontal: safeLayout.horizontalPadding },
              ]}
            >
              {promptChips.map((prompt) => (
                <TouchableOpacity
                  key={prompt}
                  activeOpacity={0.78}
                  disabled={sending}
                  onPress={() => handleSend(prompt)}
                  style={[styles.quickChip, sending && { opacity: 0.55 }]}
                  accessibilityRole="button"
                >
                  <Text style={styles.quickChipText} numberOfLines={1}>
                    {prompt}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            <View style={{ paddingHorizontal: safeLayout.horizontalPadding }}>
              <View style={styles.composer}>
                <TextInput
                  value={input}
                  onChangeText={setInput}
                  placeholder={`Ask ${coachName}`}
                  placeholderTextColor={skyColors.textTertiary}
                  multiline
                  maxLength={500}
                  returnKeyType="send"
                  blurOnSubmit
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
                    style={[styles.sendBtn, (!input.trim() || sending) && { opacity: 0.5 }]}
                  >
                    <SendPlaneIcon color="#FFFFFF" />
                  </LinearGradient>
                </TouchableOpacity>
              </View>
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
    paddingBottom: 10,
  },
  leftSlot: { width: 72, alignItems: 'flex-start' },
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
  brandMini: {
    width: 34,
    height: 34,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(4, 30, 58, 0.06)',
  },
  titleCenter: { alignItems: 'center' },
  title: {
    fontFamily: skyFonts.extraBold,
    fontSize: 17,
    color: skyColors.textNavy,
    letterSpacing: -0.3,
  },
  titleSub: {
    fontFamily: skyFonts.medium,
    fontSize: 11,
    color: skyColors.textTertiary,
    marginTop: -1,
  },
  quotaPill: {
    minWidth: 72,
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
  scrollContent: { paddingTop: 8, paddingBottom: 18, flexGrow: 1, width: '100%' },
  scrollContentCentered: { justifyContent: 'center' },
  geminiHero: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 24,
    paddingHorizontal: 12,
    gap: 10,
  },
  sparkleBadge: {
    width: 54,
    height: 54,
    borderRadius: 19,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(4, 30, 58, 0.06)',
    shadowColor: '#041E3A',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.05,
    shadowRadius: 18,
    elevation: 2,
    marginBottom: 4,
  },
  greetingTitle: {
    fontFamily: skyFonts.extraBold,
    fontSize: 29,
    color: skyColors.textNavy,
    textAlign: 'center',
    letterSpacing: -0.7,
    lineHeight: 34,
  },
  greetingSub: {
    fontFamily: skyFonts.medium,
    fontSize: 16,
    color: skyColors.textSecondary,
    textAlign: 'center',
    maxWidth: 290,
    lineHeight: 22,
  },
  planUsagePill: {
    marginTop: 4,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: skyColors.surfaceTint,
    borderWidth: 1,
    borderColor: '#CFE4FC',
  },
  planUsageText: {
    fontFamily: skyFonts.semiBold,
    fontSize: 11,
    color: skyColors.primaryBlue,
  },
  coachNote: {
    fontFamily: skyFonts.medium,
    fontSize: 11,
    color: skyColors.textTertiary,
    marginTop: 6,
    textAlign: 'center',
  },
  thread: { gap: 18, paddingTop: 4, paddingBottom: 8, width: '100%' },
  userRow: {
    width: '100%',
    alignItems: 'flex-end',
  },
  userBubble: {
    maxWidth: '82%',
    backgroundColor: skyColors.primaryBlue,
    borderRadius: 22,
    borderBottomRightRadius: 6,
    paddingVertical: 11,
    paddingHorizontal: 16,
    shadowColor: skyColors.primaryBlue,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.16,
    shadowRadius: 10,
    elevation: 2,
  },
  userBubbleText: {
    fontFamily: skyFonts.medium,
    fontSize: 14.5,
    lineHeight: 21,
    color: '#FFFFFF',
  },
  aiRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  aiAvatar: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: 'rgba(4, 30, 58, 0.06)',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  aiBody: {
    flex: 1,
    minWidth: 0,
    gap: 8,
  },
  aiText: {
    fontFamily: skyFonts.regular,
    fontSize: 15,
    lineHeight: 23,
    color: skyColors.textNavy,
  },
  aiFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingTop: 2,
  },
  aiActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  actionIconBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(255, 255, 255, 0.85)',
    borderWidth: 1,
    borderColor: 'rgba(4, 30, 58, 0.05)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  citation: {
    flex: 1,
    minWidth: 0,
    textAlign: 'right',
    fontFamily: skyFonts.medium,
    fontSize: 10.5,
    color: skyColors.textTertiary,
  },
  thinkingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingTop: 5,
  },
  thinkingText: {
    fontFamily: skyFonts.medium,
    fontSize: 14,
    color: skyColors.textSecondary,
  },
  composerDock: {
    width: '100%',
    gap: 10,
    paddingTop: 6,
  },
  quickChipsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 2,
  },
  quickChip: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: skyColors.borderInput,
    borderRadius: 999,
    paddingVertical: 9,
    paddingHorizontal: 14,
    shadowColor: '#041E3A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.03,
    shadowRadius: 8,
    elevation: 1,
  },
  quickChipText: {
    fontFamily: skyFonts.semiBold,
    fontSize: 12.5,
    color: skyColors.textNavy,
  },
  composer: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'flex-end',
    backgroundColor: '#FFFFFF',
    borderRadius: 28,
    paddingLeft: 18,
    paddingRight: 6,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: 'rgba(4, 30, 58, 0.08)',
    shadowColor: '#041E3A',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.06,
    shadowRadius: 22,
    elevation: 4,
    gap: 10,
  },
  input: {
    flex: 1,
    minWidth: 0,
    maxHeight: 110,
    fontFamily: skyFonts.medium,
    fontSize: 15,
    color: skyColors.textNavy,
    paddingTop: Platform.OS === 'ios' ? 9 : 8,
    paddingBottom: Platform.OS === 'ios' ? 9 : 8,
  },
  sendBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 1,
    shadowColor: skyColors.primaryBlue,
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.26,
    shadowRadius: 10,
    elevation: 3,
  },
});
