import React from 'react';
import { Modal, StyleSheet, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { X } from 'lucide-react-native';
import AICoachScreen from './screens/AICoachScreen';
import { skyColors } from '../lib/theme';

interface AIChatModalProps {
  visible: boolean;
  onClose: () => void;
}

/**
 * Shared light sky-theme modal shell reusing AICoachScreen directly
 * so prompt chips, quota enforcement, and styling stay 100% unified.
 */
export default function AIChatModal({ visible, onClose }: AIChatModalProps) {
  if (!visible) return null;

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="fullScreen" onRequestClose={onClose}>
      <View style={styles.root}>
        <AICoachScreen showBackButton={false} isTabScreen={false} />
        <SafeAreaView style={styles.closeOverlay} edges={['top', 'right']} pointerEvents="box-none">
          <TouchableOpacity
            onPress={onClose}
            style={styles.closeBtn}
            accessibilityRole="button"
            accessibilityLabel="Close AI Coach"
          >
            <X size={20} color={skyColors.textNavy} />
          </TouchableOpacity>
        </SafeAreaView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: skyColors.bgApp,
  },
  closeOverlay: {
    position: 'absolute',
    top: 8,
    right: 16,
    zIndex: 20,
  },
  closeBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: skyColors.borderInput,
    shadowColor: '#041E3A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 4,
  },
});
