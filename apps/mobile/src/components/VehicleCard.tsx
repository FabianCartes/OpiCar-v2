import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { GroupedVehicleModel } from '../types/vehicle';
import { toTitleCase, formatModelName } from '../utils/formatters';

interface VehicleCardProps {
  groupedModel: GroupedVehicleModel;
  onPress: (groupedModel: GroupedVehicleModel) => void;
  isFavorite?: boolean;
  onToggleFavorite?: (groupedModel: GroupedVehicleModel) => void;
}

export const VehicleCard: React.FC<VehicleCardProps> = ({
  groupedModel,
  onPress,
  isFavorite = false,
  onToggleFavorite,
}) => {
  const { brand, model, minYear, maxYear, totalVariants, representativeVehicle } = groupedModel;

  const yearRangeText =
    minYear === maxYear ? `${minYear}` : `${minYear}–${maxYear}`;

  const formattedBrand = toTitleCase(brand);
  const formattedModel = formatModelName(brand, model, representativeVehicle.version);

  // Construir cadena de detalles (ej. "Bencina · 2500cc · 7 versiones")
  const specsParts: string[] = [];
  if (representativeVehicle.fuel_type) specsParts.push(representativeVehicle.fuel_type);
  if (representativeVehicle.engine_cc) specsParts.push(`${representativeVehicle.engine_cc}cc`);
  specsParts.push(`${totalVariants} ${totalVariants === 1 ? 'versión' : 'versiones'}`);

  const specsText = specsParts.join(' · ');

  return (
    <TouchableOpacity
      activeOpacity={0.8}
      onPress={() => onPress(groupedModel)}
      className="bg-[#141414] border border-[#262626] active:border-[#C1121F] rounded-2xl p-4 mb-3 flex-row justify-between items-center"
    >
      <View className="flex-1 pr-3">
        {/* Marca & Años (ej. "Chevrolet · 1970–1976") */}
        <Text className="text-xs font-sans text-[#A7A7A7] mb-1">
          {formattedBrand} · {yearRangeText}
        </Text>

        {/* Nombre del Modelo Principal */}
        <Text className="text-xl font-sans font-bold text-[#F9F9F9] tracking-tight mb-2" numberOfLines={1}>
          {formattedModel}
        </Text>

        {/* Badges de calificación y specs inline */}
        <View className="flex-row items-center flex-wrap">
          {groupedModel.averageRating ? (
            <View className="bg-[#C1121F] px-2 py-0.5 rounded-md flex-row items-center mr-2">
              <Ionicons name="star" size={10} color="#FFFFFF" style={{ marginRight: 3 }} />
              <Text className="text-xs font-sans font-bold text-white">
                {groupedModel.averageRating}
              </Text>
            </View>
          ) : (
            <Text className="text-xs font-sans text-[#646464] mr-2">
              Sin reseñas
            </Text>
          )}

          <Text className="text-xs font-sans text-[#A7A7A7]" numberOfLines={1}>
            {specsText}
          </Text>
        </View>
      </View>

      <View className="flex-row items-center space-x-2">
        {onToggleFavorite ? (
          <TouchableOpacity
            onPress={() => onToggleFavorite(groupedModel)}
            className="p-1.5"
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            <Ionicons
              name={isFavorite ? 'heart' : 'heart-outline'}
              size={20}
              color={isFavorite ? '#C1121F' : '#646464'}
            />
          </TouchableOpacity>
        ) : null}
        {/* Flecha Roja */}
        <Ionicons name="chevron-forward" size={18} color="#C1121F" />
      </View>
    </TouchableOpacity>
  );
};
