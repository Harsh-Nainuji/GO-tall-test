declare const require: any;
declare const __dirname: string;
const fs = require('fs');
const path = require('path');

import {
  colors,
  gradients,
  radii,
  shadows,
  typography,
  skyColors,
  skyGradients,
  skyRadii,
  skyShadows,
  skyFonts,
  skyTypography,
  skyTheme,
} from '../lib/theme';

describe('Phase 1: Coexisting Sky Theme & Reusable UI Components', () => {
  it('preserves all legacy theme tokens unchanged for existing screens', () => {
    expect(colors.blue600).toBe('#2563EB');
    expect(colors.slate900).toBe('#0F172A');
    expect(colors.slate50).toBe('#F8FAFC');
    expect(gradients.glowButton).toEqual(['#38BDF8', '#2563EB']);
    expect(radii.xl).toBe(24);
    expect(shadows.card.shadowColor).toBe('#0F172A');
    expect(typography.displayMetric.fontSize).toBe(38);
  });

  it('exposes the new Sky Clinical light design tokens and Outfit font mapping', () => {
    expect(skyColors.bgApp).toBe('#F3F8FF');
    expect(skyColors.primaryBlue).toBe('#158DF2');
    expect(skyColors.textNavy).toBe('#041E3A');
    expect(skyColors.surfaceWhite).toBe('#FFFFFF');
    expect(skyColors.surfaceTint).toBe('#EBF4FE');
    expect(skyGradients.primaryCta).toEqual(['#2B9BF7', '#158DF2']);
    expect(skyRadii.sheet).toBe(34);
    expect(skyShadows.cta.shadowColor).toBe('#158DF2');
    expect(skyFonts.regular).toBe('Outfit_400Regular');
    expect(skyFonts.bold).toBe('Outfit_700Bold');
    expect(skyTypography.heroTimer.fontFamily).toBe('Outfit_800ExtraBold');
    expect(skyTheme.colors).toBe(skyColors);
  });

  it('includes all Phase 1 UI component files and backward-compatible BottomSheet sky variant', () => {
    const uiDir = path.join(__dirname, '../components/ui');
    const expectedFiles = [
      'SkyCanvas.tsx',
      'ClinicalCard.tsx',
      'PrimaryPillButton.tsx',
      'SkyInput.tsx',
      'CircularProgressRing.tsx',
      'WeeklyDayStrip.tsx',
      'StateBanner.tsx',
      'BottomSheet.tsx',
    ];
    for (const file of expectedFiles) {
      expect(fs.existsSync(path.join(uiDir, file))).toBe(true);
    }

    const bottomSheetSrc = fs.readFileSync(path.join(uiDir, 'BottomSheet.tsx'), 'utf8');
    expect(bottomSheetSrc).toContain("variant?: 'default' | 'sky'");
    expect(bottomSheetSrc).toContain("variant = 'default'");
  });
});
