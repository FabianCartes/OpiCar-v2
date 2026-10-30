import React, { useState } from 'react';
import { View, Text, TouchableOpacity, Image, ActivityIndicator } from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { GroupedVehicleModel } from '../types/vehicle';
import { toTitleCase, formatModelName } from '../utils/formatters';
import { getVehicleBodyTypeInfo } from '../utils/vehicleHelpers';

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
  const [imageLoading, setImageLoading] = useState<boolean>(true);
  const [imageError, setImageError] = useState<boolean>(false);

  const yearRangeText =
    !minYear || !maxYear ? 'Año no disponible' : minYear === maxYear ? `${minYear}` : `${minYear}–${maxYear}`;

  const formattedBrand = toTitleCase(brand);
  const formattedModel = formatModelName(brand, model, representativeVehicle.version);

  // Obtener la información del tipo de carrocería y la silueta vectorial
  const bodyInfo = getVehicleBodyTypeInfo(representativeVehicle);

  const versionsText = totalVariants ? `${totalVariants} ${totalVariants === 1 ? 'versión' : 'versiones'}` : 'Versiones sin confirmar';

  const hasReviews = (groupedModel.reviewCount || 0) > 0;
  const ratingVal = groupedModel.averageRating || 0;
  const reviewCount = groupedModel.reviewCount || 0;

  const silhouetteColor = '#E6192E';

  // Verificar si el vehículo es Eléctrico o Híbrido para mostrar la marca de agua de hoja verde ECO
  const fuelLower = (representativeVehicle.fuel_type || '').toLowerCase();
  const typeLower = (representativeVehicle.vehicle_type || '').toLowerCase();
  const isElectricOrHybrid =
    fuelLower.includes('elé') ||
    fuelLower.includes('elec') ||
    fuelLower.includes('ev') ||
    fuelLower.includes('híbrido') ||
    fuelLower.includes('hibrido') ||
    typeLower.includes('eléctrico') ||
    typeLower.includes('ev');

  return (
    <View
      className={`bg-[#121212] border rounded-3xl mb-3 flex-row items-center justify-between shadow-xl h-[116px] relative overflow-hidden pl-0 pt-0 pb-0 pr-3.5 ${
        hasReviews ? 'border-[#E6192E]/50' : 'border-[#2B2B2B]'
      }`}
    >
      <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Ver ficha de ${formattedBrand} ${formattedModel}`} activeOpacity={0.85}
        onPress={() => onPress(groupedModel)} style={{flex:1,height:'100%'}}>
      {/* Marca de Agua Hoja Verde ECO para Vehículos Eléctricos / Híbridos */}
      {isElectricOrHybrid && (
        <View
          pointerEvents="none"
          className="absolute inset-0 flex-row items-center justify-end pr-10 overflow-hidden z-0"
        >
          <Ionicons
            name="leaf"
            size={95}
            color="#10B981"
            style={{ opacity: 0.10 }}
          />
        </View>
      )}

      {/* Foto del Auto Abarcando la Mitad de la Tarjeta (48% de ancho) al Ras */}
      <View className="absolute top-0 left-0 bottom-0 w-[48%] bg-[#1A1A1A] z-0 overflow-hidden">
        {representativeVehicle.image_url && !imageError ? (
          <>
            <Image
              source={{ uri: representativeVehicle.image_url.split('?')[0] }}
              style={{ width: '100%', height: '100%' }}
              resizeMode="cover"
              onLoadStart={() => setImageLoading(true)}
              onLoadEnd={() => setImageLoading(false)}
              onError={() => {
                setImageLoading(false);
                setImageError(true);
              }}
            />
            {imageLoading && (
              <View className="absolute inset-0 bg-[#1A1A1A] items-center justify-center z-10">
                <ActivityIndicator size="small" color="#E6192E" />
              </View>
            )}
          </>
        ) : (
          <View className="w-full h-full items-center justify-center bg-[#181818]">
            {bodyInfo.iconFamily === 'MaterialCommunityIcons' ? (
              <MaterialCommunityIcons
                name={bodyInfo.iconName as any}
                size={55}
                color={silhouetteColor}
              />
            ) : (
              <Ionicons
                name={bodyInfo.iconName as any}
                size={55}
                color={silhouetteColor}
              />
            )}
          </View>
        )}

        {/* Degradado de Sombra Suave que se funde hacia la derecha */}
        <LinearGradient
          colors={['transparent', 'rgba(18,18,18,0.75)', '#121212']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={{ position: 'absolute', top: 0, right: 0, bottom: 0, width: 50, zIndex: 5 }}
        />
      </View>

      {/* Contenido Informativo Superpuesto y Alineado a la Derecha con Alto Contraste */}
      <View className="z-10 relative flex-1 pl-[44%] pr-3 pt-2.5 pb-2.5 justify-center">
        {/* Marca · Años */}
        <Text className="text-xs font-sans text-[#A7A7A7] font-medium mb-0.5 shadow-md" numberOfLines={1}>
          {formattedBrand} · {yearRangeText}
        </Text>

        {/* Nombre del Modelo Principal */}
        <Text className="text-xl font-extrabold font-sans text-[#F9F9F9] tracking-tight mb-2 shadow-lg" numberOfLines={1}>
          {formattedModel}
        </Text>

        {/* Fila Inferior: Badge Calificación ROJA si posee reseñas + Carrocería + Versiones */}
        <View className="flex-row items-center flex-nowrap overflow-hidden">
          {hasReviews ? (
            <View className="bg-[#E6192E] px-2.5 py-0.5 rounded-full flex-row items-center mr-2 shrink-0 shadow-md">
              <Ionicons name="star" size={11} color="#FFFFFF" style={{ marginRight: 3 }} />
              <Text className="text-xs font-sans font-extrabold text-white">
                {ratingVal.toFixed(1)} {reviewCount > 0 ? `(${reviewCount})` : ''}
              </Text>
            </View>
          ) : (
            <View className="bg-[#1F1F1F] border border-[#333333] px-2 py-0.5 rounded-md flex-row items-center mr-2 shrink-0">
              <Ionicons name="sparkles-outline" size={10} color="#888888" style={{ marginRight: 3 }} />
              <Text className="text-[10px] font-sans font-bold text-[#888888]">
                Sin reseñas
              </Text>
            </View>
          )}

          {/* Badge Carrocería */}
          <View className="bg-black/60 border border-white/10 px-2 py-0.5 rounded-md flex-row items-center mr-2 shrink-0 backdrop-blur-md">
            <Text className="text-[10px] font-sans text-[#D0D0D0] font-semibold">
              {bodyInfo.label}
            </Text>
          </View>

          {/* totalVariants Badge */}
          <View className="bg-black/60 border border-white/10 px-2 py-0.5 rounded-md flex-row items-center shrink-0 backdrop-blur-md">
            <Text className="text-[10px] font-sans text-[#A7A7A7] font-medium">
              {versionsText}
            </Text>
          </View>
        </View>
      </View>

      </TouchableOpacity>
      {/* Extremo Derecho: Botón Favorito + Flecha Chevron */}
      <View className="flex-row items-center space-x-2 absolute right-3 z-20">
        {onToggleFavorite ? (
          <TouchableOpacity accessibilityRole="button"
            accessibilityLabel={isFavorite ? 'Quitar de favoritos' : 'Agregar a favoritos'} accessibilityState={{selected: isFavorite}} onPress={() => onToggleFavorite(groupedModel)}
            className="p-2"
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          >
            <Ionicons
              name={isFavorite ? 'heart' : 'heart-outline'}
              size={22}
              color={isFavorite ? '#E6192E' : '#6A6A6A'}
            />
          </TouchableOpacity>
        ) : null}

        <Ionicons name="chevron-forward" size={20} color="#8A8A8A" />
      </View>
    </View>
  );
};
