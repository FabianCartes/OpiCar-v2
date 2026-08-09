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
      console.error('Error loading favorite models:', e);
    } finally {
      setLoading(false);
    }
  }, [userId, visible]);

  useEffect(() => {
    loadFavorites();
  }, [loadFavorites]);

  const handleRemoveFavorite = async (modelItem: GroupedVehicleModel) => {
    if (!userId) return;
    await favoriteService.toggleFavorite(userId, modelItem.brand, modelItem.model);
    setFavoriteModels((prev) =>
      prev.filter(
        (m) =>
          !(
            m.brand.toUpperCase() === modelItem.brand.toUpperCase() &&
            m.model.toUpperCase() === modelItem.model.toUpperCase()
          )
      )
    );
  };

  return (
    <Modal visible={visible} animationType="slide" transparent={false} onRequestClose={onClose}>
      <View className="flex-1 bg-[#000000]">
        {/* Top Header */}
        <View className="bg-[#000000] pt-12 pb-3 px-5 border-b border-[#262626] flex-row items-center justify-between z-10">
          <View className="flex-row items-center space-x-2">
            <Ionicons name="heart" size={20} color="#C1121F" style={{ marginRight: 6 }} />
            <Text className="text-base font-bold font-sans text-[#F9F9F9]">
              MIS VEHÍCULOS FAVORITOS
            </Text>
          </View>

          <TouchableOpacity
            onPress={onClose}
            className="w-8 h-8 rounded-full bg-[#141414] border border-[#262626] items-center justify-center"
          >
            <Ionicons name="close" size={18} color="#A7A7A7" />
          </TouchableOpacity>
        </View>

        <LinearGradient
          colors={['#2A2A2A', '#121212', '#050505']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{ flex: 1 }}
        >
          <ScrollView className="flex-1 px-4 pt-4" showsVerticalScrollIndicator={false}>
            <Text className="text-xs font-sans text-[#A7A7A7] mb-4">
              Autos guardados en tu lista personal de seguimiento:
            </Text>

            {loading ? (
              <View className="py-12 items-center">
                <ActivityIndicator size="large" color="#C1121F" />
                <Text className="text-xs font-sans text-[#A7A7A7] mt-3">
                  Cargando tu lista de favoritos...
                </Text>
              </View>
            ) : favoriteModels.length === 0 ? (
              <View className="bg-[#141414] border border-[#262626] p-6 rounded-2xl items-center my-6">
                <Ionicons name="heart-outline" size={48} color="#C1121F" style={{ marginBottom: 12 }} />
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
        </LinearGradient>
      </View>
    </Modal>
  );
};
