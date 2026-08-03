import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { GroupedVehicleModel } from '../types/vehicle';
import { toTitleCase, formatModelName } from '../utils/formatters';

interface VehicleCardProps {
  groupedModel: GroupedVehicleModel;
  onPress: (groupedModel: GroupedVehicleModel) => void;
}

export const VehicleCard: React.FC<VehicleCardProps> = ({ groupedModel, onPress }) => {
  const { brand, model, minYear, maxYear, totalVariants, representativeVehicle } = groupedModel;

  const yearRangeText =
    minYear === maxYear ? `${minYear}` : `${minYear} - ${maxYear}`;

  const formattedBrand = toTitleCase(brand);
  const formattedModel = formatModelName(brand, model, representativeVehicle.version);

  return (
    <TouchableOpacity
      activeOpacity={0.8}
      onPress={() => onPress(groupedModel)}
      className="bg-[#333333]/80 border border-[#333333] hover:border-[#E85002]/60 active:border-[#E85002] rounded-2xl p-4 mb-3 shadow-lg flex-row justify-between items-center"
    >
      <View className="flex-1 pr-3">
        {/* Marca & Años */}
        <View className="flex-row items-center space-x-2 mb-1 flex-wrap">
          <Text className="text-xs font-mono text-[#E85002] uppercase font-bold tracking-wider">
            {formattedBrand}
          </Text>
          <View className="w-1 h-1 rounded-full bg-[#646464]" />
          <Text className="text-xs font-mono font-bold text-[#F9F9F9]">
            📅 {yearRangeText}
          </Text>
        </View>

        {/* Nombre del Modelo */}
        <Text className="text-lg font-black text-[#F9F9F9] tracking-tight font-sans" numberOfLines={2}>
          {formattedModel}
        </Text>

        {/* Badges de especificaciones representativas y cantidad de versiones */}
        <View className="flex-row flex-wrap items-center mt-2.5 space-x-1.5 gap-y-1">
          {/* Calificación Promedio */}
          {groupedModel.averageRating ? (
            <View className="bg-[#FFB703]/20 px-2 py-0.5 rounded-md border border-[#FFB703]/50">
              <Text className="text-[10px] font-mono text-[#FFB703] font-bold">
                ⭐ {groupedModel.averageRating} ({groupedModel.reviewCount})
              </Text>
            </View>
          ) : (
            <View className="bg-[#000000]/40 px-2 py-0.5 rounded-md border border-[#333333]">
              <Text className="text-[10px] font-mono text-[#646464]">
                ⭐ Sin reseñas
              </Text>
            </View>
          )}

          <View className="bg-[#E85002]/20 px-2 py-0.5 rounded-md border border-[#E85002]/40">
            <Text className="text-[10px] font-mono text-[#E85002] font-bold">
              🏷️ {totalVariants} {totalVariants === 1 ? 'versión' : 'versiones/años'}
            </Text>
          </View>

          {representativeVehicle.fuel_type ? (
            <View className="bg-[#000000]/60 px-2 py-0.5 rounded-md border border-[#333333]">
              <Text className="text-[10px] font-mono text-[#F9F9F9]">
                ⛽ {representativeVehicle.fuel_type}
              </Text>
            </View>
          ) : null}

          {representativeVehicle.engine_cc ? (
            <View className="bg-[#000000]/60 px-2 py-0.5 rounded-md border border-[#333333]">
              <Text className="text-[10px] font-mono text-[#A7A7A7]">
                ⚡ {representativeVehicle.engine_cc} cc
              </Text>
            </View>
          ) : null}

          {representativeVehicle.transmission ? (
            <View className="bg-[#000000]/60 px-2 py-0.5 rounded-md border border-[#333333]">
              <Text className="text-[10px] font-mono text-[#A7A7A7]">
                ⚙️ {representativeVehicle.transmission}
              </Text>
            </View>
          ) : null}
        </View>
      </View>

      {/* Flecha Indicadora */}
      <View className="w-8 h-8 rounded-full bg-[#000000]/40 items-center justify-center border border-[#333333]">
        <Text className="text-[#E85002] font-mono text-sm font-bold">›</Text>
      </View>
    </TouchableOpacity>
  );
};
