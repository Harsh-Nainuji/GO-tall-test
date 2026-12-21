// ✓ Modal rules applied — GlassCard, ScrollView, 85% maxHeight, SlideInDown
import React, { useRef, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
} from 'react-native';
import { Mail, Lock, User, ShieldCheck, CheckCircle2, Eye, EyeOff } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import BottomSheet from './ui/BottomSheet';
import AuthLoadingOverlay from './AuthLoadingOverlay';
import { useAuthStore } from '../store/authStore';
import { useAppStore, UserProfile } from '../lib/store';
import { loginRevenueCat } from '../lib/revenuecat';
import { QuizData } from '../lib/growth-calc';
import { useWaterStore } from '../store/waterStore';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { colors } from '../lib/theme';

const withTimeout = <T,>(promise: Promise<T>, ms: number, label: string): Promise<T> =>
  new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${label} timed out`)), ms);
    promise
      .then((val) => {
        clearTimeout(timer);
        resolve(val);
      })
      .catch((err) => {
        clearTimeout(timer);
        reject(err);
      });
  });

interface AuthModalProps {
  visible: boolean;
  onClose: () => void;
  defaultMode?: 'signin' | 'signup';
  onSuccess?: () => void;
  onSuccessRedirect?: string;
}

export default function AuthModal({
  visible,
  onClose,
  defaultMode = 'signup',
  onSuccess,
  onSuccessRedirect,
}: AuthModalProps) {
  const router = useRouter();
  const setUser = useAppStore((state) => state.setUser);

  const { signInWithEmail, signUpWithEmail, signInWithOAuth, isLoading, error, clearError } = useAuthStore();

  const [mode, setMode] = useState<'signin' | 'signup'>(defaultMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [isInitializingSession, setIsInitializingSession] = useState(false);
  const [initStatusText, setInitStatusText] = useState('Verifying your Tallgrame account...');
  const emailInputRef = useRef<any>(null);
  const passwordInputRef = useRef<any>(null);

  const handleSubmit = async () => {
    setLocalError(null);
    clearError();

    if (!email || !email.includes('@')) {
      setLocalError('Please enter a valid email.');
      return;
    }
    if (password.length < 6) {
      setLocalError('Password must be at least 6 characters.');
      return;
    }

    Haptics.selectionAsync().catch(() => {});
    setIsInitializingSession(true);
    setInitStatusText(mode === 'signup' ? 'Creating your Tallgrame account...' : 'Authenticating your Tallgrame account...');

    try {
      if (mode === 'signup') {
        const res = await withTimeout(signUpWithEmail(email, password, name), 12000, 'Sign up');
        if (!res.success) {
          setLocalError(res.error || 'Sign up failed.');
          setIsInitializingSession(false);
          return;
        }
      } else {
        const res = await withTimeout(signInWithEmail(email, password), 12000, 'Sign in');
        if (!res.success) {
          setLocalError(res.error || 'Sign in failed.');
          setIsInitializingSession(false);
          return;
        }
      }

      const authUser = useAuthStore.getState().user;
      const userId = authUser?.id || `user-${Date.now()}`;
      const displayName = name || authUser?.user_metadata?.display_name || email.split('@')[0];

      // Cleanly isolate local state before loading the signed-in account's verified backend state
      useAppStore.getState().resetAccountData(mode === 'signup');
      useWaterStore.getState().resetWaterData();

      setInitStatusText('Loading your profile & height data...');
      if (isSupabaseConfigured() && authUser?.id) {
        try {
          const { data: profileRow } = await withTimeout(
            supabase
              .from('profiles')
              .select('*')
              .or(`user_id.eq.${authUser.id},id.eq.${authUser.id}`)
              .maybeSingle() as unknown as Promise<{ data: any }>,
            8000,
            'Profile lookup'
          );

          if (profileRow?.current_height) {
            const restoredQuiz: QuizData = {
              gender: (profileRow.gender?.toLowerCase() as 'male' | 'female') || 'male',
              age: profileRow.age || 17,
              currentHeight: Number(profileRow.current_height),
              fatherHeight: Number(profileRow.father_height || 178),
              motherHeight: Number(profileRow.mother_height || 164),
              dreamHeight: Number(profileRow.predicted_height || 182),
              sittingHours: '6-8 hours/day',
              sleepHours: '7-8 hours/night',
              activityLevel: 'Moderate',
              dietType: 'Balanced Whole Food',
              motivation: 'Maximize vertical stature and posture',
            };
            useAppStore.getState().setQuizData(restoredQuiz);
          }
        } catch (err) {
          console.warn('Failed to load profile in AuthModal:', err);
        }
      }

      const profile: UserProfile = {
        id: userId,
        name: displayName,
        email,
        provider: 'email',
        isLoggedIn: true,
      };
      setUser(profile);

      setInitStatusText('Syncing membership & daily routines...');
      if (authUser?.id) {
        await withTimeout(loginRevenueCat(userId), 6000, 'RevenueCat bind').catch(() => {});
        await withTimeout(
          useAppStore.getState().hydrateUserData(userId),
          12000,
          'Data hydration'
        ).catch((err) => {
          console.warn('AuthModal hydrateUserData warning:', err);
        });
      }

      setSuccessMessage(mode === 'signup' ? 'Account created successfully!' : 'Signed in successfully!');
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});

      setTimeout(() => {
        setIsInitializingSession(false);
        setSuccessMessage(null);
        onClose();
        onSuccess?.();
        if (onSuccessRedirect) {
          router.replace(onSuccessRedirect as any);
        }
      }, 450);
    } catch (err: any) {
      setIsInitializingSession(false);
      setLocalError(err?.message || 'Unable to sign in right now. Please try again.');
    }
  };

  const displayedError = localError || error;

  return (
    <>
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title={mode === 'signup' ? 'Create Account' : 'Welcome Back'}
      scrollable={true}
      variant="sky"
    >
      <View style={styles.container}>
        <Text style={styles.subtitle}>
          {mode === 'signup'
            ? 'Save your growth progress and daily routines.'
            : 'Sign in to access your saved progress.'}
        </Text>

        {/* Mode Switcher */}
        <View style={styles.tabSwitcher}>
          <TouchableOpacity
            style={[styles.tabBtn, mode === 'signup' && styles.tabBtnActive]}
            onPress={() => {
              Haptics.selectionAsync().catch(() => {});
              setMode('signup');
              setLocalError(null);
              clearError();
            }}
          >
            <Text style={[styles.tabBtnText, mode === 'signup' && styles.tabBtnTextActive]}>
              Sign Up
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.tabBtn, mode === 'signin' && styles.tabBtnActive]}
            onPress={() => {
              Haptics.selectionAsync().catch(() => {});
              setMode('signin');
              setLocalError(null);
              clearError();
            }}
          >
            <Text style={[styles.tabBtnText, mode === 'signin' && styles.tabBtnTextActive]}>
              Sign In
            </Text>
          </TouchableOpacity>
        </View>

        {/* Banners */}
        {displayedError && (
          <View style={styles.errorBanner}>
            <Text style={styles.errorText}>{displayedError}</Text>
          </View>
        )}

        {successMessage && (
          <View style={styles.successBanner}>
            <CheckCircle2 size={16} color="#16A34A" />
            <Text style={styles.successText}>{successMessage}</Text>
          </View>
        )}

        {/* Inputs */}
        <View style={styles.fields}>
          {mode === 'signup' && (
            <View style={styles.inputWrap}>
              <User size={18} color={colors.slate400} />
              <TextInput
                value={name}
                onChangeText={setName}
                placeholder="Full name"
                placeholderTextColor={colors.slate400}
                autoCapitalize="words"
                returnKeyType="next"
                blurOnSubmit={false}
                onSubmitEditing={() => emailInputRef.current?.focus()}
                style={styles.textInput}
              />
            </View>
          )}

          <View style={styles.inputWrap}>
            <Mail size={18} color={colors.slate400} />
            <TextInput
              ref={emailInputRef}
              value={email}
              onChangeText={setEmail}
              placeholder="Email address"
              placeholderTextColor={colors.slate400}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="next"
              blurOnSubmit={false}
              onSubmitEditing={() => passwordInputRef.current?.focus()}
              style={styles.textInput}
            />
          </View>

          <View style={styles.inputWrap}>
            <Lock size={18} color={colors.slate400} />
            <TextInput
              ref={passwordInputRef}
              value={password}
              onChangeText={setPassword}
              placeholder="Password (min 6 characters)"
              placeholderTextColor={colors.slate400}
              secureTextEntry={!showPassword}
              autoCapitalize="none"
              returnKeyType="done"
              onSubmitEditing={handleSubmit}
              style={styles.textInput}
            />
            <TouchableOpacity
              onPress={() => setShowPassword(!showPassword)}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              {showPassword ? (
                <EyeOff size={18} color={colors.slate400} />
              ) : (
                <Eye size={18} color={colors.slate400} />
              )}
            </TouchableOpacity>
          </View>
        </View>

        {/* Submit Button */}
        <TouchableOpacity
          onPress={handleSubmit}
          disabled={isLoading || isInitializingSession}
          style={[styles.submitButton, (isLoading || isInitializingSession) && styles.submitButtonDisabled]}
          activeOpacity={0.8}
        >
          {isLoading || isInitializingSession ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <Text style={styles.submitButtonText}>
              {mode === 'signup' ? 'Create Account' : 'Sign In'}
            </Text>
          )}
        </TouchableOpacity>

        <AuthLoadingOverlay visible={isInitializingSession} subtitle={initStatusText} />

        {/* Forgot password link for sign in */}
        {mode === 'signin' && (
          <TouchableOpacity
            onPress={() => {
              onClose();
              router.push('/(auth)/forgot-password' as any);
            }}
            style={styles.forgotLink}
          >
            <Text style={styles.forgotText}>Forgot password?</Text>
          </TouchableOpacity>
        )}

        <View style={styles.oauthRow}>
          <TouchableOpacity
            onPress={async () => {
              const res = await signInWithOAuth('google');
              if (res.success && onSuccess) {
                onClose();
                onSuccess();
              } else if (!res.success && res.error && res.error !== 'Sign-in was cancelled.') {
                setLocalError(res.error);
              }
            }}
            disabled={isLoading || isInitializingSession}
            style={styles.oauthBtn}
            activeOpacity={0.82}
          >
            <Text style={styles.oauthBtnText}>G  Google</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={async () => {
              const res = await signInWithOAuth('apple');
              if (res.success && onSuccess) {
                onClose();
                onSuccess();
              } else if (!res.success && res.error && res.error !== 'Sign-in was cancelled.') {
                setLocalError(res.error);
              }
            }}
            disabled={isLoading || isInitializingSession}
            style={[styles.oauthBtn, styles.oauthBtnApple]}
            activeOpacity={0.82}
          >
            <Text style={[styles.oauthBtnText, { color: '#FFFFFF' }]}>  Apple</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.disclaimer}>
          <ShieldCheck size={12} color="#8A9EB3" />
          <Text style={styles.disclaimerText}>
            Your Tallgrame data is stored securely in Supabase Cloud.
          </Text>
        </View>
      </View>
    </BottomSheet>
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingBottom: 16,
    gap: 14,
  },
  subtitle: {
    fontSize: 13,
    color: colors.slate600,
  },
  tabSwitcher: {
    flexDirection: 'row',
    backgroundColor: '#EBF4FE',
    borderRadius: 999,
    padding: 4,
  },
  tabBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 999,
    alignItems: 'center',
  },
  tabBtnActive: {
    backgroundColor: '#FFFFFF',
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 1,
  },
  tabBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.slate600,
  },
  tabBtnTextActive: {
    color: colors.blue600,
    fontWeight: '700',
  },
  errorBanner: {
    backgroundColor: '#FEE2E2',
    borderWidth: 1,
    borderColor: '#FCA5A5',
    borderRadius: 12,
    padding: 10,
  },
  errorText: {
    fontSize: 12,
    color: '#DC2626',
    fontWeight: '500',
  },
  successBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#DCFCE7',
    borderWidth: 1,
    borderColor: '#86EFAC',
    borderRadius: 12,
    padding: 10,
  },
  successText: {
    fontSize: 12,
    color: '#16A34A',
    fontWeight: '600',
  },
  fields: {
    gap: 10,
  },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 10,
  },
  textInput: {
    flex: 1,
    fontSize: 14,
    color: colors.slate900,
    padding: 0,
  },
  submitButton: {
    backgroundColor: '#158DF2',
    borderRadius: 999,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  oauthRow: {
    flexDirection: 'row',
    gap: 10,
  },
  oauthBtn: {
    flex: 1,
    height: 44,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#DCE7F5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  oauthBtnApple: {
    backgroundColor: '#041E3A',
    borderColor: '#041E3A',
  },
  oauthBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#041E3A',
  },
  submitButtonDisabled: {
    backgroundColor: colors.slate400,
  },
  submitButtonText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  forgotLink: {
    alignItems: 'center',
    paddingVertical: 4,
  },
  forgotText: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.blue600,
  },
  disclaimer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 4,
  },
  disclaimerText: {
    fontSize: 11,
    color: colors.slate400,
  },
});
