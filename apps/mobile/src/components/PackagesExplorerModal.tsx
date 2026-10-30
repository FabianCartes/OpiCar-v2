import { getPackageImages } from '../services/packageImageService';
import { onDataChange } from '../lib/dataEvents';
import { errorMessage } from '../lib/serviceErrors';
import { appAlert as Alert } from '../components/AlertProvider';
import React, { useEffect, useState, useCallback } from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  RefreshControl,
  Image,
} from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { packageService, VehiclePackage } from '../services/packageService';
import { vehicleService } from '../services/vehicleService';
import { GroupedVehicleModel } from '../types/vehicle';
import { toTitleCase } from '../utils/formatters';
import { getVehicleBodyTypeInfo } from '../utils/vehicleHelpers';
import { CreatePackageModal } from './CreatePackageModal';
import { PackageDetailModal } from './PackageDetailModal';
import { OpiCarAlertModal, OpiCarAlertConfig } from './OpiCarAlertModal';
import { useAuth } from '../contexts/AuthContext';
import { supabase } from '../lib/supabase';

interface PackagesExplorerModalProps {
  visible: boolean;
  userId?: string;
  authorName?: string;
  onClose: () => void;
  onSelectModel?: (groupedModel: GroupedVehicleModel) => void;
  onRequestLogin?: () => void;
}

