import React, { useEffect, useState, useCallback } from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  RefreshControl,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { packageService, VehiclePackage } from '../services/packageService';
import { vehicleService } from '../services/vehicleService';
import { GroupedVehicleModel } from '../types/vehicle';
import { toTitleCase } from '../utils/formatters';
import { CreatePackageModal } from './CreatePackageModal';
import { PackageDetailModal } from './PackageDetailModal';

interface PackagesExplorerModalProps {
  visible: boolean;
  userId?: string;
  authorName?: string;
  onClose: () => void;
  onSelectModel: (groupedModel: GroupedVehicleModel) => void;
  onRequestLogin?: () => void;
}

export const PackagesExplorerModal: React.FC<PackagesExplorerModalProps> = ({
  visible,
  userId,
  authorName,
  onClose,
  onSelectModel,
  onRequestLogin,
}) => {
  const [packages, setPackages] = useState<VehiclePackage[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<'public' | 'mine'>('public');

  // Modales secundarios
  const [createModalVisible, setCreateModalVisible] = useState<boolean>(false);
  const [editingPackage, setEditingPackage] = useState<VehiclePackage | null>(null);
  const [selectedPackageForDetail, setSelectedPackageForDetail] = useState<VehiclePackage | null>(null);

  const fetchPackages = useCallback(async () => {
    setLoading(true);
    try {
      const data = await packageService.getPublicPackages(userId);
      setPackages(data);
    } catch (e) {
      console.error('Error fetching packages:', e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [userId]);

  useEffect(() => {
    if (visible) {
      fetchPackages();
    }
  }, [visible, fetchPackages]);

  const handleRefresh = () => {
    setRefreshing(true);
    fetchPackages();
  };

  const handleToggleLike = async (pkg: VehiclePackage) => {
    if (!userId) {
      if (onRequestLogin) onRequestLogin();
      return;
    }

    const currentlyLiked = Boolean(pkg.user_has_liked);
    const currentCount = pkg.likes_count;

    setPackages((prev) => {
      const updated = prev.map((p) => {
        if (p.id === pkg.id) {
          return {
            ...p,
            user_has_liked: !currentlyLiked,
            likes_count: currentlyLiked ? Math.max(0, currentCount - 1) : currentCount + 1,
          };
        }
        return p;
      });

      return updated.sort((a, b) => {
        const diff = b.likes_count - a.likes_count;
        if (diff !== 0) return diff;
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      });
    });

    if (selectedPackageForDetail && selectedPackageForDetail.id === pkg.id) {
      setSelectedPackageForDetail((prev) =>
        prev
          ? {
              ...prev,
              user_has_liked: !currentlyLiked,
              likes_count: currentlyLiked ? Math.max(0, currentCount - 1) : currentCount + 1,
            }
          : null
      );
    }

    const { error } = await packageService.toggleLikePackage(pkg.id, userId);
    if (error) {
      setPackages((prev) =>
        prev.map((p) => {
          if (p.id === pkg.id) {
            return {
              ...p,
              user_has_liked: currentlyLiked,
              likes_count: currentCount,
            };
          }
          return p;
        })
      );
      Alert.alert('Error', error);
    }
  };

  const handleSelectVehicleItem = async (brand: string, model: string) => {
    try {
      const res = await vehicleService.getGroupedVehicles({
        brand,
        search: model,
        page: 1,
        limit: 5,
      });

      const matched = res.groupedModels.find(
        (gm) => gm.brand.toUpperCase() === brand.toUpperCase() && gm.model.toUpperCase() === model.toUpperCase()
      ) || res.groupedModels[0];

      if (matched) {
        onClose();
        onSelectModel(matched);
      } else {
        Alert.alert('Aviso', `No se encontró la ficha activa para ${brand} ${model}.`);
      }
    } catch (e) {
      console.error('Error opening vehicle from package:', e);
    }
  };

  const handleOpenCreateModal = () => {
    if (!userId) {
      if (onRequestLogin) onRequestLogin();
      return;
    }
    setEditingPackage(null);
    setCreateModalVisible(true);
  };

  const handleOpenEditModal = (pkg: VehiclePackage) => {
    setEditingPackage(pkg);
    setCreateModalVisible(true);
  };

  const handleDeletePackage = async (pkg: VehiclePackage) => {
    if (!userId) return;

    Alert.alert(
      'Eliminar Paquete',
      `¿Deseas eliminar el paquete "${pkg.title}"?`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Eliminar',
          style: 'destructive',
          onPress: async () => {
            const ok = await packageService.deletePackage(pkg.id, userId);
            if (ok) {
              setPackages((prev) => prev.filter((p) => p.id !== pkg.id));
              if (selectedPackageForDetail?.id === pkg.id) {
                setSelectedPackageForDetail(null);
              }
            } else {
              Alert.alert('Error', 'No se pudo eliminar el paquete.');
            }
          },
        },
      ]
    );
  };

  const displayedPackages = activeTab === 'mine'
    ? packages.filter((p) => userId && p.user_id === userId)
    : packages;

  return (
    <Modal visible={visible} animationType="slide" transparent={false} onRequestClose={onClose}>
      <View className="flex-1 bg-[#000000]">
        {/* Top Header */}
        <View className="bg-[#000000] pt-12 pb-3 px-5 border-b border-[#262626] flex-row items-center justify-between z-10">
          <View className="flex-row items-center space-x-2">
            <Ionicons name="cube" size={20} color="#C1121F" style={{ marginRight: 6 }} />
            <Text className="text-base font-bold font-sans text-[#F9F9F9]">
              PAQUETES DE AUTOS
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
          <View className="flex-1 px-4 pt-4">
            {/* Pestañas: Públicos vs Mis Paquetes */}
            <View className="flex-row bg-[#141414] border border-[#262626] p-1 rounded-2xl mb-4">
              <TouchableOpacity
                onPress={() => setActiveTab('public')}
                className={`flex-1 py-2.5 rounded-xl items-center flex-row justify-center space-x-1.5 ${
                  activeTab === 'public' ? 'bg-[#C1121F]' : ''
                }`}
              >
                <Ionicons
                  name="globe-outline"
                  size={14}
                  color={activeTab === 'public' ? '#FFFFFF' : '#A7A7A7'}
                />
                <Text
                  className={`text-xs font-sans font-bold uppercase ${
                    activeTab === 'public' ? 'text-white' : 'text-[#A7A7A7]'
                  }`}
                >
                  Públicos ({packages.length})
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => {
                  if (!userId) {
                    if (onRequestLogin) onRequestLogin();
                    return;
                  }
                  setActiveTab('mine');
                }}
                className={`flex-1 py-2.5 rounded-xl items-center flex-row justify-center space-x-1.5 ${
                  activeTab === 'mine' ? 'bg-[#C1121F]' : ''
                }`}
              >
                <Ionicons
                  name="person-outline"
                  size={14}
                  color={activeTab === 'mine' ? '#FFFFFF' : '#A7A7A7'}
                />
                <Text
                  className={`text-xs font-sans font-bold uppercase ${
                    activeTab === 'mine' ? 'text-white' : 'text-[#A7A7A7]'
                  }`}
                >
                  Mis Paquetes ({userId ? packages.filter((p) => p.user_id === userId).length : 0})
                </Text>
              </TouchableOpacity>
            </View>

            {/* Barra superior de acción: Crear Paquete */}
            <View className="flex-row justify-between items-center mb-4 bg-[#141414] border border-[#262626] p-3.5 rounded-2xl">
              <View className="flex-1 mr-2">
                <Text className="text-sm font-bold font-sans text-[#F9F9F9]">
                  {activeTab === 'public' ? 'Populares de la Comunidad' : 'Mis Colecciones Creadas'}
                </Text>
                <Text className="text-xs font-sans text-[#A7A7A7]">
                  {activeTab === 'public'
                    ? 'Toca cualquier paquete para ver en grande la descripción y autos.'
                    : 'Administra, edita o elimina los paquetes que has compartido.'}
                </Text>
              </View>

              <TouchableOpacity
                onPress={handleOpenCreateModal}
                className="bg-[#C1121F] active:bg-[#9E0D1B] px-3.5 py-2 rounded-xl flex-row items-center space-x-1.5"
              >
                <Ionicons name="add" size={16} color="#FFFFFF" />
                <Text className="text-xs font-sans font-bold text-white uppercase">
                  Crear
                </Text>
              </TouchableOpacity>
            </View>

            {loading && !refreshing ? (
              <View className="py-12 items-center">
                <ActivityIndicator size="large" color="#C1121F" />
                <Text className="text-xs font-sans text-[#A7A7A7] mt-3">
                  Cargando paquetes de la comunidad...
                </Text>
              </View>
            ) : displayedPackages.length === 0 ? (
              <View className="bg-[#141414] border border-[#262626] p-6 rounded-2xl items-center my-6">
                <Ionicons name="cube-outline" size={44} color="#C1121F" style={{ marginBottom: 10 }} />
                <Text className="text-sm font-bold font-sans text-[#F9F9F9] mb-1 text-center">
                  {activeTab === 'mine' ? 'NO HAS CREADO PAQUETES AÚN' : 'NO HAY PAQUETES DISPONIBLES'}
                </Text>
                <Text className="text-xs font-sans text-[#A7A7A7] text-center mb-4 leading-relaxed">
                  {activeTab === 'mine'
                    ? 'Crea tu primera colección personalizada de autos para la comunidad haciendo clic en "Crear".'
                    : 'Sé el primero en publicar un paquete temático de autos.'}
                </Text>
                <TouchableOpacity
                  onPress={handleOpenCreateModal}
                  className="bg-[#C1121F] active:bg-[#9E0D1B] px-4 py-2.5 rounded-xl flex-row items-center space-x-1"
                >
                  <Ionicons name="add" size={16} color="#FFFFFF" />
                  <Text className="text-xs font-sans font-bold text-white uppercase">CREAR PAQUETE</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <ScrollView
                showsVerticalScrollIndicator={false}
                refreshControl={
                  <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor="#C1121F" />
                }
                className="space-y-4 pb-6"
              >
                {displayedPackages.map((pkg) => {
                  const isOwner = userId && pkg.user_id === userId;

                  return (
                    <TouchableOpacity
                      key={pkg.id}
                      activeOpacity={0.9}
                      onPress={() => setSelectedPackageForDetail(pkg)}
                      className="bg-[#141414] border border-[#262626] active:border-[#C1121F] p-4 rounded-2xl mb-4"
                    >
                      {/* Header del paquete */}
                      <View className="flex-row justify-between items-start mb-2">
                        <View className="flex-1 pr-3">
                          <Text className="text-base font-bold font-sans text-[#F9F9F9] tracking-tight">
                            {pkg.title}
                          </Text>
                          <Text className="text-[11px] font-sans text-[#A7A7A7] mt-0.5">
                            Publicado por <Text className="text-[#F9F9F9] font-medium">{pkg.author_name}</Text>
                          </Text>
                        </View>

                        <View className="flex-row items-center space-x-2">
                          {/* Botón de Like / Popularidad */}
                          <TouchableOpacity
                            onPress={(e) => {
                              e.stopPropagation();
                              handleToggleLike(pkg);
                            }}
                            className={`flex-row items-center space-x-1.5 px-3 py-1.5 rounded-xl border ${
                              pkg.user_has_liked
                                ? 'bg-[#C1121F]/20 border-[#C1121F]'
                                : 'bg-[#0A0A0A] border-[#262626]'
                            }`}
                          >
                            <Ionicons
                              name={pkg.user_has_liked ? 'heart' : 'heart-outline'}
                              size={16}
                              color={pkg.user_has_liked ? '#C1121F' : '#A7A7A7'}
                            />
                            <Text
                              className={`text-xs font-sans font-bold ${
                                pkg.user_has_liked ? 'text-[#C1121F]' : 'text-[#A7A7A7]'
                              }`}
                            >
                              {pkg.likes_count}
                            </Text>
                          </TouchableOpacity>
                        </View>
                      </View>

                      {/* Descripción si existe */}
                      {pkg.description ? (
                        <Text
                          className="text-xs font-sans text-[#A7A7A7] mb-3 leading-relaxed"
                          numberOfLines={2}
                        >
                          {pkg.description}
                        </Text>
                      ) : null}

                      {/* Lista de vehículos del paquete */}
                      <Text className="text-[11px] font-sans text-[#646464] font-bold uppercase mb-2">
                        VEHÍCULOS EN ESTE PAQUETE ({pkg.items.length}):
                      </Text>
                      <View className="flex-row flex-wrap gap-1.5 mb-2">
                        {pkg.items.map((item, idx) => (
                          <View
                            key={idx}
                            className="bg-[#0A0A0A] border border-[#262626] px-2.5 py-1 rounded-xl flex-row items-center space-x-1 mr-1 mb-1"
                          >
                            <Ionicons name="car" size={12} color="#C1121F" style={{ marginRight: 3 }} />
                            <Text className="text-xs font-sans text-[#F9F9F9] font-medium">
                              {toTitleCase(item.brand)} {item.model}
                            </Text>
                          </View>
                        ))}
                      </View>

                      {/* Footer con indicación de expandir o botones de edición si es dueño */}
                      <View className="flex-row justify-between items-center pt-2 border-t border-[#262626] mt-1">
                        {isOwner ? (
                          <View className="flex-row items-center space-x-3">
                            <TouchableOpacity
                              onPress={(e) => {
                                e.stopPropagation();
                                handleOpenEditModal(pkg);
                              }}
                              className="bg-[#262626] px-3.5 py-1.5 rounded-lg flex-row items-center space-x-1.5 mr-2"
                            >
                              <Ionicons name="pencil" size={12} color="#FFFFFF" />
                              <Text className="text-[11px] font-sans text-white font-bold">Editar</Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                              onPress={(e) => {
                                e.stopPropagation();
                                handleDeletePackage(pkg);
                              }}
                              className="bg-[#C1121F]/20 border border-[#C1121F]/40 px-3.5 py-1.5 rounded-lg flex-row items-center space-x-1.5"
                            >
                              <Ionicons name="trash-outline" size={12} color="#C1121F" />
                              <Text className="text-[11px] font-sans text-[#C1121F] font-bold">Borrar</Text>
                            </TouchableOpacity>
                          </View>
                        ) : (
                          <View />
                        )}

                        <View className="flex-row items-center space-x-1">
                          <Text className="text-xs font-sans text-[#C1121F] font-bold">Ver más detalles</Text>
                          <Ionicons name="chevron-forward" size={14} color="#C1121F" />
                        </View>
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            )}
          </View>
        </LinearGradient>

        {/* Modal para Crear/Editar Paquete */}
        <CreatePackageModal
          visible={createModalVisible}
          userId={userId}
          authorName={authorName}
          editingPackage={editingPackage}
          onClose={() => setCreateModalVisible(false)}
          onPackageCreated={fetchPackages}
        />

        {/* Modal de Detalle Expandido del Paquete */}
        <PackageDetailModal
          visible={Boolean(selectedPackageForDetail)}
          packageItem={selectedPackageForDetail}
          currentUserId={userId}
          onClose={() => setSelectedPackageForDetail(null)}
          onSelectVehicle={handleSelectVehicleItem}
          onToggleLike={handleToggleLike}
          onEditPackage={handleOpenEditModal}
          onDeletePackage={handleDeletePackage}
        />
      </View>
    </Modal>
  );
};

