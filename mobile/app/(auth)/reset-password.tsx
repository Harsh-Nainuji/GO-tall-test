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
import { CheckCircle2, ChevronLeft, Eye, EyeOff, Lock } from 'lucide-react-native';
import { useRouter } from 'expo-router';
import SkyRadialGlow from '../../components/sky/SkyRadialGlow';
import { useAuthStore } from '../../store/authStore';
import { useSafeLayout } from '../../hooks/useSafeLayout';
import { choreography, haptics } from '../../lib/animations';
import { skyColors, skyFonts } from '../../lib/theme';

export default function ResetPasswordScreen() {
  const router = useRouter();
  const safeLayout = useSafeLayout();
  const reduceMotion = useReducedMotion();
  const { updatePassword, isLoading, error, clearError } = useAuthStore();

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [isSuccess, setIsSuccess] = useState(false);

  const handleUpdate = async () => {
    setLocalError(null);
    clearError();

    if (password.length < 6) {
      setLocalError('Password must be at least 6 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setLocalError('Passwords do not match.');
      return;
    }

    haptics.ctaPress();
    const res = await updatePassword(password);
    if (!res.success) {
      setLocalError(res.error || 'Password update failed.');
      return;
    }

    setIsSuccess(true);
    haptics.success();
  };

  const displayedError = localError || error;

  return (
    <View style={styles.container}>
      <StatusBar style="dark" />
      <SkyRadialGlow heightRatio={0.42} opacity={0.16} />
      <SafeAreaView style={{ flex: 1 }} edges={['top', 'left', 'right']}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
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
              <Text style={styles.title}>Set new password</Text>
              <Text style={styles.subtitle}>Create a secure password for your Tallgrame account.</Text>
            </Animated.View>

            {displayedError ? (
              <View style={styles.errorBox}>
                <Text style={styles.errorText}>{displayedError}</Text>
              </View>
            ) : null}

            <Animated.View
              entering={reduceMotion ? undefined : choreography.card(0)}
              style={styles.card}
            >
              {isSuccess ? (
                <View style={styles.successWrap}>
                  <CheckCircle2 size={44} color="#10B981" />
                  <Text style={styles.successTitle}>Password updated</Text>
                  <Text style={styles.successSubtitle}>
                    Your password has been changed. You can now sign in with your new password.
                  </Text>
                  <TouchableOpacity
                    onPress={() => router.replace('/(auth)/sign-in' as any)}
                    style={[styles.ctaWrapper, { width: '100%' }]}
                  >
                    <LinearGradient
                      colors={['#158DF2', '#3AA4FA']}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 0 }}
                      style={styles.ctaGradient}
                    >
                      <Text style={styles.ctaText}>Sign In</Text>
                    </LinearGradient>
                  </TouchableOpacity>
                </View>
              ) : (
                <>
                  <View style={styles.inputGroup}>
                    <Text style={styles.label}>New Password</Text>
                    <View style={styles.inputRow}>
                      <Lock size={18} color={skyColors.textSecondary} />
                      <TextInput
                        value={password}
                        onChangeText={setPassword}
                        placeholder="At least 6 characters"
                        placeholderTextColor={skyColors.textTertiary}
                        secureTextEntry={!showPassword}
                        style={styles.input}
                      />
                      <TouchableOpacity onPress={() => setShowPassword(!showPassword)}>
                        {showPassword ? (
                          <EyeOff size={18} color={skyColors.textSecondary} />
                        ) : (
                          <Eye size={18} color={skyColors.textSecondary} />
                        )}
                      </TouchableOpacity>
                    </View>
                  </View>

                  <View style={styles.inputGroup}>
                    <Text style={styles.label}>Confirm New Password</Text>
                    <View style={styles.inputRow}>
                      <Lock size={18} color={skyColors.textSecondary} />
                      <TextInput
                        value={confirmPassword}
                        onChangeText={setConfirmPassword}
                        placeholder="Repeat new password"
                        placeholderTextColor={skyColors.textTertiary}
                        secureTextEntry={!showPassword}
                        style={styles.input}
                      />
                    </View>
                  </View>

                  <TouchableOpacity
                    onPress={handleUpdate}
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
                        <Text style={styles.ctaText}>Update Password</Text>
                      )}
                    </LinearGradient>
                  </TouchableOpacity>
                </>
              )}
            </Animated.View>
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
  },
  errorBox: {
    backgroundColor: '#FEE2E2',
    borderWidth: 1,
    borderColor: '#FCA5A5',
    borderRadius: 14,
    padding: 12,
    marginBottom: 14,
  },
  errorText: {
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
});
