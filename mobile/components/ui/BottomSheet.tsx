import React, { useEffect, useState } from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Dimensions,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  TouchableWithoutFeedback,
  useWindowDimensions,
} from 'react-native';
import Animated, {
  FadeIn,
  FadeOut,
  SlideInDown,
  SlideOutDown,
} from 'react-native-reanimated';
import { X } from 'lucide-react-native';
import GlassCard from './GlassCard';
import { colors, skyColors, skyFonts, skyRadii, skyShadows } from '../../lib/theme';
import { haptics } from '../../lib/animations';

const { height: SCREEN_HEIGHT } = Dimensions.get('window');
const MAX_SHEET_HEIGHT = SCREEN_HEIGHT * 0.85;

export interface BottomSheetProps {
  visible: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  children: React.ReactNode;
  showCloseButton?: boolean;
  scrollable?: boolean;
  footer?: React.ReactNode;
  testID?: string;
  variant?: 'default' | 'sky';
}

export default function BottomSheet({
  visible,
  onClose,
  title,
  subtitle,
  children,
  showCloseButton = true,
  scrollable = true,
  footer,
  testID,
  variant = 'default',
}: BottomSheetProps) {
  const isSky = variant === 'sky';
  const { height: windowHeight } = useWindowDimensions();
  const [keyboardHeight, setKeyboardHeight] = useState(0);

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

  if (!visible) return null;

  const handleClose = () => {
    Keyboard.dismiss();
    haptics.selection();
    onClose();
  };

  // Shrink sheet max height dynamically when the software keyboard is open so scrolling reaches every bottom field
  const effectiveMaxHeight =
    keyboardHeight > 0
      ? Math.min(windowHeight * 0.85, Math.max(240, windowHeight - keyboardHeight - 44))
      : windowHeight * 0.85;

  return (
    <Modal
      transparent
      visible={visible}
      animationType="none"
      onRequestClose={handleClose}
      statusBarTranslucent
      testID={testID}
    >
      {/* KeyboardAvoidingView + explicit Android keyboard inset keeps the sheet comfortably above the keyboard */}
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={[
          styles.keyboardContainer,
          Platform.OS === 'android' && keyboardHeight > 0
            ? { paddingBottom: keyboardHeight }
            : null,
        ]}
      >
        {/* Dim overlay — tapping it dismisses the sheet */}
        <TouchableWithoutFeedback onPress={handleClose}>
          <Animated.View
            entering={FadeIn.duration(250)}
            exiting={FadeOut.duration(200)}
            style={styles.backdrop}
          />
        </TouchableWithoutFeedback>

        {/* Animated sheet — pinned to the bottom */}
        <Animated.View
          entering={SlideInDown.duration(350)}
          exiting={SlideOutDown.duration(280)}
          style={[
            styles.sheetWrapper,
            isSky && styles.skySheetWrapper,
            { maxHeight: effectiveMaxHeight },
          ]}
        >
          {isSky ? (
            <View
              style={[
                styles.skySheetCard,
                { maxHeight: effectiveMaxHeight },
              ]}
            >
              {/* Header */}
              {(title || showCloseButton) && (
                <View style={[styles.header, styles.skyHeader]}>
                  <View style={styles.skyHeadSpacer} />
                  <View style={[styles.headerTextWrapper, styles.skyHeaderTextWrapper]}>
                    {title ? (
                      <Text style={[styles.title, styles.skyTitle]}>{title}</Text>
                    ) : null}
                    {subtitle ? (
                      <Text style={[styles.subtitle, styles.skySubtitle]}>{subtitle}</Text>
                    ) : null}
                  </View>

                  {showCloseButton && (
                    <TouchableOpacity
                      onPress={handleClose}
                      hitSlop={{ top: 20, bottom: 20, left: 20, right: 20 }}
                      style={[styles.closeButton, styles.skyCloseButton]}
                      accessibilityLabel="Close dialog"
                      accessibilityRole="button"
                    >
                      <X size={18} color={skyColors.textNavy} strokeWidth={2.4} />
                    </TouchableOpacity>
                  )}
                </View>
              )}

              {/* Body */}
              {scrollable ? (
                <ScrollView
                  style={styles.scrollArea}
                  contentContainerStyle={[
                    styles.scrollContent,
                    keyboardHeight > 0 ? { paddingBottom: 36 } : null,
                  ]}
                  showsVerticalScrollIndicator={true}
                  nestedScrollEnabled={true}
                  keyboardShouldPersistTaps="handled"
                  automaticallyAdjustKeyboardInsets={true}
                >
                  {children}
                </ScrollView>
              ) : (
                <View style={styles.staticContent}>{children}</View>
              )}

              {/* Optional persistent footer */}
              {footer && (
                <View style={[styles.footer, styles.skyFooter]}>{footer}</View>
              )}
            </View>
          ) : (
            <GlassCard
              style={[
                styles.sheetCard,
                { maxHeight: effectiveMaxHeight },
              ]}
            >
              {/* Header */}
              {(title || showCloseButton) && (
                <View style={styles.header}>
                  <View style={styles.headerTextWrapper}>
                    {title ? <Text style={styles.title}>{title}</Text> : null}
                    {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
                  </View>

                  {showCloseButton && (
                    <TouchableOpacity
                      onPress={handleClose}
                      hitSlop={{ top: 20, bottom: 20, left: 20, right: 20 }}
                      style={styles.closeButton}
                      accessibilityLabel="Close dialog"
                      accessibilityRole="button"
                    >
                      <X size={20} color={colors.slate600} strokeWidth={2.4} />
                    </TouchableOpacity>
                  )}
                </View>
              )}

              {/* Body */}
              {scrollable ? (
                <ScrollView
                  style={styles.scrollArea}
                  contentContainerStyle={[
                    styles.scrollContent,
                    keyboardHeight > 0 ? { paddingBottom: 36 } : null,
                  ]}
                  showsVerticalScrollIndicator={true}
                  nestedScrollEnabled={true}
                  keyboardShouldPersistTaps="handled"
                  automaticallyAdjustKeyboardInsets={true}
                >
                  {children}
                </ScrollView>
              ) : (
                <View style={styles.staticContent}>{children}</View>
              )}

              {/* Optional persistent footer */}
              {footer && <View style={styles.footer}>{footer}</View>}
            </GlassCard>
          )}
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  keyboardContainer: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
  },
  sheetWrapper: {
    width: '100%',
    maxHeight: MAX_SHEET_HEIGHT,
    // Anchors the sheet to the very bottom of the available space
    bottom: 0,
    paddingHorizontal: 12,
    paddingBottom: Platform.OS === 'ios' ? 24 : 16,
  },
  sheetCard: {
    maxHeight: MAX_SHEET_HEIGHT,
    borderRadius: 28,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
    overflow: 'hidden',
    backgroundColor: 'rgba(255, 255, 255, 0.88)',
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.95)',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.slate200,
  },
  headerTextWrapper: {
    flex: 1,
    paddingRight: 12,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.slate900,
    letterSpacing: -0.3,
  },
  subtitle: {
    fontSize: 12,
    color: colors.slate400,
    marginTop: 2,
    fontWeight: '500',
  },
  closeButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.slate100,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollArea: {
    flexShrink: 1,
  },
  scrollContent: {
    padding: 20,
    paddingBottom: 28,
  },
  staticContent: {
    padding: 20,
  },
  footer: {
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.slate200,
    backgroundColor: 'rgba(255, 255, 255, 0.60)',
  },
  skySheetWrapper: {
    paddingHorizontal: 0,
    paddingBottom: 0,
  },
  skySheetCard: {
    borderRadius: 0,
    borderTopLeftRadius: skyRadii.sheet,
    borderTopRightRadius: skyRadii.sheet,
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
    backgroundColor: skyColors.surfaceWhite,
    borderWidth: 1,
    borderColor: skyColors.borderSubtle,
    ...skyShadows.nav,
  },
  skyHeadSpacer: {
    width: 34,
  },
  skyHeader: {
    borderBottomWidth: 0,
    paddingTop: 20,
    paddingBottom: 6,
  },
  skyHeaderTextWrapper: {
    paddingRight: 0,
    alignItems: 'center',
  },
  skyTitle: {
    fontFamily: skyFonts.extraBold,
    fontSize: 18,
    color: skyColors.textNavy,
    letterSpacing: -0.3,
  },
  skySubtitle: {
    fontFamily: skyFonts.regular,
    fontSize: 13,
    color: skyColors.textSecondary,
  },
  skyCloseButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: skyColors.bgApp,
    borderWidth: 1,
    borderColor: skyColors.borderSubtle,
  },
  skyFooter: {
    borderTopColor: skyColors.borderSubtle,
    backgroundColor: skyColors.surfaceWhite,
  },
});
