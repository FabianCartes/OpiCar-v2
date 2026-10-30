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
import { OpiCarAlertModal, OpiCarAlertConfig } from './OpiCarAlertModal';

interface ReviewFormModalProps {
  visible: boolean;
  onClose: () => void;
  onSubmit: (rating: number, comment: string, targetYear: number | null) => Promise<boolean>;
  onDelete?: () => Promise<void>;
  availableYears: number[];
  currentActiveYear: number;
  initialRating?: number;
  initialComment?: string;
  initialYear?: number | null;
  isEditing?: boolean;
}

export const ReviewFormModal: React.FC<ReviewFormModalProps> = ({
  visible,
  onClose,
  onSubmit,
  onDelete,
  availableYears,
  currentActiveYear,
  initialRating = 5,
  initialComment = '',
  initialYear,
  isEditing = false,
}) => {
  const [rating, setRating] = useState<number>(initialRating);
  const [comment, setComment] = useState<string>(initialComment);
  const [chosenYear, setChosenYear] = useState<number | null>(
    initialYear !== undefined ? initialYear : currentActiveYear
  );
  const [loading, setLoading] = useState<boolean>(false);
  const [deleting, setDeleting] = useState<boolean>(false);

  // Estado para alertas personalizadas OpiCar
  const [alertConfig, setAlertConfig] = useState<OpiCarAlertConfig>({
    visible: false,
    title: '',
    message: '',
  });

  // Solo inicializar el estado del formulario cuando el modal se abre
  useEffect(() => {
    if (visible) {
      setRating(initialRating);
      setComment(initialComment);
      setChosenYear(initialYear !== undefined ? initialYear : currentActiveYear);
    }
  }, [visible]);

  const handleSubmit = async () => {
    if (!comment.trim()) {
      setAlertConfig({
        visible: true,
        type: 'danger',
        title: 'FALTA OPINIÓN',
        message: 'Ingresa al menos unas palabras sobre tu experiencia con el vehículo.',
        onConfirm: () => setAlertConfig((prev) => ({ ...prev, visible: false })),
      });
      return;
    }

    setLoading(true);
    try {
      const success = await onSubmit(rating, comment.trim(), chosenYear);
      if (success) {
        onClose();
      }
    } catch (e) {
      console.warn('Error publicando reseña:', e);
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = () => {
    if (!onDelete) return;
    setAlertConfig({
      visible: true,
      type: 'confirm',
      title: '¿ELIMINAR RESEÑA?',
      message: '¿Estás seguro de que deseas eliminar tu opinión sobre este modelo?',
      confirmText: 'ELIMINAR',
      cancelText: 'CANCELAR',
      onConfirm: async () => {
        setAlertConfig((prev) => ({ ...prev, loading: true }));
        setDeleting(true);
        try {
          await onDelete();
          setAlertConfig(prev=>({...prev,visible:false,loading:false}));
          onClose();
        } catch {
          setAlertConfig({visible:true,type:'info',title:'No se pudo eliminar',message:'El servidor no confirmó el cambio. Inténtalo nuevamente.',onConfirm:()=>setAlertConfig(prev=>({...prev,visible:false}))});
        } finally { setDeleting(false); }
      },
    });
  };

  return (
    <Modal
      animationType="slide"
      transparent={true}
      visible={visible}
      onRequestClose={onClose}
    >
      <View className="flex-1 justify-end bg-black/80">
        <View className="bg-[#1A1A1A] border-t border-[#333333] p-6 rounded-t-3xl shadow-2xl max-h-[90%]">
          {/* Header */}
          <View className="flex-row justify-between items-center mb-4">
            <View className="flex-row items-center space-x-1.5">
              <Ionicons name={isEditing ? 'pencil-outline' : 'create-outline'} size={16} color="#C1121F" />
              <Text className="text-base font-bold font-mono text-[#F9F9F9] uppercase">
                {isEditing ? 'EDITAR TU RESEÑA' : 'ESCRIBIR RESEÑA'}
              </Text>
            </View>
            <TouchableOpacity accessibilityRole="button"
              accessibilityLabel="Cerrar" onPress={onClose}
              className="w-8 h-8 rounded-full bg-[#333333] items-center justify-center"
            >
              <Ionicons name="close" size={16} color="#A7A7A7" />
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false}>
            {/* Calificación en Estrellas */}
            <Text className="text-xs font-mono text-[#A7A7A7] uppercase mb-2">
              CALIFICACIÓN GENERAL:
            </Text>
            <View className="flex-row justify-center space-x-3 mb-5 py-2 bg-[#000000]/60 rounded-xl border border-[#333333]">
              {[1, 2, 3, 4, 5].map((star) => (
                <TouchableOpacity accessibilityRole="button"
                  key={star}
                  accessibilityLabel={`${star} ${star === 1 ? 'estrella' : 'estrellas'}`} accessibilityState={{selected: rating === star}} onPress={() => setRating(star)}
                  className="p-2"
                >
                  <Ionicons
                    name={star <= rating ? 'star' : 'star-outline'}
                    size={24}
                    color="#FFB703"
                  />
                </TouchableOpacity>
              ))}
            </View>

            {/* Selector de Año / Modelo General */}
            <Text className="text-xs font-mono text-[#A7A7A7] uppercase mb-2">
              ¿A QUÉ AÑO O VERSIÓN CORRESPONDE TU EXPERIENCIA?
            </Text>

            <ScrollView horizontal showsHorizontalScrollIndicator={false} className="mb-5 flex-row space-x-2">
              {/* Opción General */}
              <TouchableOpacity accessibilityRole="button"
                onPress={() => setChosenYear(null)}
                className={`px-3 py-2 rounded-xl border mr-2 flex-row items-center space-x-1.5 ${
                  chosenYear === null
                    ? 'bg-[#C1121F] border-[#C1121F]'
                    : 'bg-[#333333]/60 border-[#333333]'
                }`}
              >
                <Ionicons name="sparkles-outline" size={12} color={chosenYear === null ? '#FFFFFF' : '#A7A7A7'} />
                <Text className={`text-xs font-mono font-bold ${chosenYear === null ? 'text-white' : 'text-[#A7A7A7]'}`}>
                  Opinión General del Modelo
                </Text>
              </TouchableOpacity>

              {/* Años disponibles */}
              {availableYears.map((yr) => {
                const isSelected = chosenYear === yr;
                return (
                  <TouchableOpacity accessibilityRole="button"
                    key={yr}
                    onPress={() => setChosenYear(yr)}
                    className={`px-3 py-2 rounded-xl border mr-2 flex-row items-center space-x-1.5 ${
                      isSelected
                        ? 'bg-[#C1121F] border-[#C1121F]'
                        : 'bg-[#333333]/60 border-[#333333]'
                    }`}
                  >
                    <Ionicons name="calendar-outline" size={12} color={isSelected ? '#FFFFFF' : '#A7A7A7'} />
                    <Text className={`text-xs font-mono font-bold ${isSelected ? 'text-white' : 'text-[#A7A7A7]'}`}>
                      {yr} {yr === currentActiveYear ? '(Actual)' : ''}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            {/* Comentario TextInput */}
            <Text className="text-xs font-mono text-[#A7A7A7] uppercase mb-2">
              TU OPINIÓN COMO CONDUCTOR:
            </Text>
            <TextInput
              multiline
              numberOfLines={4}
              value={comment}
              onChangeText={setComment}
              placeholder="¿Qué tal funciona el motor? ¿Consumo de combustible? ¿Pros y contras?"
              placeholderTextColor="#646464"
              className="bg-[#000000] border border-[#333333] focus:border-[#C1121F] rounded-xl p-3 text-[#F9F9F9] font-sans text-sm mb-5 text-start h-28"
            />

            {/* Botones de Acción */}
            <View className="flex-row space-x-3 mb-2">
              {isEditing && onDelete ? (
                <TouchableOpacity accessibilityLabel="Eliminar reseña" accessibilityRole="button"
                  disabled={deleting || loading}
                  onPress={handleDelete}
                  className="bg-[#C1121F]/20 border border-[#C1121F] px-4 py-3 rounded-xl items-center justify-center mr-2 flex-row items-center space-x-1"
                >
                  {deleting ? (
                    <ActivityIndicator size="small" color="#C1121F" />
                  ) : (
                    <Ionicons name="trash-outline" size={16} color="#C1121F" />
                  )}
                </TouchableOpacity>
              ) : null}

              <TouchableOpacity accessibilityRole="button"
                accessibilityLabel="Cerrar" onPress={onClose}
                className="flex-1 bg-[#333333] py-3 rounded-xl items-center"
              >
                <Text className="text-xs font-mono text-[#A7A7A7] uppercase font-bold">
                  CANCELAR
                </Text>
              </TouchableOpacity>

              <TouchableOpacity accessibilityRole="button"
                disabled={loading || deleting}
                onPress={handleSubmit}
                className="flex-1 bg-[#C1121F] active:bg-[#C1121F] py-3 rounded-xl items-center flex-row justify-center space-x-2"
              >
                {loading ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text className="text-xs font-mono text-white uppercase font-bold">
                    {isEditing ? 'GUARDAR CAMBIOS' : 'PUBLICAR RESEÑA'}
                  </Text>
                )}
              </TouchableOpacity>
            </View>
          </ScrollView>
        </View>
      </View>

      {/* Ventana Emergente Personalizada OpiCar */}
      <OpiCarAlertModal
        {...alertConfig}
        onClose={() => setAlertConfig((prev) => ({ ...prev, visible: false }))}
      />
    </Modal>
  );
};

