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
import { toTitleCase } from '../utils/formatters';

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
  if (!packageItem) return null;

  const isOwner = currentUserId && packageItem.user_id === currentUserId;

  const handleDelete = () => {
    Alert.alert(
      'Eliminar Paquete',
      `¿Estás seguro de que deseas eliminar el paquete "${packageItem.title}"?`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Eliminar',
          style: 'destructive',
          onPress: () => {
            if (onDeletePackage) onDeletePackage(packageItem);
            onClose();
          },
        },
      ]
    );
  };

  return (
    <Modal visible={visible} animationType="slide" transparent={false} onRequestClose={onClose}>
      <View className="flex-1 bg-[#000000]">
        {/* Top Header */}
        <View className="bg-[#000000] pt-12 pb-3 px-5 border-b border-[#262626] flex-row items-center justify-between z-10">
          <TouchableOpacity
            onPress={onClose}
            className="flex-row items-center space-x-1"
          >
            <Ionicons name="chevron-back" size={16} color="#A7A7A7" />
            <Text className="text-[#A7A7A7] font-sans font-medium text-xs">Volver a paquetes</Text>
          </TouchableOpacity>

          <View className="flex-row items-center space-x-3">
            {isOwner && onEditPackage ? (
              <TouchableOpacity
                onPress={() => {
                  onClose();
                  onEditPackage(packageItem);
                }}
                className="bg-[#262626] px-3.5 py-1.5 rounded-xl flex-row items-center space-x-1.5 mr-2"
              >
                <Ionicons name="pencil" size={14} color="#FFFFFF" />
                <Text className="text-xs font-sans text-white font-bold">Editar</Text>
              </TouchableOpacity>
            ) : null}

            {isOwner && onDeletePackage ? (
              <TouchableOpacity
                onPress={handleDelete}
                className="bg-[#C1121F]/20 border border-[#C1121F]/50 px-3.5 py-1.5 rounded-xl flex-row items-center space-x-1.5"
              >
                <Ionicons name="trash-outline" size={14} color="#C1121F" />
                <Text className="text-xs font-sans text-[#C1121F] font-bold">Borrar</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        </View>

        <LinearGradient
          colors={['#2A2A2A', '#121212', '#050505']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{ flex: 1 }}
        >
          <ScrollView className="flex-1 px-5 pt-4" showsVerticalScrollIndicator={false}>
            {/* Título & Like Header */}
            <View className="flex-row justify-between items-start mb-3">
              <View className="flex-1 pr-3">
                <Text className="text-2xl font-bold font-sans text-[#F9F9F9] tracking-tight mb-1">
                  {packageItem.title}
                </Text>
                <Text className="text-xs font-sans text-[#A7A7A7]">
                  Creado por <Text className="text-[#F9F9F9] font-medium">{packageItem.author_name}</Text>
                </Text>
              </View>

              {/* Botón de Like */}
              <TouchableOpacity
                onPress={() => onToggleLike(packageItem)}
                className={`flex-row items-center space-x-2 px-3.5 py-2 rounded-xl border ${
                  packageItem.user_has_liked
                    ? 'bg-[#C1121F]/20 border-[#C1121F]'
                    : 'bg-[#141414] border-[#262626]'
                }`}
              >
                <Ionicons
                  name={packageItem.user_has_liked ? 'heart' : 'heart-outline'}
                  size={18}
                  color={packageItem.user_has_liked ? '#C1121F' : '#A7A7A7'}
                />
                <Text
                  className={`text-sm font-sans font-bold ${
                    packageItem.user_has_liked ? 'text-[#C1121F]' : 'text-[#A7A7A7]'
                  }`}
                >
                  {packageItem.likes_count}
                </Text>
              </TouchableOpacity>
            </View>

            {/* Descripción en Extenso */}
            {packageItem.description ? (
              <View className="bg-[#141414] border border-[#262626] p-4 rounded-2xl mb-5">
                <Text className="text-xs font-sans text-[#C1121F] font-bold uppercase tracking-wider mb-1.5">
                  Acerca de este paquete
                </Text>
                <Text className="text-sm font-sans text-[#F9F9F9] leading-relaxed">
                  {packageItem.description}
                </Text>
              </View>
            ) : null}

            {/* Lista de Autos Incluidos */}
            <Text className="text-xs font-sans text-[#C1121F] font-bold uppercase tracking-wider mb-3">
              Vehículos Incluidos ({packageItem.items.length})
            </Text>

            <View className="space-y-3 mb-8">
              {packageItem.items.map((item, idx) => (
                <TouchableOpacity
                  key={`${item.brand}-${item.model}-${idx}`}
                  activeOpacity={0.8}
                  onPress={() => {
                    onClose();
                    onSelectVehicle(item.brand, item.model);
                  }}
                  className="bg-[#141414] border border-[#262626] active:border-[#C1121F] p-4 rounded-2xl flex-row justify-between items-center mb-2.5"
                >
                  <View className="flex-row items-center space-x-3 flex-1 pr-2">
                    <View className="w-10 h-10 rounded-xl bg-[#C1121F]/15 border border-[#C1121F]/30 items-center justify-center mr-2">
                      <Ionicons name="car-sport" size={20} color="#C1121F" />
                    </View>
                    <View className="flex-1">
                      <Text className="text-xs font-sans text-[#A7A7A7]">
                        {toTitleCase(item.brand)}
                      </Text>
                      <Text className="text-base font-bold font-sans text-[#F9F9F9]">
                        {item.model}
                      </Text>
                    </View>
                  </View>

                  <View className="flex-row items-center space-x-1 bg-[#262626] px-3 py-1.5 rounded-xl">
                    <Text className="text-xs font-sans font-bold text-[#F9F9F9]">Ver Auto</Text>
                    <Ionicons name="chevron-forward" size={14} color="#C1121F" />
                  </View>
                </TouchableOpacity>
              ))}
            </View>
          </ScrollView>
        </LinearGradient>
      </View>
    </Modal>
  );
};
