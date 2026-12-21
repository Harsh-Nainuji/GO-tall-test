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
import { useRouter } from 'expo-router';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { ArrowLeft, Send, Share2, Volume2, VolumeX } from 'lucide-react-native';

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

  const persona = getAdvisorPersona(quizData?.gender);
  const firstName = persona.name.replace(/^Dr\.\s*/i, '');
  const quota = getAiQuota();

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
          if (live.length > 0) setPromptChips(live);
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
        text: `Daily AI quota reached (${quota.limit}/${quota.limit}). Resets in ${quota.resetCountdown || 'a few hours'}. Upgrade your plan for more daily questions.`,
        citation: 'Server Quota Enforced',
      });
      return;
    }

    haptics.ctaPress();
    setInput('');
    setSending(true);

    addChatMessage({
      role: 'user',
      text: query,
    });

    const res = await queryGeminiAdvisor(query, {
      age: quizData?.age,
      gender: quizData?.gender || undefined,
      currentHeight: quizData?.currentHeight,
      growthRate: quizData?.growthRate,
    });

    if (res.quotaExhausted) {
      haptics.warning();
    } else if (!res.error) {
      incrementAiQuestionsUsed();
      haptics.success();
    } else {
      haptics.error();
    }

    addChatMessage({
      role: 'assistant',
      text: res.text,
      citation: res.citation,
    });

    setSending(false);
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 120);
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
      <SkyRadialGlow opacity={0.12} heightRatio={0.55} />

      <SafeAreaView edges={['top', 'left', 'right']} style={styles.safe}>
        {/* Top Bar — exact ai-coach.html */}
        <Animated.View entering={reduceMotion ? undefined : choreography.header()} style={styles.topBar}>
          <View style={styles.leftHead}>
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
            <Text style={styles.title}>AI Coach</Text>
          </View>

          <TouchableOpacity
            onPress={() => {
              haptics.selection();
              if (quota.isExhausted) router.push('/membership');
            }}
            style={styles.quotaPill}
            accessibilityRole="button"
          >
            <Text style={styles.quotaText}>
              {quota.remaining === 9999 ? 'Unlimited' : `${quota.remaining} left`}
            </Text>
          </TouchableOpacity>
        </Animated.View>

        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <ScrollView
            ref={scrollRef}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {chatMessages.length === 0 ? (
              <Animated.View entering={reduceMotion ? undefined : choreography.hero()} style={styles.emptyState}>
                <View style={styles.avatarGlow}>
                  <SparkleCoachIcon size={34} color={skyColors.primaryBlue} />
                </View>
                <Text style={styles.heroHeading}>Meet {firstName}, your height coach.</Text>
                <Text style={styles.heroSub}>
                  Ask me anything about height, growth, or your journey!
                </Text>

                <View style={styles.promptList}>
                  {promptChips.map((prompt, idx) => (
                    <Animated.View
                      key={prompt}
                      entering={reduceMotion ? undefined : choreography.card(idx)}
                    >
                      <TouchableOpacity
                        activeOpacity={0.82}
                        onPress={() => handleSend(prompt)}
                        style={styles.promptBtn}
                        accessibilityRole="button"
                      >
                        <Text style={styles.promptText}>{prompt}</Text>
                        <SparkleCoachIcon size={15} color={skyColors.primaryBlue} />
                      </TouchableOpacity>
                    </Animated.View>
                  ))}
                </View>
              </Animated.View>
            ) : (
              <View style={styles.thread}>
                {chatMessages.map((msg) => {
                  const isUser = msg.role === 'user';
                  return (
                    <View
                      key={msg.id}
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
                              <Share2 size={15} color={skyColors.textSecondary} />
                            </TouchableOpacity>
                          </View>
                        </View>
                      ) : null}
                    </View>
                  );
                })}
                {sending ? (
                  <View style={[styles.bubble, styles.aiBubble, { flexDirection: 'row', gap: 8 }]}>
                    <ActivityIndicator size="small" color={skyColors.primaryBlue} />
                    <Text style={styles.bubbleText}>Thinking...</Text>
                  </View>
                ) : null}
              </View>
            )}
          </ScrollView>

          <View style={[styles.composerWrap, { paddingBottom: bottomClearance }]}>
            <Text style={styles.disclaimer}>Educational guidance • Not medical advice</Text>
            <View style={styles.composer}>
              <TextInput
                style={styles.input}
                placeholder={`Ask ${firstName} anything...`}
                placeholderTextColor={skyColors.textTertiary}
                value={input}
                onChangeText={setInput}
                onSubmitEditing={() => handleSend()}
                returnKeyType="send"
              />
              <TouchableOpacity
                onPress={() => handleSend()}
                disabled={!input.trim() || sending}
                style={[styles.sendBtn, (!input.trim() || sending) && { opacity: 0.5 }]}
                accessibilityRole="button"
                accessibilityLabel="Send question"
              >
                <Send size={17} color="#FFFFFF" />
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: skyColors.bgApp },
  safe: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 6,
    paddingHorizontal: 20,
    paddingBottom: 12,
  },
  leftHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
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
  title: { fontFamily: skyFonts.extraBold, fontSize: 19, color: skyColors.textNavy },
  quotaPill: {
    backgroundColor: '#FFFFFF',
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(4, 30, 58, 0.06)',
  },
  quotaText: { fontFamily: skyFonts.bold, fontSize: 12, color: skyColors.primaryBlue },
  scrollContent: { paddingHorizontal: 18, paddingBottom: 16, flexGrow: 1 },
  emptyState: { alignItems: 'center', paddingTop: 28, gap: 12 },
  avatarGlow: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(4, 30, 58, 0.06)',
    marginBottom: 4,
  },
  heroHeading: {
    fontFamily: skyFonts.extraBold,
    fontSize: 24,
    color: skyColors.textNavy,
    textAlign: 'center',
    maxWidth: 260,
    lineHeight: 29,
  },
  heroSub: {
    fontFamily: skyFonts.medium,
    fontSize: 14,
    color: skyColors.textSecondary,
    textAlign: 'center',
    maxWidth: 270,
    marginBottom: 10,
  },
  promptList: { width: '100%', gap: 10 },
  promptBtn: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    paddingVertical: 14,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: 'rgba(4, 30, 58, 0.06)',
  },
  promptText: { fontFamily: skyFonts.semiBold, fontSize: 14, color: skyColors.textNavy },
  thread: { gap: 10, paddingTop: 8 },
  bubble: { borderRadius: 20, padding: 14, maxWidth: '88%' },
  userBubble: { alignSelf: 'flex-end', backgroundColor: skyColors.primaryBlue },
  aiBubble: {
    alignSelf: 'flex-start',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: 'rgba(4, 30, 58, 0.06)',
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
  citation: { flex: 1, fontFamily: skyFonts.medium, fontSize: 11, color: skyColors.textTertiary },
  bubbleActions: { flexDirection: 'row', gap: 12 },
  composerWrap: { paddingHorizontal: 18, gap: 6 },
  disclaimer: {
    fontFamily: skyFonts.medium,
    fontSize: 11,
    color: skyColors.textTertiary,
    textAlign: 'center',
  },
  composer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 999,
    paddingLeft: 16,
    paddingRight: 6,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: 'rgba(4, 30, 58, 0.06)',
  },
  input: {
    flex: 1,
    fontFamily: skyFonts.medium,
    fontSize: 14.5,
    color: skyColors.textNavy,
    paddingVertical: 8,
  },
  sendBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: skyColors.primaryBlue,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
