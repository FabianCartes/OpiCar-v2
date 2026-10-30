import { appAlert as Alert } from './AlertProvider';
import { errorMessage } from '../lib/serviceErrors';
import React, { useEffect, useState, useCallback } from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { GroupedVehicleModel } from '../types/vehicle';
import { favoriteService } from '../services/favoriteService';
import { VehicleCard } from './VehicleCard';

interface FavoriteVehiclesModalProps {
  visible: boolean;
  userId?: string;
  onClose: () => void;
  onSelectModel: (groupedModel: GroupedVehicleModel) => void;
}

export const FavoriteVehiclesModal: React.FC<FavoriteVehiclesModalProps> = ({
  visible,
  userId,
  onClose,
  onSelectModel,
}) => {
  const [favoriteModels, setFavoriteModels] = useState<GroupedVehicleModel[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  const loadFavorites = useCallback(async () => {
    if (!userId || !visible) return;
    setLoading(true);
    try {
      const models = await favoriteService.getFavoriteGroupedModels(userId);
      setFavoriteModels(models);
    } catch (e) {
      Alert.alert('No se pudieron cargar tus favoritos',errorMessage(e,'Revisa la conexión.'));
    } finally {
      setLoading(false);
    }
  }, [userId, visible]);

  useEffect(() => {
    loadFavorites();
  }, [loadFavorites]);

  const handleRemoveFavorite = async (modelItem: GroupedVehicleModel) => {
    if (!userId) return;
    try {
    const result = await favoriteService.toggleFavorite(userId, modelItem.brand, modelItem.model);
    if (result.isFavorite) { await loadFavorites(); return; }
    setFavoriteModels((prev) =>
      prev.filter(
        (m) =>
          !(
            m.brand.toUpperCase() === modelItem.brand.toUpperCase() &&
            m.model.toUpperCase() === modelItem.model.toUpperCase()
          )
      )
    );
    } catch (err) { Alert.alert('No se pudo guardar el cambio',errorMessage(err,'Revisa la conexión.')); }
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent={false}
      statusBarTranslucent={true}
      presentationStyle="fullScreen"
      onRequestClose={onClose}
    >
      <View style={{ flex: 1, backgroundColor: '#000000' }}>
        <LinearGradient
          colors={['#121212', '#080808', '#000000']}
          start={{ x: 0, y: 0 }}
          end={{ x: 0, y: 1 }}
          style={{ flex: 1, width: '100%', height: '100%' }}
        >
          <View className="flex-1 pt-14 px-5 pb-4">
            {/* Header Superior con Botón VOLVER */}
            <View className="flex-row items-center justify-between pb-4 border-b border-[#262626] mb-4">
              <View className="flex-row items-center">
                <Ionicons name="heart" size={24} color="#E6192E" style={{ marginRight: 10 }} />
                <Text className="text-lg font-extrabold font-sans text-[#F9F9F9] tracking-tight">
                  Mis Favoritos
                </Text>
              </View>

              <TouchableOpacity accessibilityRole="button"
                accessibilityLabel="Cerrar" onPress={onClose}
                className="bg-[#141414] border border-[#262626] px-4 py-2 rounded-full flex-row items-center active:bg-[#E6192E] shadow-md"
              >
                <Ionicons name="chevron-back" size={18} color="#FFFFFF" style={{ marginRight: 4 }} />
                <Text className="text-sm font-sans font-extrabold text-white uppercase">Volver</Text>
              </TouchableOpacity>
            </View>

            <ScrollView className="flex-1" showsVerticalScrollIndicator={false}>
              <Text className="text-xs font-sans text-[#A7A7A7] mb-4">
                Autos guardados en tu lista personal de seguimiento:
              </Text>

              {loading ? (
                <View className="py-12 items-center">
                  <ActivityIndicator size="large" color="#E6192E" />
                  <Text className="text-xs font-sans text-[#A7A7A7] mt-3">
                    Cargando tu lista de favoritos...
                  </Text>
                </View>
              ) : favoriteModels.length === 0 ? (
                <View className="bg-[#141414] border border-[#262626] p-6 rounded-2xl items-center my-6">
                  <Ionicons name="heart-outline" size={48} color="#E6192E" style={{ marginBottom: 12 }} />
                  <Text className="text-sm font-bold font-sans text-[#F9F9F9] mb-2 text-center">
                    AÚN NO TIENES FAVORITOS
                  </Text>
                  <Text className="text-xs font-sans text-[#A7A7A7] text-center mb-4 leading-relaxed">
                    Presiona el ícono ❤️ en la tarjeta o página de cualquier auto para guardarlo en esta sección y acceder rápidamente.
                  </Text>
                </View>
              ) : (
                favoriteModels.map((item) => (
                  <VehicleCard
                    key={`${item.brand}-${item.model}`}
                    groupedModel={item}
                    isFavorite={true}
                    onToggleFavorite={(modelSelected) => handleRemoveFavorite(modelSelected)}
                    onPress={(modelSelected) => {
                      onClose();
                      onSelectModel(modelSelected);
                    }}
                  />
                ))
              )}
            </ScrollView>
          </View>
        </LinearGradient>
      </View>
    </Modal>
  );
};