export const PackagesExplorerModal: React.FC<PackagesExplorerModalProps> = ({
  userId,
  authorName,
  onClose,
  onSelectModel,
  onRequestLogin,
  visible,
}) => {
  const { user: authUser } = useAuth();
  const effectiveUserId = userId || authUser?.id;
  const [activeTab, setActiveTab] = useState<'public' | 'mine'>('public');
  const [packages, setPackages] = useState<VehiclePackage[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);

  const [createModalVisible, setCreateModalVisible] = useState<boolean>(false);
  const [editingPackage, setEditingPackage] = useState<VehiclePackage | null>(null);
  const [selectedPackageForDetail, setSelectedPackageForDetail] = useState<VehiclePackage | null>(null);
  const [packageCarImages, setPackageCarImages] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!packages || packages.length === 0) return;
    let isMounted = true;
    (async () => {
      try {
        const images=await getPackageImages(packages.flatMap(p=>p.items));
        const map: Record<string,string>={};
        Object.entries(images).forEach(([key,image])=>{ if(image.image_url) map[key]=image.image_url; });
        if(isMounted) setPackageCarImages(map);
      } catch (e) {
        console.warn('Error loading package car images:', e);
      }
    })();

    return () => {
      isMounted = false;
    };
  }, [packages]);

  // Ventana emergente personalizada
  const [alertConfig, setAlertConfig] = useState<OpiCarAlertConfig>({
    visible: false,
    title: '',
    message: '',
  });

  const loadPackages = useCallback(async () => {
    setLoading(true);
    try {
      const list = await packageService.getPublicPackages(userId); setPackages(list);
    } catch (err) { Alert.alert('No se pudieron cargar los paquetes', errorMessage(err, 'Revisa la conexión e inténtalo nuevamente.')); }
    finally { setLoading(false); }
  }, [userId]);

  useEffect(() => {
    if (visible) {
      loadPackages();
    }
  }, [visible, loadPackages]);

  const handleRefresh = async () => {
    setRefreshing(true);
    try { const list = await packageService.getPublicPackages(userId); setPackages(list); }
    catch (err) { Alert.alert('No se pudieron actualizar los paquetes', errorMessage(err, 'Revisa la conexión.')); }
    finally { setRefreshing(false); }
  };

  const handleToggleLike = async (pkg: VehiclePackage) => {
    if (!userId) {
      if (onRequestLogin) onRequestLogin();
      return;
    }

    const currentlyLiked = Boolean(pkg.user_has_liked);
    const currentCount = pkg.likes_count || 0;

    setPackages((prev) =>
      prev.map((p) => {
        if (p.id === pkg.id) {
          return {
            ...p,
            user_has_liked: !currentlyLiked,
            likes_count: currentlyLiked ? Math.max(0, currentCount - 1) : currentCount + 1,
          };
        }
        return p;
      })
    );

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

    const { error, liked, newCount } = await packageService.toggleLikePackage(pkg.id, userId);
    if (!error) {
      setPackages(previous => previous.map(p => p.id === pkg.id ? {...p, user_has_liked:liked, likes_count:newCount} : p));
      setSelectedPackageForDetail(previous => previous?.id === pkg.id ? {...previous,user_has_liked:liked,likes_count:newCount} : previous);
    }
    if (error) {
      setSelectedPackageForDetail(previous => previous?.id === pkg.id ? {...previous,user_has_liked:currentlyLiked,likes_count:currentCount} : previous);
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
      setAlertConfig({
        visible: true,
        type: 'danger',
        title: 'ERROR',
        message: error,
        onConfirm: () => setAlertConfig((prev) => ({ ...prev, visible: false })),
      });
    }
  };

  const handleSelectVehicleItem = async (brand: string, model: string) => {
    try {
      const matched = await vehicleService.getModelByName(brand, model);

      if (matched) {
        onClose();
        if (onSelectModel) onSelectModel(matched);
      } else {
        setAlertConfig({
          visible: true,
          type: 'info',
          title: 'AVISO',
          message: `No se encontró la ficha activa para ${brand} ${model}.`,
          onConfirm: () => setAlertConfig((prev) => ({ ...prev, visible: false })),
        });
      }
    } catch (e) {
      Alert.alert('No se pudo abrir la ficha', errorMessage(e, 'Revisa la conexión.'));
    }
  };

  const handleOpenCreateModal = async () => {
    if (!effectiveUserId) {
      if (onRequestLogin) onRequestLogin();
      return;
    }
    let count: number;
    try { count = await packageService.getUserPackagesCount(effectiveUserId); }
    catch (err) { Alert.alert('No se pudo comprobar tu cuenta', errorMessage(err, 'Revisa la conexión.')); return; }
    if (count >= 2) {
      setAlertConfig({
        visible: true,
        type: 'info',
        title: 'LÍMITE ALCANZADO',
        message: 'Solamente pueden crearse 2 paquetes por persona.',
        onConfirm: () => setAlertConfig((prev) => ({ ...prev, visible: false })),
      });
      return;
    }
    setEditingPackage(null);
    setCreateModalVisible(true);
  };

  const handleEditPackage = (pkg: VehiclePackage) => {
    setEditingPackage(pkg);
    setCreateModalVisible(true);
  };

  const handleDeletePackage = async (pkg: VehiclePackage) => {
    if (!userId) return;

    setAlertConfig({
      visible: true,
      type: 'confirm',
      title: '¿ELIMINAR PAQUETE?',
      message: `¿Estás seguro de que deseas eliminar tu paquete "${pkg.title}"? Esta acción es permanente.`,
      confirmText: 'ELIMINAR',
      cancelText: 'CANCELAR',
      onConfirm: async () => {
        setAlertConfig((prev) => ({ ...prev, loading: true }));
        const ok = await packageService.deletePackage(pkg.id, userId);
        setAlertConfig((prev) => ({ ...prev, visible: false, loading: false }));
        if (ok) {
          setPackages((prev) => prev.filter((p) => p.id !== pkg.id));
          if (selectedPackageForDetail?.id === pkg.id) {
            setSelectedPackageForDetail(null);
          }
        } else {
          setAlertConfig({
            visible: true,
            type: 'danger',
            title: 'ERROR',
            message: 'No se pudo eliminar el paquete. Inténtalo de nuevo.',
            onConfirm: () => setAlertConfig((prev) => ({ ...prev, visible: false })),
          });
        }
      },
    });
  };

  const displayedPackages = activeTab === 'mine'
    ? packages.filter((p) => userId && p.user_id === userId)
    : packages.filter((p) => p.is_public !== false);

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
        {/* Top Header */}
        <View className="bg-[#000000] pt-12 pb-3 px-5 border-b border-[#262626] flex-row items-center justify-between z-10">
          <View className="flex-row items-center space-x-2">
            <Ionicons name="cube" size={20} color="#E6192E" style={{ marginRight: 6 }} />
            <Text className="text-base font-bold font-sans text-[#F9F9F9]">
              PAQUETES DE AUTOS
            </Text>
          </View>

          <TouchableOpacity accessibilityRole="button"
            accessibilityLabel="Cerrar" onPress={onClose}
            className="w-8 h-8 rounded-full bg-[#141414] border border-[#262626] items-center justify-center"
          >
            <Ionicons name="close" size={18} color="#A7A7A7" />
          </TouchableOpacity>
        </View>

        <LinearGradient
          colors={['#121212', '#080808', '#000000']}
          start={{ x: 0, y: 0 }}
          end={{ x: 0, y: 1 }}
          style={{ flex: 1 }}
        >
          <View className="flex-1 px-4 pt-4">
            {/* Pestañas: Públicos vs Mis Paquetes */}
            <View className="flex-row bg-[#141414] border border-[#262626] p-1 rounded-2xl mb-4">
              <TouchableOpacity accessibilityRole="button"
                onPress={() => setActiveTab('public')}
                className={`flex-1 py-2.5 rounded-xl items-center flex-row justify-center space-x-1.5 ${
                  activeTab === 'public' ? 'bg-[#E6192E]' : ''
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

              <TouchableOpacity accessibilityRole="button"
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

              <TouchableOpacity accessibilityRole="button"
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
                <TouchableOpacity accessibilityRole="button"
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
                    <View
                      key={pkg.id}


                      className="bg-[#141414] border border-[#262626] active:border-[#C1121F] p-4 rounded-2xl mb-4"
                    >
                      {/* FILA SUPERIOR: CANTIDAD DE AUTOS + CREADOR + BOTÓN DE LIKE */}
                      <View className="flex-row justify-between items-center mb-3">
                        <View className="flex-row items-center flex-1 pr-2">
                          <View className="flex-row items-center bg-[#E6192E]/15 border border-[#E6192E]/40 px-3 py-1 rounded-full mr-2.5 shadow-sm">
                            <Ionicons name="car-sport" size={13} color="#E6192E" style={{ marginRight: 4 }} />
                            <Text className="text-xs font-sans font-extrabold text-[#E6192E]">
                              {pkg.items.length} {pkg.items.length === 1 ? 'auto' : 'autos'}
                            </Text>
                          </View>

                          <Text className="text-xs font-sans text-[#A7A7A7]" numberOfLines={1}>
                            por <Text className="text-[#F9F9F9] font-bold">{pkg.author_name || 'Conductor'}</Text>
                          </Text>
                        </View>

                        {/* Botón de Like */}
                        <TouchableOpacity accessibilityRole="button"
                          onPress={(e) => {
                            e.stopPropagation();
                            handleToggleLike(pkg);
                          }}
                          className="flex-row items-center space-x-1.5 bg-[#1F1F1F] border border-[#333333] px-3 py-1.5 rounded-full shadow-sm"
                        >
                          <Ionicons
                            name={pkg.user_has_liked ? 'heart' : 'heart-outline'}
                            size={16}
                            color={pkg.user_has_liked ? '#E6192E' : '#A7A7A7'}
                          />
                          <Text className="text-xs font-sans font-extrabold text-[#F9F9F9]">
                            {pkg.likes_count}
                          </Text>
                        </TouchableOpacity>
                      </View>

                      {/* TÍTULO Y DESCRIPCIÓN DEL PAQUETE */}
                      <TouchableOpacity accessibilityRole="button" onPress={() => setSelectedPackageForDetail(pkg)}><Text className="text-lg font-extrabold font-sans text-[#F9F9F9] tracking-tight mb-1">
                        {pkg.title}
                      </Text></TouchableOpacity>
                      {pkg.description ? (
                        <Text className="text-xs font-sans text-[#A7A7A7] leading-relaxed mb-3" numberOfLines={2}>
                          {pkg.description}
                        </Text>
                      ) : null}

                      {/* TIRA HORIZONTAL DE RECUADROS GIGANTES DE AUTOS (DESLIZABLE LIBREMENTE) */}
                      <View className="relative my-1">
                        <ScrollView
                          horizontal
                          nestedScrollEnabled
                          showsHorizontalScrollIndicator={false}
                          className="flex-row py-1 pr-8"
                        >
                          {pkg.items.map((car, cIdx) => {
                            const bodyInfo = getVehicleBodyTypeInfo({
                              model: car.model,
                              vehicle_type: (car as any).body || (car as any).vehicle_type || '',
                            });

                            const carImageUrl = packageCarImages[`${car.brand.trim().toUpperCase()}::${car.model.trim().toUpperCase()}`] || (car as any).image_url;

                            return (
                              <View
                                key={`${car.brand}-${car.model}-${cIdx}`}
                                className="bg-[#0D0D0D] border border-[#222222] w-40 h-40 rounded-2xl p-3.5 justify-between mr-3 shadow-xl relative overflow-hidden"
                              >
                                {/* Foto del auto o Silueta de Carrocería Semitransparente */}
                                {carImageUrl ? (
                                  <>
                                    <Image
                                      source={{ uri: carImageUrl }}
                                      style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, opacity: 0.8 }}
                                      resizeMode="cover"
                                    />
                                    {/* Sombra de degradado en la base para reemplazar el recuadro negro rígido */}
                                    <LinearGradient
                                      colors={['transparent', 'rgba(0,0,0,0.75)', '#050505']}
                                      style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: 80, zIndex: 5 }}
                                    />
                                  </>
                                ) : (
                                  <View
                                    pointerEvents="none"
                                    className="absolute inset-0 items-center justify-center z-0"
                                    style={{ opacity: 0.14, marginTop: -6 }}
                                  >
                                    {bodyInfo.iconFamily === 'MaterialCommunityIcons' ? (
                                      <MaterialCommunityIcons
                                        name={bodyInfo.iconName as any}
                                        size={130}
                                        color="#E6192E"
                                      />
                                    ) : (
                                      <Ionicons
                                        name={bodyInfo.iconName as any}
                                        size={130}
                                        color="#E6192E"
                                      />
                                    )}
                                  </View>
                                )}

                                {/* Fila Superior: Marca en texto blanco limpio con sombra + Año en badge sutil */}
                                <View className="flex-row items-center justify-between z-10">
                                  <Text className="text-xs font-sans font-extrabold text-[#F9F9F9] tracking-wide flex-1 pr-1 shadow-md drop-shadow-md" numberOfLines={1}>
                                    {toTitleCase(car.brand)}
                                  </Text>

                                  {car.year ? (
                                    <View className="bg-black/60 border border-white/20 px-2 py-0.5 rounded-md shrink-0 backdrop-blur-md">
                                      <Text className="text-[10px] font-sans font-bold text-[#E0E0E0]">
                                        {car.year}
                                      </Text>
                                    </View>
                                  ) : null}
                                </View>

                                {/* Fila Inferior: Nombre del Modelo y Tipo de Carrocería con flotado limpio sobre la foto */}
                                <View className="z-10 pt-1 pb-0">
                                  <Text className="text-base font-extrabold font-sans text-[#FFFFFF] tracking-tight drop-shadow-lg" numberOfLines={1}>
                                    {car.model}
                                  </Text>
                                  <Text className="text-[11px] font-sans text-[#E0E0E0] font-semibold mt-0.5 drop-shadow-md" numberOfLines={1}>
                                    {bodyInfo.label}
                                  </Text>
                                </View>
                              </View>
                            );
                          })}
                        </ScrollView>

                        {/* Indicador de Flecha Roja Prominente para Deslizar */}
                        <View className="absolute right-0 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-[#E6192E] items-center justify-center pointer-events-none shadow-xl border border-white/20">
                          <Ionicons name="chevron-forward" size={18} color="#FFFFFF" />
                        </View>
                      </View>

                      {/* Footer con indicación de expandir o botones de edición si es dueño */}
                      <View className="flex-row justify-between items-center pt-2 border-t border-[#262626] mt-1">
                        {isOwner ? (
                          <View className="flex-row items-center space-x-3">
                            <TouchableOpacity accessibilityRole="button"
                              onPress={(e) => {
                                e.stopPropagation();
                                handleEditPackage(pkg);
                              }}
                              className="bg-[#262626] px-3.5 py-1.5 rounded-lg flex-row items-center space-x-1.5 mr-2"
                            >
                              <Ionicons name="pencil" size={12} color="#FFFFFF" />
                              <Text className="text-[11px] font-sans text-white font-bold">Editar</Text>
                            </TouchableOpacity>

                            <TouchableOpacity accessibilityRole="button"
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
                    </View>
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
          onPackageCreated={loadPackages}
        />

        {/* Modal de Detalle Expandido del Paquete */}
        <PackageDetailModal
          visible={Boolean(selectedPackageForDetail)}
          packageItem={selectedPackageForDetail}
          currentUserId={userId}
          onClose={() => setSelectedPackageForDetail(null)}
          onSelectVehicle={handleSelectVehicleItem}
          onToggleLike={handleToggleLike}
          onEditPackage={handleEditPackage}
          onDeletePackage={handleDeletePackage}
        />

        {/* Ventana Emergente Personalizada OpiCar */}
        <OpiCarAlertModal
          {...alertConfig}
          onClose={() => setAlertConfig((prev) => ({ ...prev, visible: false }))}
        />
      </View>
    </Modal>
  );
};

