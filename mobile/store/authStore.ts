import { Platform } from 'react-native';
import { create } from 'zustand';
import { Session, User } from '@supabase/supabase-js';
import * as WebBrowser from 'expo-web-browser';
import * as AppleAuthentication from 'expo-apple-authentication';
import * as Crypto from 'expo-crypto';
import * as AuthSession from 'expo-auth-session';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { logError } from '../lib/logger';
import { useAppStore } from '../lib/store';
import { logoutRevenueCat } from '../lib/revenuecat';
import { OAUTH_REDIRECT_URI, parseOAuthCallbackUrl } from '../lib/oauth-helpers';
import { useWaterStore } from './waterStore';

WebBrowser.maybeCompleteAuthSession();

interface AuthState {
  session: Session | null;
  user: User | null;
  isLoading: boolean;
  error: string | null;
  isInitialized: boolean;

  initialize: () => Promise<void>;
  signInWithEmail: (email: string, pass: string) => Promise<{ success: boolean; error?: string }>;
  signUpWithEmail: (email: string, pass: string, name?: string) => Promise<{ success: boolean; error?: string }>;
  signInWithOAuth: (provider: 'google' | 'apple') => Promise<{ success: boolean; error?: string }>;
  signOut: () => Promise<void>;
  sendPasswordReset: (email: string) => Promise<{ success: boolean; error?: string }>;
  updatePassword: (newPassword: string) => Promise<{ success: boolean; error?: string }>;
  clearError: () => void;
}

/** Ensures a profile row exists in Supabase without ever overwriting existing biometrics or plan */
async function ensureProfileRow(user: User, fallbackName?: string) {
  try {
    const { data: existingProfile } = await supabase
      .from('profiles')
      .select('id')
      .eq('id', user.id)
      .maybeSingle();

    if (!existingProfile) {
      await supabase.from('profiles').insert({
        id: user.id,
        user_id: user.id,
        email: user.email,
        name:
          fallbackName?.trim() ||
          user.user_metadata?.display_name ||
          user.user_metadata?.full_name ||
          user.user_metadata?.name ||
          user.email?.split('@')[0] ||
          'User',
        gender: 'Male',
        age: 17,
        current_height: 172.4,
        predicted_height: 182.0,
        potential_gain: 9.6,
        growth_plate_status: 'Open (Accelerated)',
        streak_days: 0,
        subscription_tier: 'Free',
        is_premium: false,
        active_plan_id: 'plan_free',
      });
    }
  } catch (profileErr) {
    console.warn('Could not auto-create profile row:', profileErr);
  }
}

