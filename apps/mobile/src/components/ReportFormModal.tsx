import { appAlert as Alert } from '../components/AlertProvider';
import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  Modal,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  ScrollView,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

interface ReportFormModalProps {
  visible: boolean;
  onClose: () => void;
  onSubmit: (reason: string, details?: string) => Promise<boolean>;
  reviewAuthorName?: string;
}

const REPORT_REASONS = [
  'Lenguaje inapropiado o insultos',
  'Spam o publicidad no deseada',
  'Información falsa o engañosa',
  'Acoso o contenido de odio',
  'Contenido fuera de tema',
  'Otro motivo',
];

export const ReportFormModal: React.FC<ReportFormModalProps> = ({
  visible,
  onClose,
  onSubmit,
  reviewAuthorName,
}) => {
  const [selectedReason, setSelectedReason] = useState<string>(REPORT_REASONS[0]);
  const [details, setDetails] = useState<string>('');
  const [submitting, setSubmitting] = useState<boolean>(false);

  useEffect(() => {
    if (visible) {
      setSelectedReason(REPORT_REASONS[0]);
      setDetails('');
      setSubmitting(false);
    }
  }, [visible]);

  const handleSubmit = async () => {
    if (!selectedReason) {
      Alert.alert('Selecciona un motivo', 'Por favor elige un motivo para el reporte.');
      return;
    }

    setSubmitting(true);
    try {
      const success = await onSubmit(selectedReason, details);
      if (success) {
        Alert.alert(
          'Reporte Enviado',
          'Gracias por tu ayuda. Un administrador revisará la reseña a la brevedad.',
          [{ text: 'Entendido', onPress: onClose }]
        );
      }
    } catch (err) {
      console.warn('Error enviando reporte:', err);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      animationType="slide"
      transparent={true}
      visible={visible}
      onRequestClose={onClose}
    >
      <View className="flex-1 justify-end bg-black/75">
        <View className="bg-[#1C1C1E] border-t border-[#333333] rounded-t-3xl p-5 max-h-[85%]">
          {/* Header del Modal */}
          <View className="flex-row justify-between items-center pb-4 border-b border-[#333333] mb-4">
            <View className="flex-row items-center space-x-2">
              <Ionicons name="flag-outline" size={20} color="#C1121F" />
              <View>
                <Text className="text-base font-bold font-sans text-[#F9F9F9]">
                  Reportar Reseña
                </Text>
                {reviewAuthorName ? (
                  <Text className="text-xs font-mono text-[#A7A7A7]">
                    Publicada por: {reviewAuthorName}
                  </Text>
                ) : null}
              </View>
            </View>

            <TouchableOpacity accessibilityRole="button"
              accessibilityLabel="Cerrar" onPress={onClose}
              disabled={submitting}
              className="bg-[#333333] p-1.5 rounded-full"
            >
              <Ionicons name="close" size={18} color="#A7A7A7" />
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} className="space-y-4 mb-4">
            {/* Opciones de Motivo */}
            <Text className="text-xs font-mono text-[#C1121F] uppercase font-bold tracking-wider">
              MOTIVO DEL REPORTE:
            </Text>

            <View className="space-y-2 mt-2">
              {REPORT_REASONS.map((reason) => {
                const isSelected = selectedReason === reason;
                return (
                  <TouchableOpacity accessibilityRole="button"
                    key={reason}
                    onPress={() => setSelectedReason(reason)}
                    className={`flex-row items-center justify-between p-3.5 rounded-xl border mb-2 ${
                      isSelected
                        ? 'bg-[#C1121F]/15 border-[#C1121F]'
                        : 'bg-[#333333]/40 border-[#333333]'
                    }`}
                  >
                    <Text
                      className={`text-xs font-mono font-medium flex-1 ${
                        isSelected ? 'text-[#F9F9F9]' : 'text-[#A7A7A7]'
                      }`}
                    >
                      {reason}
                    </Text>
                    <Ionicons
                      name={isSelected ? 'radio-button-on' : 'radio-button-off'}
                      size={18}
                      color={isSelected ? '#C1121F' : '#646464'}
                    />
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* Campo de Comentario Adicional */}
            <View className="mt-2">
              <Text className="text-xs font-mono text-[#A7A7A7] uppercase font-bold mb-1.5">
                DETALLES ADICIONALES (OPCIONAL):
              </Text>
              <TextInput
                value={details}
                onChangeText={setDetails}
                placeholder="Añade más detalles sobre por qué consideras inapropiada esta reseña..."
                placeholderTextColor="#646464"
                multiline={true}
                numberOfLines={3}
                textAlignVertical="top"
                className="bg-[#333333]/50 border border-[#333333] rounded-xl p-3 text-xs text-[#F9F9F9] font-sans min-h-[75px]"
              />
            </View>
          </ScrollView>

          {/* Botón Enviar */}
          <TouchableOpacity accessibilityRole="button"
            onPress={handleSubmit}
            disabled={submitting}
            className="bg-[#C1121F] active:bg-[#9E0D1B] p-3.5 rounded-xl flex-row justify-center items-center space-x-2"
          >
            {submitting ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <>
                <Ionicons name="send-outline" size={16} color="#FFFFFF" />
                <Text className="text-xs font-mono font-bold text-white uppercase tracking-wider">
                  ENVIAR REPORTE
                </Text>
              </>
            )}
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
};
