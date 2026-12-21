import React from 'react';
import {
  Modal,
  View,
  Text,
  ActivityIndicator,
  StyleSheet,
  Image,
  Platform,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { BlurView } from 'expo-blur';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { ShieldCheck } from 'lucide-react-native';

interface AuthLoadingOverlayProps {
  visible: boolean;
  title?: string;
  subtitle?: string;
}

/**
 * Polished Tallgrame full-screen initialization overlay displayed while verifying credentials,
 * restoring paid RevenueCat/Supabase entitlements, and hydrating biometric history.
 */
export default function AuthLoadingOverlay({
  visible,
  title = 'Signing in to Tallgrame',
  subtitle = 'Syncing your profile, subscription, and daily history...',
}: AuthLoadingOverlayProps) {
  if (!visible) return null;

  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent>
      <View style={styles.backdrop}>
        {Platform.OS === 'ios' && (
          <BlurView intensity={35} tint="light" style={StyleSheet.absoluteFill} />
        )}
        <Animated.View
          entering={FadeIn.duration(220)}
          exiting={FadeOut.duration(180)}
          style={styles.card}
        >
          <View style={styles.logoHalo}>
            <LinearGradient
              colors={['#EFF6FF', '#DBEAFE']}
              style={styles.logoInner}
            >
              <Image
                source={require('../assets/icon.png')}
                style={styles.logoImg}
                resizeMode="cover"
              />
            </LinearGradient>
          </View>

          <ActivityIndicator size="large" color="#158DF2" style={styles.spinner} />

          <Text style={styles.title}>{title}</Text>
          <Text style={styles.subtitle}>{subtitle}</Text>

          <View style={styles.securityPill}>
            <ShieldCheck size={13} color="#10B981" />
            <Text style={styles.securityText}>Encrypted Cloud &amp; Entitlement Sync</Text>
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(243, 248, 255, 0.86)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
  },
  card: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: '#FFFFFF',
    borderRadius: 26,
    paddingVertical: 28,
    paddingHorizontal: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2EEFC',
    shadowColor: '#158DF2',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.22,
    shadowRadius: 24,
    elevation: 12,
  },
  logoHalo: {
    width: 72,
    height: 72,
    borderRadius: 24,
    backgroundColor: '#EFF6FF',
    padding: 4,
    marginBottom: 16,
  },
  logoInner: {
    width: '100%',
    height: '100%',
    borderRadius: 20,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoImg: {
    width: '100%',
    height: '100%',
  },
  spinner: {
    marginBottom: 14,
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
    textAlign: 'center',
    letterSpacing: -0.3,
    marginBottom: 6,
  },
  subtitle: {
    fontSize: 13,
    fontWeight: '500',
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 19,
    marginBottom: 18,
  },
  securityPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#F0FDF4',
    borderWidth: 1,
    borderColor: '#BBF7D0',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 9999,
  },
  securityText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#15803D',
  },
});
