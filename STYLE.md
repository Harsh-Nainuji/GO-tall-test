# Tallgrame (GoTall) — Master Documentation & Engineering Entry Point (`STYLE.md`)

> **Brand Name:** Tallgrame (`com.tallgrame.app`, scheme `tallgrame://`, slug `gotall`)
> **Consolidated Documentation Suite (`docs/`):**
> - **Product Vision, Architecture, Tech Stack & Feature Matrix:** [docs/PRODUCT_AND_FEATURES.md](file:///c:/Users/harsh/Downloads/go-tall-app-shell/docs/PRODUCT_AND_FEATURES.md)
> - **Design System, Styling Tokens, Mobile Screens & Web Admin UI:** [docs/UI_AND_STYLE.md](file:///c:/Users/harsh/Downloads/go-tall-app-shell/docs/UI_AND_STYLE.md)
> - **Formulas, AI Logic, State Sync, Entitlements & Engineering Log:** [docs/LOGIC_AND_MEMORY.md](file:///c:/Users/harsh/Downloads/go-tall-app-shell/docs/LOGIC_AND_MEMORY.md)
> - **Database Schema, Migrations, RLS & Store Compliance:** [docs/SECURITY.md](file:///c:/Users/harsh/Downloads/go-tall-app-shell/docs/SECURITY.md)
> - **AI Usage & Token Cost Calculator:** [docs/AI_USAGE_AND_TOKEN_COSTS.md](file:///c:/Users/harsh/Downloads/go-tall-app-shell/docs/AI_USAGE_AND_TOKEN_COSTS.md)
> - **Owner Operations Guide & Running Costs:** [docs/CLIENT_GUIDE_AND_COSTS.md](file:///c:/Users/harsh/Downloads/go-tall-app-shell/docs/CLIENT_GUIDE_AND_COSTS.md)
> - **Environment Variables, API Keys & Build Guide:** [docs/FREE_API_KEYS.md](file:///c:/Users/harsh/Downloads/go-tall-app-shell/docs/FREE_API_KEYS.md)

## Quick Technology Stack Summary

| Layer | Language / Runtime | Primary Libraries |
|---|---|---|
| **Mobile App (`mobile/`)** | TypeScript `~6.0.3`, React `19.3.0`, React Native `0.88.1` | Expo `~58.0.23`, Expo Router `~58.0.30`, Zustand `^5.0.3`, AsyncStorage `2.2.0`, Reanimated `4.7.1`, NativeWind `^4.1.23`, Lucide React Native `^0.475.0`, RevenueCat (`react-native-purchases` `11.1.1`), Supabase JS `^2.48.0`, Expo Speech `~58.0.4`, Expo Haptics `~58.0.7`, Expo Video `~58.0.14`, React Native SVG `15.16.0` |
| **Web Admin (`/` root)** | TypeScript `5.7.3`, React `^19`, Next.js `^16.4.6` (App Router) | Tailwind CSS `^3.4.19`, Framer Motion `^12.42.0`, Lucide React `^1.16.0`, Supabase JS `^2.119.0`, Base UI / shadcn |
| **Backend & Database** | PostgreSQL (Supabase), SQL Migrations (`supabase/`) | Supabase Auth + `handle_new_user` trigger, PostgREST + Row-Level Security (RLS), `sync_verified_subscription` RPC, Supabase Storage (`exercise-media`) |
| **External Services** | REST / Native SDKs | Google Gemini (`gemini-3.5-flash-lite` cascade), RevenueCat (`testing_pro` entitlement), Resend (`/api/send-email`), EAS Build (Android APK & iOS IPA/TestFlight) |
