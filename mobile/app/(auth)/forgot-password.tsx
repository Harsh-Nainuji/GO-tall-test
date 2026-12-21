import React, { useState } from 'react';
import {
  ActivityIndicator,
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
import { CheckCircle2, ChevronLeft, Mail } from 'lucide-react-native';
import { useRouter } from 'expo-router';
import SkyRadialGlow from '../../components/sky/SkyRadialGlow';
import { useAuthStore } from '../../store/authStore';
import { useSafeLayout } from '../../hooks/useSafeLayout';
import { choreography, haptics } from '../../lib/animations';
import { skyColors, skyFonts } from '../../lib/theme';

export default function ForgotPasswordScreen() {
  const router = useRouter();
  const safeLayout = useSafeLayout();
  const reduceMotion = useReducedMotion();
  const { sendPasswordReset, isLoading, error, clearError } = useAuthStore();

  const [email, setEmail] = useState('');
  const [isSent, setIsSent] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const handleReset = async () => {
    setLocalError(null);
    clearError();

    if (!email || !email.includes('@')) {
      setLocalError('Please enter a valid email.');
      return;
    }

    haptics.ctaPress();
    const res = await sendPasswordReset(email);
    if (!res.success) {
      setLocalError(res.error || 'Failed to send reset link.');
      return;
    }

    setIsSent(true);
    haptics.success();
  };

  const displayedError = localError || error;

  return (
    <View style={styles.container}>
      <StatusBar style="dark" />
      <SkyRadialGlow heightRatio={0.42} opacity={0.16} />
      <SafeAreaView style={{ flex: 1 }} edges={['top', 'left', 'right']}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={{ flex: 1 }}
        >
          <ScrollView
            contentContainerStyle={[
              styles.scrollContent,
              {
                paddingHorizontal: safeLayout.horizontalPadding,
                paddingBottom: safeLayout.bottomInset + 32,
              },
            ]}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            <View style={styles.topRow}>
              <TouchableOpacity
                onPress={() => router.back()}
                style={styles.iconBtn}
                accessibilityRole="button"
              >
                <ChevronLeft size={20} color={skyColors.textNavy} />
              </TouchableOpacity>
              <Text style={styles.brandWordmark}>Tallgrame</Text>
              <View style={{ width: 42 }} />
            </View>

            <Animated.View
              entering={reduceMotion ? undefined : choreography.hero()}
              style={styles.titleSection}
            >
              <Text style={styles.title}>Reset password</Text>
              <Text style={styles.subtitle}>
                Enter your registered email and we will send you a secure password reset link.
              </Text>
            </Animated.View>

            {displayedError ? (
              <View style={styles.errorBanner}>
                <Text style={styles.errorBannerText}>{displayedError}</Text>
              </View>
            ) : null}

            <Animated.View
              entering={reduceMotion ? undefined : choreography.card(0)}
              style={styles.card}
            >
              {isSent ? (
                <View style={styles.successWrap}>
                  <CheckCircle2 size={44} color="#10B981" />
                  <Text style={styles.successTitle}>Check your inbox</Text>
                  <Text style={styles.successSubtitle}>
                    We sent a password reset link to {email}. Tap the link to choose a new password.
                  </Text>
                  <TouchableOpacity
                    onPress={() => router.push('/(auth)/sign-in' as any)}
                    style={[styles.ctaWrapper, { width: '100%' }]}
                    activeOpacity={0.86}
                  >
                    <LinearGradient
                      colors={['#158DF2', '#3AA4FA']}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 0 }}
                      style={styles.ctaGradient}
                    >
                      <Text style={styles.ctaText}>Return to Sign In</Text>
                    </LinearGradient>
                  </TouchableOpacity>
                </View>
              ) : (
                <>
                  <Text style={styles.label}>Email Address</Text>
                  <View style={styles.inputRow}>
                    <Mail size={18} color={skyColors.textSecondary} />
                    <TextInput
                      value={email}
                      onChangeText={setEmail}
                      placeholder="you@example.com"
                      placeholderTextColor={skyColors.textTertiary}
                      keyboardType="email-address"
                      autoCapitalize="none"
                      style={styles.input}
                    />
                  </View>

                  <TouchableOpacity
                    onPress={handleReset}
                    disabled={isLoading}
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
                        <Text style={styles.ctaText}>Send Reset Link</Text>
                      )}
                    </LinearGradient>
                  </TouchableOpacity>
                </>
              )}
            </Animated.View>

            <View style={styles.footerRow}>
              <Text style={styles.footerText}>Remember your password?</Text>
              <TouchableOpacity onPress={() => router.push('/(auth)/sign-in' as any)}>
                <Text style={styles.footerLink}>Sign In</Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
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
    marginBottom: 28,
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
  },
  titleSection: { marginBottom: 22 },
  title: {
    fontFamily: skyFonts.bold,
    fontSize: 28,
    color: skyColors.textNavy,
    letterSpacing: -0.4,
  },
  subtitle: {
    fontFamily: skyFonts.regular,
    fontSize: 14,
    color: skyColors.textSecondary,
    marginTop: 6,
    lineHeight: 20,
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
  card: {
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
    marginBottom: 18,
  },
  input: {
    flex: 1,
    fontFamily: skyFonts.regular,
    fontSize: 15,
    color: skyColors.textNavy,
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
  successWrap: { alignItems: 'center', gap: 12, paddingVertical: 8 },
  successTitle: {
    fontFamily: skyFonts.bold,
    fontSize: 20,
    color: skyColors.textNavy,
  },
  successSubtitle: {
    fontFamily: skyFonts.regular,
    fontSize: 13.5,
    color: skyColors.textSecondary,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 6,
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