export const useAuthStore = create<AuthState>((set) => ({
  session: null,
  user: null,
  isLoading: false,
  error: null,
  isInitialized: false,

  initialize: async () => {
    if (!isSupabaseConfigured()) {
      set({ isInitialized: true });
      return;
    }

    try {
      const { data: { session } } = await supabase.auth.getSession();
      set({ session, user: session?.user ?? null, isInitialized: true });

      supabase.auth.onAuthStateChange((_event, nextSession) => {
        set({ session: nextSession, user: nextSession?.user ?? null });
      });
    } catch (err: any) {
      logError('Auth initialization failed', err);
      set({ isInitialized: true });
    }
  },

  signInWithEmail: async (email: string, pass: string) => {
    set({ isLoading: true, error: null });
    if (!isSupabaseConfigured()) {
      set({ isLoading: false });
      return { success: true };
    }

    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password: pass,
      });

      if (error) {
        set({ error: error.message, isLoading: false });
        return { success: false, error: error.message };
      }

      set({ session: data.session, user: data.user, isLoading: false });
      if (data.user) await ensureProfileRow(data.user);
      return { success: true };
    } catch (err: any) {
      const message = err?.message || 'Sign in failed';
      set({ error: message, isLoading: false });
      return { success: false, error: message };
    }
  },

  signUpWithEmail: async (email: string, pass: string, name?: string) => {
    set({ isLoading: true, error: null });
    if (!isSupabaseConfigured()) {
      set({ isLoading: false });
      return { success: true };
    }

    try {
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password: pass,
        options: {
          data: {
            display_name: name?.trim() || email.split('@')[0],
          },
        },
      });

      if (error) {
        set({ error: error.message, isLoading: false });
        return { success: false, error: error.message };
      }

      set({ session: data.session, user: data.user, isLoading: false });
      if (data.user) await ensureProfileRow(data.user, name);
      return { success: true };
    } catch (err: any) {
      const message = err?.message || 'Sign up failed';
      set({ error: message, isLoading: false });
      return { success: false, error: message };
    }
  },

  signInWithOAuth: async (provider) => {
    set({ isLoading: true, error: null });
    if (!isSupabaseConfigured()) {
      const msg = 'Authentication service is not configured.';
      set({ isLoading: false, error: msg });
      return { success: false, error: msg };
    }

    try {
      // 1. Native Sign in with Apple on iOS (Apple Guideline 4.8 compliant)
      if (provider === 'apple' && Platform.OS === 'ios') {
        const available = await AppleAuthentication.isAvailableAsync();
        if (available) {
          const rawNonce = `${Date.now()}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
          const hashedNonce = await Crypto.digestStringAsync(
            Crypto.CryptoDigestAlgorithm.SHA256,
            rawNonce
          );
          const credential = await AppleAuthentication.signInAsync({
            requestedScopes: [
              AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
              AppleAuthentication.AppleAuthenticationScope.EMAIL,
            ],
            nonce: hashedNonce,
          });

          if (!credential.identityToken) {
            throw new Error('Apple did not return an identity token.');
          }

          const { data, error } = await supabase.auth.signInWithIdToken({
            provider: 'apple',
            token: credential.identityToken,
            nonce: rawNonce,
          });

          if (error) throw error;

          const appleFullName = [
            credential.fullName?.givenName,
            credential.fullName?.familyName,
          ]
            .filter(Boolean)
            .join(' ')
            .trim();

          set({ session: data.session, user: data.user, isLoading: false });
          if (data.user) await ensureProfileRow(data.user, appleFullName || undefined);
          return { success: true };
        }
      }

      // 2. Web platform OAuth redirect
      if (Platform.OS === 'web') {
        const redirectTo =
          typeof window !== 'undefined'
            ? `${window.location.origin}/(tabs)/home`
            : OAUTH_REDIRECT_URI;
        const { error } = await supabase.auth.signInWithOAuth({
          provider,
          options: { redirectTo },
        });
        if (error) throw error;
        set({ isLoading: false });
        return { success: true };
      }

      // 3. Cross-platform mobile OAuth via system browser (works in Expo Go & standalone builds)
      const redirectTo = AuthSession.makeRedirectUri({
        scheme: 'tallgrame',
        path: 'auth/callback',
      }) || OAUTH_REDIRECT_URI;

      const { data, error } = await supabase.auth.signInWithOAuth({
        provider,
        options: {
          redirectTo,
          skipBrowserRedirect: true,
        },
      });
      if (error || !data?.url) {
        throw error || new Error(`Unable to start ${provider} sign-in.`);
      }

      const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
      if (result.type !== 'success' || !result.url) {
        set({ isLoading: false });
        return { success: false, error: 'Sign-in was cancelled.' };
      }

      const parsed = parseOAuthCallbackUrl(result.url);
      if (parsed.error) {
        throw new Error(parsed.errorDescription || parsed.error);
      }

      let activeSession: Session | null = null;
      let activeUser: User | null = null;

      if (parsed.code) {
        const { data: exchanged, error: exErr } = await supabase.auth.exchangeCodeForSession(parsed.code);
        if (exErr) throw exErr;
        activeSession = exchanged.session;
        activeUser = exchanged.user;
      } else if (parsed.accessToken && parsed.refreshToken) {
        const { data: sessionData, error: sessErr } = await supabase.auth.setSession({
          access_token: parsed.accessToken,
          refresh_token: parsed.refreshToken,
        });
        if (sessErr) throw sessErr;
        activeSession = sessionData.session;
        activeUser = sessionData.user;
      } else {
        throw new Error('No authentication session returned from provider.');
      }

      set({ session: activeSession, user: activeUser, isLoading: false });
      if (activeUser) await ensureProfileRow(activeUser);
      return { success: true };
    } catch (err: any) {
      if (err?.code === 'ERR_REQUEST_CANCELED') {
        set({ isLoading: false });
        return { success: false, error: 'Sign-in was cancelled.' };
      }
      const message = err?.message || `${provider} sign in failed`;
      set({ error: message, isLoading: false });
      return { success: false, error: message };
    }
  },

  signOut: async () => {
    set({ isLoading: true, error: null });
    logoutRevenueCat().catch(() => {});
    if (isSupabaseConfigured()) {
      try {
        await supabase.auth.signOut();
      } catch (err: any) {
        logError('Sign out error', err);
      }
    }
    // Reset ONLY local session state; never overwrite persisted Supabase subscription
    useAppStore.getState().resetAccountData(false);
    useWaterStore.getState().resetWaterData();
    useAppStore.setState({
      user: null,
      isPremium: false,
      subscriptionTier: 'Free',
      activePlanId: 'plan_free',
      subscriptionSyncStatus: 'idle',
      pendingSubscriptionSync: null,
      pendingRegistration: null,
    });
    set({ session: null, user: null, isLoading: false });
  },

  sendPasswordReset: async (email: string) => {
    set({ isLoading: true, error: null });
    if (!isSupabaseConfigured()) {
      set({ isLoading: false });
      return { success: true };
    }

    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim());
      if (error) {
        set({ error: error.message, isLoading: false });
        return { success: false, error: error.message };
      }
      set({ isLoading: false });
      return { success: true };
    } catch (err: any) {
      const message = err?.message || 'Password reset failed';
      set({ error: message, isLoading: false });
      return { success: false, error: message };
    }
  },

  updatePassword: async (newPassword: string) => {
    set({ isLoading: true, error: null });
    if (!isSupabaseConfigured()) {
      set({ isLoading: false });
      return { success: true };
    }

    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) {
        set({ error: error.message, isLoading: false });
        return { success: false, error: error.message };
      }
      set({ isLoading: false });
      return { success: true };
    } catch (err: any) {
      const message = err?.message || 'Password update failed';
      set({ error: message, isLoading: false });
      return { success: false, error: message };
    }
  },

  clearError: () => set({ error: null }),
}));
