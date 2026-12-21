import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { ChevronLeft, Eye, EyeOff, Lock, Mail } from 'lucide-react-native';
import { useRouter } from 'expo-router';
import AuthLoadingOverlay from '../../components/AuthLoadingOverlay';
import SkyRadialGlow from '../../components/sky/SkyRadialGlow';
import { SparkleCoachIcon } from '../../components/sky/TallgramIcons';
import { useAuthStore } from '../../store/authStore';
import { useAppStore } from '../../lib/store';
import { useWaterStore } from '../../store/waterStore';
import { useSafeLayout } from '../../hooks/useSafeLayout';
import { choreography, haptics } from '../../lib/animations';
import { skyColors, skyFonts } from '../../lib/theme';

async function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  return Promise.race([
    promise.finally(() => clearTimeout(timer)),
    new Promise<T>((_, reject) => {
      timer = setTimeout(() => reject(new Error('Initialization request timed out')), ms);
    }),
  ]);
}

export default function SignInScreen() {
  const router = useRouter();
  const safeLayout = useSafeLayout();
  const reduceMotion = useReducedMotion();
  const { signInWithEmail, signInWithOAuth, isLoading, error, clearError } = useAuthStore();
  const setUser = useAppStore((state) => state.setUser);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [isInitializingSession, setIsInitializingSession] = useState(false);
  const [initTitle, setInitTitle] = useState('Signing in to Tallgrame');
  const [initSubtitle, setInitSubtitle] = useState('Verifying your credentials...');
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const scrollViewRef = useRef<any>(null);
  const passwordInputRef = useRef<any>(null);

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const showSub = Keyboard.addListener(showEvent, (e) => {
      setKeyboardHeight(e.endCoordinates?.height || 0);
    });
    const hideSub = Keyboard.addListener(hideEvent, () => {
      setKeyboardHeight(0);
    });
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  const hydrateAfterAuth = async (provider: 'email' | 'google' | 'apple', fallbackEmail: string) => {
    const authUser = useAuthStore.getState().user;
    const userId = authUser?.id || `user-${Date.now()}`;
    const userEmail = authUser?.email || fallbackEmail;
    const userName =
      authUser?.user_metadata?.display_name ||
      authUser?.user_metadata?.full_name ||
      userEmail.split('@')[0] ||
      'Member';

    useAppStore.getState().resetAccountData(false);
    useWaterStore.getState().resetWaterData();

    setUser({
      id: userId,
      name: userName,
      email: userEmail,
      provider,
      isLoggedIn: true,
    });

    setInitTitle('Syncing Your Plan & Progress');
    setInitSubtitle('Restoring subscription entitlements, streaks, and daily history...');

    await withTimeout(useAppStore.getState().hydrateUserData(userId), 12000).catch((err) => {
      console.warn('Hydration timeout/notice during sign-in:', err);
    });

    haptics.success();
    setIsInitializingSession(false);
    router.replace('/(tabs)/home');
  };

  const handleSignIn = async () => {
    if (isLoading || isInitializingSession) return;
    setLocalError(null);
    clearError();

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setLocalError('Please enter a valid email.');
      return;
    }
    if (!password) {
      setLocalError('Please enter your password.');
      return;
    }

    haptics.ctaPress();
    setIsInitializingSession(true);
    setInitTitle('Verifying Account');
    setInitSubtitle('Checking credentials with Tallgrame Cloud...');

    try {
      const res = await withTimeout(signInWithEmail(trimmedEmail, password), 15000);
      if (!res.success) {
        setIsInitializingSession(false);
        setLocalError(res.error || 'Sign in failed.');
        return;
      }
      await hydrateAfterAuth('email', trimmedEmail);
    } catch (err: any) {
      setIsInitializingSession(false);
      setLocalError(err?.message || 'Unable to sign in. Please check your connection and try again.');
    }
  };

  const handleOAuth = async (provider: 'google' | 'apple') => {
    if (isLoading || isInitializingSession) return;
    setLocalError(null);
    clearError();
    haptics.selection();

    const res = await signInWithOAuth(provider);
    if (!res.success) {
      if (res.error && res.error !== 'Sign-in was cancelled.') {
        setLocalError(res.error);
      }
      return;
    }

    if (Platform.OS !== 'web') {
      setIsInitializingSession(true);
      setInitTitle(`Connected with ${provider === 'apple' ? 'Apple' : 'Google'}`);
      setInitSubtitle('Restoring your Tallgrame profile...');
      await hydrateAfterAuth(provider, '');
    }
  };

  const displayedError = localError || error;

  return (
    <View style={styles.container}>
      <StatusBar style="dark" />
      <SkyRadialGlow heightRatio={0.45} opacity={0.18} />

      <SafeAreaView style={{ flex: 1 }} edges={['top', 'left', 'right']}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={{ flex: 1 }}
        >
          <ScrollView
            ref={scrollViewRef}
            contentContainerStyle={[
              styles.scrollContent,
              {
                paddingHorizontal: safeLayout.horizontalPadding,
                paddingBottom: Math.max(safeLayout.bottomInset + 32, keyboardHeight + 48),
              },
            ]}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            automaticallyAdjustKeyboardInsets={true}
          >
            {/* Top Bar */}
            <View style={styles.topRow}>
              <TouchableOpacity
                onPress={() => router.back()}
                style={styles.iconBtn}
                accessibilityRole="button"
                accessibilityLabel="Go back"
              >
                <ChevronLeft size={20} color={skyColors.textNavy} />
              </TouchableOpacity>
              <Text style={styles.brandWordmark}>Tallgrame</Text>
              <View style={{ width: 42 }} />
            </View>

            {/* Hero */}
            <Animated.View
              entering={reduceMotion ? undefined : choreography.hero()}
              style={styles.heroBlock}
            >
              <View style={styles.badgeIcon}>
                <SparkleCoachIcon size={26} color={skyColors.primaryBlue} />
              </View>
              <Text style={styles.headline}>Welcome back</Text>
              <Text style={styles.subheadline}>
                Sign in to sync your height projection, routines, and plan across devices.
              </Text>
            </Animated.View>

            {/* Form Card */}
            <Animated.View
              entering={reduceMotion ? undefined : choreography.card(0)}
              style={styles.formCard}
            >
              {displayedError ? (
                <View style={styles.errorBanner}>
                  <Text style={styles.errorBannerText}>{displayedError}</Text>
                </View>
              ) : null}

              <View style={styles.inputGroup}>
                <Text style={styles.label}>Email</Text>
                <View style={styles.inputRow}>
                  <Mail size={18} color={skyColors.textSecondary} />
                  <TextInput
                    value={email}
                    onChangeText={setEmail}
                    placeholder="you@example.com"
                    placeholderTextColor={skyColors.textTertiary}
                    keyboardType="email-address"
                    autoCapitalize="none"
                    autoCorrect={false}
                    returnKeyType="next"
                    blurOnSubmit={false}
                    onSubmitEditing={() => passwordInputRef.current?.focus()}
                    style={styles.input}
                  />
                </View>
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.label}>Password</Text>
                <View style={styles.inputRow}>
                  <Lock size={18} color={skyColors.textSecondary} />
                  <TextInput
                    ref={passwordInputRef}
                    value={password}
                    onChangeText={setPassword}
                    placeholder="Enter your password"
                    placeholderTextColor={skyColors.textTertiary}
                    secureTextEntry={!showPassword}
                    autoCapitalize="none"
                    returnKeyType="done"
                    onFocus={() => {
                      setTimeout(() => scrollViewRef.current?.scrollToEnd({ animated: true }), 140);
                    }}
                    onSubmitEditing={handleSignIn}
                    style={styles.input}
                  />
                  <TouchableOpacity
                    onPress={() => setShowPassword(!showPassword)}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  >
                    {showPassword ? (
                      <EyeOff size={18} color={skyColors.textSecondary} />
                    ) : (
                      <Eye size={18} color={skyColors.textSecondary} />
                    )}
                  </TouchableOpacity>
                </View>
              </View>

              <TouchableOpacity
                onPress={() => router.push('/(auth)/forgot-password' as any)}
                style={styles.forgotBtn}
              >
                <Text style={styles.forgotText}>Forgot password?</Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={handleSignIn}
                disabled={isLoading || isInitializingSession}
                activeOpacity={0.86}
                style={styles.ctaWrapper}
              >
                <LinearGradient
                  colors={['#158DF2', '#3AA4FA']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.ctaGradient}
                >
                  {isLoading ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Text style={styles.ctaText}>Sign in to Tallgrame</Text>
                  )}
                </LinearGradient>
              </TouchableOpacity>

              <View style={styles.dividerRow}>
                <View style={styles.dividerLine} />
                <Text style={styles.dividerText}>or continue with</Text>
                <View style={styles.dividerLine} />
              </View>

              <View style={styles.oauthRow}>
                <TouchableOpacity
                  onPress={() => handleOAuth('google')}
                  disabled={isLoading}
                  style={styles.oauthBtn}
                  activeOpacity={0.82}
                  accessibilityRole="button"
                >
                  <Text style={styles.oauthBtnText}>G  Google</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => handleOAuth('apple')}
                  disabled={isLoading}
                  style={[styles.oauthBtn, styles.oauthBtnApple]}
                  activeOpacity={0.82}
                  accessibilityRole="button"
                >
                  <Text style={[styles.oauthBtnText, { color: '#FFFFFF' }]}>  Apple</Text>
                </TouchableOpacity>
              </View>
            </Animated.View>

            <View style={styles.footerRow}>
              <Text style={styles.footerText}>New to Tallgrame?</Text>
              <TouchableOpacity onPress={() => router.push('/(auth)/sign-up' as any)}>
                <Text style={styles.footerLink}>Create account</Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>

      <AuthLoadingOverlay
        visible={isInitializingSession}
        title={initTitle}
        subtitle={initSubtitle}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: skyColors.bgApp },
  scrollContent: { flexGrow: 1, paddingTop: 12 },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 24,
  },
  iconBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: skyColors.borderInput,
    shadowColor: '#041E3A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  },
  brandWordmark: {
    fontFamily: skyFonts.bold,
    fontSize: 20,
    color: skyColors.textNavy,
    letterSpacing: -0.3,
  },
  heroBlock: { alignItems: 'center', marginBottom: 24 },
  badgeIcon: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: '#EBF4FE',
    borderWidth: 1,
    borderColor: '#D4E8FD',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  headline: {
    fontFamily: skyFonts.bold,
    fontSize: 28,
    color: skyColors.textNavy,
    letterSpacing: -0.5,
  },
  subheadline: {
    fontFamily: skyFonts.regular,
    fontSize: 14,
    color: skyColors.textSecondary,
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 20,
    maxWidth: 310,
  },
  formCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 20,
    borderWidth: 1,
    borderColor: skyColors.borderInput,
    shadowColor: '#158DF2',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.08,
    shadowRadius: 20,
    elevation: 4,
  },
  errorBanner: {
    backgroundColor: '#FEE2E2',
    borderWidth: 1,
    borderColor: '#FCA5A5',
    borderRadius: 14,
    padding: 12,
    marginBottom: 14,
  },
  errorBannerText: {
    fontFamily: skyFonts.medium,
    fontSize: 13,
    color: '#B91C1C',
  },
  inputGroup: { marginBottom: 14 },
  label: {
    fontFamily: skyFonts.semiBold,
    fontSize: 13,
    color: skyColors.textNavy,
    marginBottom: 6,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#F3F8FF',
    borderWidth: 1.5,
    borderColor: '#DCE7F5',
    borderRadius: 14,
    paddingHorizontal: 14,
    height: 50,
  },
  input: {
    flex: 1,
    fontFamily: skyFonts.regular,
    fontSize: 15,
    color: skyColors.textNavy,
  },
  forgotBtn: { alignSelf: 'flex-end', marginBottom: 18 },
  forgotText: {
    fontFamily: skyFonts.semiBold,
    fontSize: 13,
    color: skyColors.primaryBlue,
  },
  ctaWrapper: { borderRadius: 999, overflow: 'hidden' },
  ctaGradient: {
    height: 52,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctaText: {
    fontFamily: skyFonts.bold,
    fontSize: 15,
    color: '#FFFFFF',
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginVertical: 18,
  },
  dividerLine: { flex: 1, height: 1, backgroundColor: '#E2EEFC' },
  dividerText: {
    fontFamily: skyFonts.medium,
    fontSize: 12,
    color: skyColors.textTertiary,
  },
  oauthRow: { flexDirection: 'row', gap: 10 },
  oauthBtn: {
    flex: 1,
    height: 48,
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
    fontFamily: skyFonts.semiBold,
    fontSize: 14,
    color: skyColors.textNavy,
  },
  footerRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
    marginTop: 22,
  },
  footerText: {
    fontFamily: skyFonts.regular,
    fontSize: 14,
    color: skyColors.textSecondary,
  },
  footerLink: {
    fontFamily: skyFonts.bold,
    fontSize: 14,
    color: skyColors.primaryBlue,
  },
});
