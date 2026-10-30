import React from 'react';
import { Modal, View, Text, TouchableOpacity, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';

export type AlertType = 'success' | 'confirm' | 'danger' | 'info' | 'logout';

export interface OpiCarAlertConfig {
  visible: boolean;
  type?: AlertType;
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  onConfirm?: () => void;
  onCancel?: () => void;
  loading?: boolean;
}

interface OpiCarAlertModalProps extends OpiCarAlertConfig {
  onClose: () => void;
}

export const OpiCarAlertModal: React.FC<OpiCarAlertModalProps> = ({
  visible,
  type = 'info',
  title,
  message,
  confirmText = 'ACEPTAR',
  cancelText = 'CANCELAR',
  onConfirm,
  onCancel,
  onClose,
  loading = false,
}) => {
  if (!visible) return null;

  const isConfirm = type === 'confirm' || type === 'danger' || type === 'logout' || !!onCancel;

  const getIcon = () => {
    switch (type) {
      case 'success':
        return { name: 'checkmark-circle-outline' as const, color: '#10B981', bg: 'bg-[#10B981]/15 border-[#10B981]/40' };
      case 'danger':
      case 'confirm':
        return { name: 'alert-circle-outline' as const, color: '#E6192E', bg: 'bg-[#E6192E]/15 border-[#E6192E]/40' };
      case 'logout':
        return { name: 'log-out-outline' as const, color: '#E6192E', bg: 'bg-[#E6192E]/15 border-[#E6192E]/40' };
      case 'info':
      default:
        return { name: 'information-circle-outline' as const, color: '#E6192E', bg: 'bg-[#E6192E]/15 border-[#E6192E]/40' };
    }
  };

  const iconInfo = getIcon();

  const handleConfirmAction = () => {
    if (onConfirm) {
      onConfirm();
    } else {
      onClose();
    }
  };

  const handleCancelAction = () => {
    if (onCancel) onCancel();
    else onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View className="flex-1 bg-black/80 items-center justify-center px-6 z-50">
        <View className="w-full max-w-sm bg-[#121212] border border-[#2B2B2B] rounded-3xl p-6 shadow-2xl items-center relative overflow-hidden">
          {/* Fondo degradado suave en parte superior */}
          <LinearGradient
            colors={['#1F1F1F', '#121212']}
            start={{ x: 0, y: 0 }}
            end={{ x: 0, y: 1 }}
            style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 90, opacity: 0.5 }}
          />

          {/* Icono Principal con Anillo Brillante */}
          <View className={`w-16 h-16 rounded-full border items-center justify-center mb-4 mt-2 ${iconInfo.bg} shadow-lg`}>
            <Ionicons name={iconInfo.name} size={34} color={iconInfo.color} />
          </View>

          {/* Título Elegante */}
          <Text className="text-lg font-extrabold font-sans text-[#F9F9F9] text-center tracking-tight mb-2 uppercase">
            {title}
          </Text>

          {/* Mensaje Descriptivo */}
          <Text className="text-xs font-sans text-[#A7A7A7] text-center leading-relaxed mb-6 px-1">
            {message}
          </Text>

          {/* Botones de Acción */}
          {isConfirm ? (
            <View className="w-full flex-row items-center space-x-3">
              <TouchableOpacity accessibilityRole="button"
                onPress={handleCancelAction}
                disabled={loading}
                className="flex-1 bg-[#222222] active:bg-[#2F2F2F] border border-[#333333] py-3.5 rounded-2xl items-center justify-center mr-1.5"
              >
                <Text className="text-xs font-sans font-extrabold text-[#A7A7A7] uppercase tracking-wider">
                  {cancelText}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity accessibilityRole="button"
                onPress={handleConfirmAction}
                disabled={loading}
                className="flex-1 bg-[#E6192E] active:bg-[#B80F1E] py-3.5 rounded-2xl items-center justify-center ml-1.5 shadow-xl"
              >
                {loading ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text className="text-xs font-sans font-extrabold text-white uppercase tracking-wider">
                    {confirmText}
                  </Text>
                )}
              </TouchableOpacity>
            </View>
          ) : (
            <TouchableOpacity accessibilityRole="button"
              onPress={handleConfirmAction}
              disabled={loading}
              className="w-full bg-[#E6192E] active:bg-[#B80F1E] py-3.5 rounded-2xl items-center justify-center shadow-xl"
            >
              {loading ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Text className="text-xs font-sans font-extrabold text-white uppercase tracking-wider">
                  {confirmText}
                </Text>
              )}
            </TouchableOpacity>
          )}
        </View>
      </View>
    </Modal>
  );
};
