import { getPackageImages } from '../services/packageImageService';
import React from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { VehiclePackage } from '../services/packageService';
import { GroupedVehicleModel } from '../types/vehicle';
import { VehicleCard } from './VehicleCard';
import { supabase } from '../lib/supabase';


interface PackageDetailModalProps {
  visible: boolean;
  packageItem: VehiclePackage | null;
  currentUserId?: string;
  onClose: () => void;
  onSelectVehicle: (brand: string, model: string) => void;
  onToggleLike: (pkg: VehiclePackage) => void;
  onEditPackage?: (pkg: VehiclePackage) => void;
  onDeletePackage?: (pkg: VehiclePackage) => void;
}

export const PackageDetailModal: React.FC<PackageDetailModalProps> = ({
  visible,
  packageItem,
  currentUserId,
  onClose,
  onSelectVehicle,
  onToggleLike,
  onEditPackage,
  onDeletePackage,
}) => {

  const [itemImages, setItemImages] = React.useState<Record<string, { image_url?: string; image_credit?: string; groupedModel?: GroupedVehicleModel }>>({});

  React.useEffect(() => {
    if (!packageItem || !packageItem.items || packageItem.items.length === 0) return;

    let isMounted = true;
    (async () => {
      try {
        const map=await getPackageImages(packageItem.items);
        if(isMounted) setItemImages(map);
      } catch (e) {
        console.warn('Error loading images for package items:', e);
      }
    })();

    return () => {
      isMounted = false;
    };
  }, [packageItem]);

  if (!packageItem) return null;

  const isOwner = currentUserId && packageItem.user_id === currentUserId;

  const handleDelete = () => {
    if (!onDeletePackage) return;
    onDeletePackage(packageItem);
    onClose();
  };

  return (
    <Modal visible={visible} animationType="slide" transparent={false} onRequestClose={onClose}>
      <View className="flex-1 bg-[#121212]">
        <LinearGradient
          colors={['#121212', '#080808', '#000000']}
          start={{ x: 0, y: 0 }}
          end={{ x: 0, y: 1 }}
          style={{ flex: 1 }}
        >
          {/* Header Superior Integrado al Fondo y Mas Arriba (pt-6) */}
          <View className="pt-6 pb-2 px-5 flex-row items-center justify-between z-10">
            <TouchableOpacity accessibilityRole="button"
              accessibilityLabel="Cerrar" onPress={onClose}
              className="flex-row items-center space-x-1.5 py-1.5 px-3.5 rounded-2xl bg-[#1A1A1A] border border-[#2B2B2B] active:bg-[#252525] shadow-md"
            >
              <Ionicons name="chevron-back" size={20} color="#F9F9F9" />
              <Text className="text-[#F9F9F9] font-sans font-extrabold text-sm">Volver</Text>
            </TouchableOpacity>

            <View className="flex-row items-center space-x-3">
              {isOwner && onEditPackage ? (
                <TouchableOpacity accessibilityRole="button"
                  onPress={() => {
                    onClose();
                    onEditPackage(packageItem);
                  }}
                  className="bg-[#262626] border border-[#333333] px-3.5 py-1.5 rounded-xl flex-row items-center space-x-1.5 mr-1 shadow-sm"
                >
                  <Ionicons name="pencil" size={14} color="#FFFFFF" />
                  <Text className="text-xs font-sans text-white font-bold">Editar</Text>
                </TouchableOpacity>
              ) : null}

              {isOwner && onDeletePackage ? (
                <TouchableOpacity accessibilityRole="button"
                  onPress={handleDelete}
                  className="bg-[#C1121F]/20 border border-[#C1121F]/50 px-3.5 py-1.5 rounded-xl flex-row items-center space-x-1.5 shadow-sm"
                >
                  <Ionicons name="trash-outline" size={14} color="#C1121F" />
                  <Text className="text-xs font-sans text-[#C1121F] font-bold">Borrar</Text>
                </TouchableOpacity>
              ) : null}
            </View>
          </View>

          <ScrollView className="flex-1 px-5 pt-3" showsVerticalScrollIndicator={false}>
            {/* Título & Like Header */}
            <View className="flex-row justify-between items-start mb-3">
              <View className="flex-1 pr-3">
                <Text className="text-2xl font-bold font-sans text-[#F9F9F9] tracking-tight mb-1">
                  {packageItem.title}
                </Text>
                <View className="flex-row items-center mt-1">
                  {isOwner ? (
                    <View className={`flex-row items-center px-2.5 py-0.5 rounded-full border mr-2 ${
                      packageItem.is_public !== false
                        ? 'bg-[#2E7D32]/20 border-[#4CAF50]/50'
                        : 'bg-[#1E1E1E] border-[#444444]'
                    }`}>
                      <Ionicons
                        name={packageItem.is_public !== false ? 'globe-outline' : 'lock-closed-outline'}
                        size={11}
                        color={packageItem.is_public !== false ? '#4CAF50' : '#A7A7A7'}
                        style={{ marginRight: 3 }}
                      />
                      <Text className={`text-[10px] font-sans font-extrabold uppercase ${
                        packageItem.is_public !== false ? 'text-[#4CAF50]' : 'text-[#A7A7A7]'
                      }`}>
                        {packageItem.is_public !== false ? 'Público' : 'Privado'}
                      </Text>
                    </View>
                  ) : null}
                  <Text className="text-xs font-sans text-[#A7A7A7]">
                    Creado por <Text className="text-[#F9F9F9] font-medium">{packageItem.author_name}</Text>
                  </Text>
                </View>
              </View>

              {/* Botón de Like */}
              <TouchableOpacity accessibilityRole="button"
                onPress={() => onToggleLike(packageItem)}
                className={`flex-row items-center space-x-2 px-3.5 py-2 rounded-xl border ${
                  packageItem.user_has_liked
                    ? 'bg-[#E6192E]/20 border-[#E6192E]'
                    : 'bg-[#141414] border-[#262626]'
                }`}
              >
                <Ionicons
                  name={packageItem.user_has_liked ? 'heart' : 'heart-outline'}
                  size={18}
                  color={packageItem.user_has_liked ? '#E6192E' : '#A7A7A7'}
                />
                <Text
                  className={`text-sm font-sans font-bold ${
                    packageItem.user_has_liked ? 'text-[#E6192E]' : 'text-[#A7A7A7]'
                  }`}
                >
                  {packageItem.likes_count}
                </Text>
              </TouchableOpacity>
            </View>

            {/* Descripción en Extenso */}
            {packageItem.description ? (
              <View className="bg-[#141414] border border-[#262626] p-4 rounded-2xl mb-5">
                <Text className="text-xs font-sans text-[#E6192E] font-bold uppercase tracking-wider mb-1.5">
                  Acerca de este paquete
                </Text>
                <Text className="text-sm font-sans text-[#F9F9F9] leading-relaxed">
                  {packageItem.description}
                </Text>
              </View>
            ) : null}

            {/* Lista de Autos Incluidos con las Mismas Tarjetas del Catálogo */}
            <Text className="text-xs font-sans text-[#E6192E] font-bold uppercase tracking-wider mb-3">
              Vehículos Incluidos ({packageItem.items.length})
            </Text>

            <View className="space-y-3 mb-10">
              {packageItem.items.map((item, idx) => {
                const key = `${item.brand.trim().toUpperCase()}::${item.model.trim().toUpperCase()}`;
                const imgInfo = itemImages[key] || {};

                const groupedModel: GroupedVehicleModel = imgInfo.groupedModel || {
                  id: item.vehicle_id || `${item.brand}-${item.model}`,
                  brand: item.brand,
                  model: item.model,
                  minYear: item.year || 0,
                  maxYear: item.year || 0,
                  totalVariants: item.total_variants || 0,
                  averageRating: item.rating,
                  reviewCount: item.reviews_count,
                  representativeVehicle: {
                    id: item.vehicle_id || `${item.brand}-${item.model}`,
                    sii_code: '0',
                    valuation_year: 0,
                    brand: item.brand,
                    model: item.model,
                    version: item.version || '',
                    year: item.year || 0,
                    vehicle_type: item.vehicle_type || null,
                    fuel_type: item.fuel_type || null,
                    transmission: item.transmission || null,
                    engine_cc: item.engine_cc || null,
                    drivetrain: item.drivetrain || null,
                    image_url: imgInfo.image_url || (item as any).image_url,
                    image_credit: imgInfo.image_credit || (item as any).image_credit,
                  },
                };

                return (
                  <VehicleCard
                    key={`${item.brand}-${item.model}-${idx}`}
                    groupedModel={groupedModel}
                    onPress={() => {
                      onClose();
                      onSelectVehicle(item.brand, item.model);
                    }}
                  />
                );
              })}
            </View>
          </ScrollView>
        </LinearGradient>


      </View>
    </Modal>
  );
};
