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
import { ChevronLeft, Eye, EyeOff, Lock, Mail, User } from 'lucide-react-native';
import { useRouter } from 'expo-router';
import AuthLoadingOverlay from '../../components/AuthLoadingOverlay';
import SkyRadialGlow from '../../components/sky/SkyRadialGlow';
import { SparkleCoachIcon } from '../../components/sky/TallgramIcons';
import { useAuthStore } from '../../store/authStore';
import { useAppStore } from '../../lib/store';
import { useWaterStore } from '../../store/waterStore';
import { loginRevenueCat } from '../../lib/revenuecat';
import { useSafeLayout } from '../../hooks/useSafeLayout';
import { choreography, haptics } from '../../lib/animations';
import { skyColors, skyFonts } from '../../lib/theme';

export default function SignUpScreen() {
  const router = useRouter();
  const safeLayout = useSafeLayout();
  const reduceMotion = useReducedMotion();
  const { signUpWithEmail, signInWithOAuth, isLoading, error, clearError } = useAuthStore();
  const setUser = useAppStore((state) => state.setUser);
  const setPremium = useAppStore((state) => state.setPremium);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [isInitializingSession, setIsInitializingSession] = useState(false);
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const scrollViewRef = useRef<any>(null);
  const emailInputRef = useRef<any>(null);
  const passwordInputRef = useRef<any>(null);
  const confirmPasswordInputRef = useRef<any>(null);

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

  const handleSignUp = async () => {
    if (isLoading || isInitializingSession) return;
    setLocalError(null);
    clearError();

    const trimmedName = name.trim();
    const trimmedEmail = email.trim();

    if (!trimmedName) {
      setLocalError('Please enter your full name.');
      return;
    }
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setLocalError('Please enter a valid email.');
      return;
    }
    if (password.length < 6) {
      setLocalError('Password must be at least 6 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setLocalError('Passwords do not match.');
      return;
    }

    haptics.ctaPress();
    setIsInitializingSession(true);

    try {
      const res = await signUpWithEmail(trimmedEmail, password, trimmedName);
      if (!res.success) {
        setIsInitializingSession(false);
        setLocalError(res.error || 'Sign up failed.');
        return;
      }

      const authUser = useAuthStore.getState().user;
      const userId = authUser?.id || `user-${Date.now()}`;

      useAppStore.getState().resetAccountData(true);
      useWaterStore.getState().resetWaterData();

      setUser({
        id: userId,
        name: trimmedName,
        email: trimmedEmail,
        provider: 'email',
        isLoggedIn: true,
      });
      setPremium(false);
      useAppStore.getState().setSubscriptionTier('Free');
      useAppStore.getState().setActivePlanId('plan_free');

      if (authUser?.id) {
        await loginRevenueCat(userId).catch(() => {});
        await useAppStore.getState().hydrateUserData(userId).catch(() => {});
      }

      haptics.success();
      setIsInitializingSession(false);
      router.replace('/(onboarding)/quiz');
    } catch (err: any) {
      setIsInitializingSession(false);
      setLocalError(err?.message || 'Unable to create account right now.');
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
      const authUser = useAuthStore.getState().user;
      const userId = authUser?.id || `user-${Date.now()}`;
      setIsInitializingSession(true);
      useAppStore.getState().resetAccountData(false);
      useWaterStore.getState().resetWaterData();
      setUser({
        id: userId,
        name:
          authUser?.user_metadata?.full_name ||
          authUser?.user_metadata?.display_name ||
          authUser?.email?.split('@')[0] ||
          'Member',
        email: authUser?.email || '',
        provider,
        isLoggedIn: true,
      });
      await loginRevenueCat(userId).catch(() => {});
      await useAppStore.getState().hydrateUserData(userId).catch(() => {});
      setIsInitializingSession(false);
      router.replace('/(tabs)/home');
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
                paddingBottom: Math.max(safeLayout.bottomInset + 36, keyboardHeight + 60),
              },
            ]}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            automaticallyAdjustKeyboardInsets={true}
          >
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

            <Animated.View
              entering={reduceMotion ? undefined : choreography.hero()}
              style={styles.heroBlock}
            >
              <View style={styles.badgeIcon}>
                <SparkleCoachIcon size={26} color={skyColors.primaryBlue} />
              </View>
              <Text style={styles.headline}>Create your account</Text>
              <Text style={styles.subheadline}>
                Save your personalized growth projection, daily routines, and streaks securely.
              </Text>
            </Animated.View>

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
                <Text style={styles.label}>Full Name</Text>
                <View style={styles.inputRow}>
                  <User size={18} color={skyColors.textSecondary} />
                  <TextInput
                    value={name}
                    onChangeText={setName}
                    placeholder="Enter your full name"
                    placeholderTextColor={skyColors.textTertiary}
                    autoCapitalize="words"
                    returnKeyType="next"
                    blurOnSubmit={false}
                    onSubmitEditing={() => emailInputRef.current?.focus()}
                    style={styles.input}
                  />
                </View>
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.label}>Email</Text>
                <View style={styles.inputRow}>
                  <Mail size={18} color={skyColors.textSecondary} />
                  <TextInput
                    ref={emailInputRef}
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
                    placeholder="At least 6 characters"
                    placeholderTextColor={skyColors.textTertiary}
                    secureTextEntry={!showPassword}
                    autoCapitalize="none"
                    returnKeyType="next"
                    blurOnSubmit={false}
                    onFocus={() => {
                      setTimeout(() => scrollViewRef.current?.scrollTo({ y: 200, animated: true }), 140);
                    }}
                    onSubmitEditing={() => confirmPasswordInputRef.current?.focus()}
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

              <View style={styles.inputGroup}>
                <Text style={styles.label}>Confirm Password</Text>
                <View style={styles.inputRow}>
                  <Lock size={18} color={skyColors.textSecondary} />
                  <TextInput
                    ref={confirmPasswordInputRef}
                    value={confirmPassword}
                    onChangeText={setConfirmPassword}
                    placeholder="Repeat your password"
                    placeholderTextColor={skyColors.textTertiary}
                    secureTextEntry={!showConfirmPassword}
                    autoCapitalize="none"
                    returnKeyType="done"
                    onFocus={() => {
                      setTimeout(() => scrollViewRef.current?.scrollToEnd({ animated: true }), 140);
                    }}
                    onSubmitEditing={handleSignUp}
                    style={styles.input}
                  />
                  <TouchableOpacity
                    onPress={() => setShowConfirmPassword(!showConfirmPassword)}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  >
                    {showConfirmPassword ? (
                      <EyeOff size={18} color={skyColors.textSecondary} />
                    ) : (
                      <Eye size={18} color={skyColors.textSecondary} />
                    )}
                  </TouchableOpacity>
                </View>
              </View>

              <TouchableOpacity
                onPress={handleSignUp}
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
                    <Text style={styles.ctaText}>Create Account</Text>
                  )}
                </LinearGradient>
              </TouchableOpacity>

              <View style={styles.dividerRow}>
                <View style={styles.dividerLine} />
                <Text style={styles.dividerText}>or sign up with</Text>
                <View style={styles.dividerLine} />
              </View>

              <View style={styles.oauthRow}>
                <TouchableOpacity
                  onPress={() => handleOAuth('google')}
                  disabled={isLoading}
                  style={styles.oauthBtn}
                  activeOpacity={0.82}
                >
                  <Text style={styles.oauthBtnText}>G  Google</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => handleOAuth('apple')}
                  disabled={isLoading}
                  style={[styles.oauthBtn, styles.oauthBtnApple]}
                  activeOpacity={0.82}
                >
                  <Text style={[styles.oauthBtnText, { color: '#FFFFFF' }]}>  Apple</Text>
                </TouchableOpacity>
              </View>
            </Animated.View>

            <View style={styles.footerRow}>
              <Text style={styles.footerText}>Already have an account?</Text>
              <TouchableOpacity onPress={() => router.push('/(auth)/sign-in' as any)}>
                <Text style={styles.footerLink}>Sign In</Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>

      <AuthLoadingOverlay
        visible={isInitializingSession}
        title="Setting up Tallgrame"
        subtitle="Creating your profile and syncing defaults..."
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
    marginBottom: 20,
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
  },
  brandWordmark: {
    fontFamily: skyFonts.bold,
    fontSize: 20,
    color: skyColors.textNavy,
    letterSpacing: -0.3,
  },
  heroBlock: { alignItems: 'center', marginBottom: 20 },
  badgeIcon: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: '#EBF4FE',
    borderWidth: 1,
    borderColor: '#D4E8FD',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  headline: {
    fontFamily: skyFonts.bold,
    fontSize: 26,
    color: skyColors.textNavy,
    letterSpacing: -0.4,
  },
  subheadline: {
    fontFamily: skyFonts.regular,
    fontSize: 13.5,
    color: skyColors.textSecondary,
    textAlign: 'center',
    marginTop: 5,
    lineHeight: 19,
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
  inputGroup: { marginBottom: 13 },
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
    height: 48,
  },
  input: {
    flex: 1,
    fontFamily: skyFonts.regular,
    fontSize: 15,
    color: skyColors.textNavy,
  },
  ctaWrapper: { borderRadius: 999, overflow: 'hidden', marginTop: 6 },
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
    marginVertical: 16,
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
    marginTop: 20,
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
