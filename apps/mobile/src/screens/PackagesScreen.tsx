import { getPackageImages } from '../services/packageImageService';
import { onDataChange } from '../lib/dataEvents';
import { errorMessage } from '../lib/serviceErrors';
import { appAlert as Alert } from '../components/AlertProvider';
import React, { useEffect, useState, useCallback, useRef } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  Animated,
  TextInput,
  Image,
} from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useAuth } from '../contexts/AuthContext';
import { VehiclePackage, packageService } from '../services/packageService';
import { vehicleService } from '../services/vehicleService';
import { supabase } from '../lib/supabase';
import { GroupedVehicleModel } from '../types/vehicle';
import { CreatePackageModal } from '../components/CreatePackageModal';
import { PackageDetailModal } from '../components/PackageDetailModal';
import { OpiCarAlertModal, OpiCarAlertConfig } from '../components/OpiCarAlertModal';
import { toTitleCase } from '../utils/formatters';
import { getVehicleBodyTypeInfo } from '../utils/vehicleHelpers';

interface PackagesScreenProps {
  userId?: string;
  onSelectModel: (groupedModel: GroupedVehicleModel) => void;
  onRequestLogin: () => void;
  userDisplayName?: string;
  initialTab?: 'public' | 'mine';
  onOpenProfile?: () => void;
}

interface AnimatedCardWrapperProps {
  index: number;
  children: React.ReactNode;
}

const AnimatedCardWrapper: React.FC<AnimatedCardWrapperProps> = ({ index, children }) => {
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(18)).current;

  useEffect(() => {
    const delay = Math.min(index * 45, 250);

    const timer = setTimeout(() => {
      Animated.parallel([
        Animated.timing(fadeAnim, {
          toValue: 1,
          duration: 280,
          useNativeDriver: true,
        }),
        Animated.timing(slideAnim, {
          toValue: 0,
          duration: 280,
          useNativeDriver: true,
        }),
      ]).start();
    }, delay);

    return () => clearTimeout(timer);
  }, [fadeAnim, slideAnim, index]);

  return (
    <Animated.View
      style={{
        opacity: fadeAnim,
        transform: [{ translateY: slideAnim }],
      }}
    >
      {children}
    </Animated.View>
  );
};

export const PackagesScreen: React.FC<PackagesScreenProps> = ({
  userId,
  onSelectModel,
  onRequestLogin,
  userDisplayName,
  initialTab,
}) => {
  const { user: authUser, profile } = useAuth();
  const effectiveUserId = userId || authUser?.id;
  const effectiveAuthorName =
    profile?.display_name || userDisplayName || authUser?.email?.split('@')[0] || 'Conductor';

  const [activeTab, setActiveTab] = useState<'public' | 'mine'>(initialTab || 'public');

  useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab);
    }
  }, [initialTab]);
  const [packages, setPackages] = useState<VehiclePackage[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');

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

  const [alertConfig, setAlertConfig] = useState<OpiCarAlertConfig>({
    visible: false,
    title: '',
    message: '',
  });

  // Valor animado nativo para el desplazamiento vertical de la lista de paquetes
  const scrollY = useRef(new Animated.Value(0)).current;

  // Animación de entrada suave para el botón Crear al cambiar a Mis Paquetes
  const createBtnAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (activeTab === 'mine') {
      createBtnAnim.setValue(0);
      Animated.spring(createBtnAnim, {
        toValue: 1,
        tension: 110,
        friction: 7,
        useNativeDriver: true,
      }).start();
    } else {
      Animated.timing(createBtnAnim, {
        toValue: 0,
        duration: 120,
        useNativeDriver: true,
      }).start();
    }
  }, [activeTab, createBtnAnim]);

  const loadPackages = useCallback(async () => {
    setLoading(true);
    try {
      const list = await packageService.getPublicPackages(userId); setPackages(list);
    } catch (err) { Alert.alert('No se pudieron cargar los paquetes', errorMessage(err, 'Revisa la conexión e inténtalo nuevamente.')); }
    finally { setLoading(false); }
  }, [userId]);

  useEffect(() => {
    loadPackages();
  }, [loadPackages]);

  useEffect(() => onDataChange(event => { if(event.entity === 'packages') void loadPackages(); }), [loadPackages]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try { const list = await packageService.getPublicPackages(userId); setPackages(list); }
    catch (err) { Alert.alert('No se pudieron actualizar los paquetes', errorMessage(err, 'Revisa la conexión.')); }
    finally { setRefreshing(false); }
  }, [userId]);

  const handleToggleLike = async (pkg: VehiclePackage) => {
    if (!userId) {
      onRequestLogin();
      return;
    }

    const currentlyLiked = Boolean(pkg.user_has_liked);
    const currentCount = pkg.likes_count || 0;

    setPackages((prev: VehiclePackage[]) =>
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
      setSelectedPackageForDetail((prev: VehiclePackage | null) =>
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
      setPackages((prev: VehiclePackage[]) =>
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
      const matched = await vehicleService.getModelByName(brand, model);

      if (matched) {
        onSelectModel(matched);
      } else {
        Alert.alert('Aviso', `No se encontró la ficha activa para ${brand} ${model}.`);
      }
    } catch (e) {
      Alert.alert('No se pudo abrir la ficha', errorMessage(e, 'Revisa la conexión.'));
    }
  };

  const handleOpenCreateModal = async () => {
    const activeUserId = effectiveUserId || userId || authUser?.id;
    if (!activeUserId) {
      if (onRequestLogin) onRequestLogin();
      return;
    }
    let count: number;
    try { count = await packageService.getUserPackagesCount(activeUserId); }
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
          setPackages((prev: VehiclePackage[]) => prev.filter((p) => p.id !== pkg.id));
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

  // Filtrado dinámico por pestaña y buscador
  const displayedPackages = packages.filter((pkg: VehiclePackage) => {
    if (activeTab === 'public') {
      if (pkg.is_public === false) return false;
    } else if (activeTab === 'mine') {
      if (!effectiveUserId || pkg.user_id !== effectiveUserId) return false;
    }

    const query = searchQuery.trim().toLowerCase();
    if (!query) return true;
    const matchTitle = (pkg.title || '').toLowerCase().includes(query);
    const matchDesc = (pkg.description || '').toLowerCase().includes(query);
    const matchAuthor = (pkg.author_name || '').toLowerCase().includes(query);
    const matchItem = pkg.items.some(
      (item) =>
        item.brand.toLowerCase().includes(query) ||
        item.model.toLowerCase().includes(query)
    );
    return matchTitle || matchDesc || matchAuthor || matchItem;
  });

  return (
    <View className="flex-1 bg-[#000000]">
      <LinearGradient
        colors={['#121212', '#080808', '#000000']}
        start={{ x: 0, y: 0 }}
        end={{ x: 0, y: 1 }}
        style={{ flex: 1 }}
      >
        <View className="pt-12 pb-2 px-4 items-center justify-center">
          {/* Subtítulo con ícono de caja al principio y sin 'Compara' */}
          <View className="flex-row items-center justify-center mb-1">
            <Ionicons name="cube" size={16} color="#E6192E" style={{ marginRight: 6 }} />
            <Text className="text-xs font-sans text-[#A7A7A7]">
              Grupos de vehículos creados por la comunidad
            </Text>
          </View>

          {/* BUSCADOR EN TIEMPO REAL CON COINCIDENCIA DE BÚSQUEDA */}
          <View className="w-full bg-[#141414] border border-[#2B2B2B] rounded-2xl px-4 py-3 flex-row items-center mt-2 shadow-md">
            <Ionicons name="search" size={18} color="#E6192E" style={{ marginRight: 8 }} />
            <TextInput
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder="Buscar paquete por nombre, auto o autor..."
              placeholderTextColor="#646464"
              className="flex-1 text-sm font-sans text-[#F9F9F9] p-0"
            />
            {searchQuery ? (
              <TouchableOpacity accessibilityLabel="Limpiar búsqueda" accessibilityRole="button" onPress={() => setSearchQuery('')}>
                <Ionicons name="close-circle" size={16} color="#A7A7A7" />
              </TouchableOpacity>
            ) : null}
          </View>
        </View>

        {/* PESTAÑAS SEPARADAS Y AMPLIAS CON MARGEN COINCIDENTE */}
        <View className="flex-row items-center justify-between px-4 pt-2 pb-3 z-10">
        <TouchableOpacity accessibilityRole="button"
          onPress={() => setActiveTab('public')}
          className={`flex-1 py-3 px-4 rounded-2xl border flex-row items-center justify-center space-x-2 mr-2.5 shadow-md ${
            activeTab === 'public'
              ? 'bg-[#E6192E] border-[#E6192E]'
              : 'bg-[#141414] border-[#2B2B2B]'
          }`}
        >
          <Ionicons
            name="globe-outline"
            size={16}
            color={activeTab === 'public' ? '#FFFFFF' : '#A7A7A7'}
          />
          <Text
            className={`text-xs font-sans font-extrabold uppercase tracking-wider ${
              activeTab === 'public' ? 'text-white' : 'text-[#A7A7A7]'
            }`}
          >
            Comunidad
          </Text>
        </TouchableOpacity>

        <TouchableOpacity accessibilityRole="button"
          onPress={() => {
            if (!userId) {
              onRequestLogin();
              return;
            }
            setActiveTab('mine');
          }}
          className={`flex-1 py-3 px-4 rounded-2xl border flex-row items-center justify-center space-x-2 ${
            activeTab === 'mine' ? 'mr-2.5' : ''
          } ${
            activeTab === 'mine'
              ? 'bg-[#E6192E] border-[#E6192E]'
              : 'bg-[#141414] border-[#2B2B2B]'
          }`}
        >
          <Ionicons
            name="person-outline"
            size={16}
            color={activeTab === 'mine' ? '#FFFFFF' : '#A7A7A7'}
          />
          <Text
            className={`text-xs font-sans font-extrabold uppercase tracking-wider ${
              activeTab === 'mine' ? 'text-white' : 'text-[#A7A7A7]'
            }`}
          >
            Mis Paquetes
          </Text>
        </TouchableOpacity>

        {/* Botón Crear Paquete animado al cambiar a la pestaña Mis Paquetes */}
        {activeTab === 'mine' ? (
          <Animated.View
            style={{
              opacity: createBtnAnim,
              transform: [
                {
                  scale: createBtnAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0.75, 1],
                  }),
                },
                {
                  translateX: createBtnAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [15, 0],
                  }),
                },
              ],
            }}
          >
            <TouchableOpacity accessibilityRole="button"
              onPress={handleOpenCreateModal}
              className="bg-[#E6192E] active:bg-[#B80F1E] px-4 py-3 rounded-2xl flex-row items-center space-x-1.5 shadow-xl ml-1"
            >
              <Ionicons name="add" size={18} color="#FFFFFF" />
              <Text className="text-white font-sans text-xs font-extrabold uppercase tracking-wider">
                Crear
              </Text>
            </TouchableOpacity>
          </Animated.View>
        ) : null}
      </View>

      <LinearGradient
        colors={['#121212', '#080808', '#000000']}
        start={{ x: 0, y: 0 }}
        end={{ x: 0, y: 1 }}
        style={{ flex: 1 }}
      >
        <View className="flex-1 px-3.5 pt-2">
          {loading ? (
            <View className="flex-1 justify-center items-center">
              <ActivityIndicator size="large" color="#E6192E" />
              <Text className="text-xs font-mono text-[#A7A7A7] mt-3">
                Cargando paquetes de vehículos...
              </Text>
            </View>
          ) : displayedPackages.length === 0 ? (
            <View className="flex-1 justify-center items-center py-20 px-4">
              <Ionicons name="cube-outline" size={48} color="#6A6A6A" style={{ marginBottom: 12 }} />
              <Text className="text-base font-bold font-sans text-[#F9F9F9] mb-1">
                {activeTab === 'mine' ? 'Aún no has creado paquetes' : 'No se encontraron paquetes'}
              </Text>
              <Text className="text-xs font-sans text-[#A7A7A7] text-center mb-6 leading-relaxed">
                {activeTab === 'mine'
                  ? 'Crea tu primer paquete comparativo de vehículos usando el botón Crear de arriba.'
                  : 'Intenta con otro término de búsqueda en el buscador.'}
              </Text>
              {activeTab === 'mine' ? (
                <TouchableOpacity accessibilityRole="button"
                  onPress={handleOpenCreateModal}
                  className="bg-[#E6192E] px-6 py-3 rounded-2xl flex-row items-center space-x-2"
                >
                  <Ionicons name="add-circle" size={18} color="#FFFFFF" />
                  <Text className="text-white font-sans font-extrabold text-xs uppercase">
                    Crear mi primer paquete
                  </Text>
                </TouchableOpacity>
              ) : null}
            </View>
          ) : (
            <Animated.FlatList
              data={displayedPackages}
              keyExtractor={(item) => item.id}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{ paddingBottom: 110 }}
              refreshControl={
                <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#E6192E" />
              }
              onScroll={Animated.event(
                [{ nativeEvent: { contentOffset: { y: scrollY } } }],
                { useNativeDriver: true }
              )}
              renderItem={({ item, index }) => {
                const ITEM_SIZE = 300;
                const itemY = index * ITEM_SIZE;

                const scale = scrollY.interpolate({
                  inputRange: [
                    itemY - 500,
                    itemY - 400,
                    itemY + 130,
                    itemY + 280,
                  ],
                  outputRange: [0.94, 1.0, 1.0, 0.88],
                  extrapolate: 'clamp',
                });

                const opacity = scrollY.interpolate({
                  inputRange: [
                    itemY - 500,
                    itemY - 400,
                    itemY + 130,
                    itemY + 280,
                  ],
                  outputRange: [0.95, 1.0, 1.0, 0.50],
                  extrapolate: 'clamp',
                });

                const isMyPackage = effectiveUserId && item.user_id === effectiveUserId;
                const likes = item.likes_count || 0;
                const userHasLiked = Boolean(item.user_has_liked);

                return (
                  <AnimatedCardWrapper index={index} key={item.id}>
                    <Animated.View
                      style={{
                        transform: [{ scale }],
                        opacity,
                      }}
                      className="mb-5"
                    >
                      <View className="bg-[#141414] border border-[#2B2B2B] rounded-3xl p-5 shadow-2xl">
                        {/* FILA SUPERIOR: CANTIDAD DE AUTOS + ETIQUETA VISIBILIDAD + CREADOR + BOTÓN DE LIKE */}
                        <View className="flex-row justify-between items-center mb-3">
                          <View className="flex-row items-center flex-1 pr-2">
                            <View className="flex-row items-center bg-[#E6192E]/15 border border-[#E6192E]/40 px-3 py-1 rounded-full mr-2 shadow-sm">
                              <Ionicons name="car-sport" size={13} color="#E6192E" style={{ marginRight: 4 }} />
                              <Text className="text-xs font-sans font-extrabold text-[#E6192E]">
                                {item.items.length} {item.items.length === 1 ? 'auto' : 'autos'}
                              </Text>
                            </View>

                            {/* Badge de Visibilidad (Público / Privado) para paquetes propios */}
                            {isMyPackage ? (
                              <View className={`flex-row items-center px-2.5 py-1 rounded-full border mr-2 shadow-sm ${
                                item.is_public !== false
                                  ? 'bg-[#2E7D32]/20 border-[#4CAF50]/50'
                                  : 'bg-[#1E1E1E] border-[#444444]'
                              }`}>
                                <Ionicons
                                  name={item.is_public !== false ? 'globe-outline' : 'lock-closed-outline'}
                                  size={12}
                                  color={item.is_public !== false ? '#4CAF50' : '#A7A7A7'}
                                  style={{ marginRight: 3 }}
                                />
                                <Text className={`text-[10px] font-sans font-extrabold uppercase ${
                                  item.is_public !== false ? 'text-[#4CAF50]' : 'text-[#A7A7A7]'
                                }`}>
                                  {item.is_public !== false ? 'Público' : 'Privado'}
                                </Text>
                              </View>
                            ) : null}

                            <Text className="text-xs font-sans text-[#A7A7A7]" numberOfLines={1}>
                              por <Text className="text-[#F9F9F9] font-bold">{item.author_name || 'Conductor'}</Text>
                            </Text>
                          </View>

                          {/* Botón de Like */}
                          <TouchableOpacity accessibilityRole="button"
                            onPress={() => handleToggleLike(item)}
                            className="flex-row items-center space-x-1.5 bg-[#1F1F1F] border border-[#333333] px-3 py-1.5 rounded-full shadow-sm"
                          >
                            <Ionicons
                              name={userHasLiked ? 'heart' : 'heart-outline'}
                              size={16}
                              color={userHasLiked ? '#E6192E' : '#A7A7A7'}
                            />
                            <Text className="text-xs font-sans font-extrabold text-[#F9F9F9]">
                              {likes}
                            </Text>
                          </TouchableOpacity>
                        </View>

                        {/* TÍTULO Y DESCRIPCIÓN DEL PAQUETE */}
                        <TouchableOpacity accessibilityRole="button"
                          activeOpacity={0.88}
                          onPress={() => setSelectedPackageForDetail(item)}
                          className="mb-3"
                        >
                          <Text className="text-lg font-extrabold font-sans text-[#F9F9F9] tracking-tight mb-1">
                            {item.title}
                          </Text>
                          {item.description ? (
                            <Text className="text-xs font-sans text-[#A7A7A7] leading-relaxed" numberOfLines={2}>
                              {item.description}
                            </Text>
                          ) : null}
                        </TouchableOpacity>

                        {/* TIRA HORIZONTAL DE RECUADROS CUADRADOS PERFECTOS (w-40 h-40) DESLIZABLE LIBREMENTE CON ICONO GIGANTE DE AUTO */}
                        <View className="relative my-1">
                          <ScrollView
                            horizontal
                            nestedScrollEnabled
                            showsHorizontalScrollIndicator={false}
                            className="flex-row py-1 pr-8"
                          >
                            {item.items.map((car, cIdx) => {
                              const bodyInfo = getVehicleBodyTypeInfo({
                                model: car.model,
                                vehicle_type: (car as any).body || (car as any).vehicle_type || '',
                              });

                              const carImageUrl = packageCarImages[`${car.brand.trim().toUpperCase()}::${car.model.trim().toUpperCase()}`] || (car as any).image_url;

                              return (
                                <TouchableOpacity accessibilityRole="button"
                                  key={`${car.brand}-${car.model}-${cIdx}`}
                                  activeOpacity={0.85}
                                  onPress={() => setSelectedPackageForDetail(item)}
                                  className="bg-[#0D0D0D] border border-[#222222] w-40 h-40 rounded-2xl p-3.5 justify-between mr-3 shadow-xl active:border-[#E6192E] relative overflow-hidden"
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
                                </TouchableOpacity>
                              );
                            })}
                          </ScrollView>

                          {/* Indicador de Flecha Roja Prominente para Deslizar */}
                          <View className="absolute right-0 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-[#E6192E] items-center justify-center pointer-events-none shadow-xl border border-white/20">
                            <Ionicons name="chevron-forward" size={18} color="#FFFFFF" />
                          </View>
                        </View>

                        {/* Footer Acciones del Paquete si es del Usuario */}
                        {isMyPackage ? (
                          <View className="pt-3 mt-2 border-t border-[#262626] flex-row justify-end space-x-2">
                            <TouchableOpacity accessibilityRole="button"
                              onPress={() => handleEditPackage(item)}
                              className="bg-[#222222] border border-[#333333] px-3.5 py-1.5 rounded-xl flex-row items-center space-x-1.5 mr-2"
                            >
                              <Ionicons name="create-outline" size={14} color="#F9F9F9" />
                              <Text className="text-xs font-sans font-bold text-[#F9F9F9]">Editar</Text>
                            </TouchableOpacity>

                            <TouchableOpacity accessibilityRole="button"
                              onPress={() => handleDeletePackage(item)}
                              className="bg-[#222222] border border-[#333333] px-3.5 py-1.5 rounded-xl flex-row items-center space-x-1.5"
                            >
                              <Ionicons name="trash-outline" size={14} color="#E6192E" />
                              <Text className="text-xs font-sans font-bold text-[#E6192E]">Eliminar</Text>
                            </TouchableOpacity>
                          </View>
                        ) : null}
                      </View>
                    </Animated.View>
                  </AnimatedCardWrapper>
                );
              }}
            />
          )}
        </View>
      </LinearGradient>

      {/* Modal de Creación / Edición de Paquete */}
      <CreatePackageModal
        visible={createModalVisible}
        userId={effectiveUserId}
        authorName={effectiveAuthorName}
        editingPackage={editingPackage}
        onClose={() => setCreateModalVisible(false)}
        onPackageCreated={() => {
          loadPackages();
        }}
      />

      {/* Modal de Detalle de Paquete */}
      <PackageDetailModal
        visible={Boolean(selectedPackageForDetail)}
        packageItem={selectedPackageForDetail}
        currentUserId={userId}
        onClose={() => setSelectedPackageForDetail(null)}
        onToggleLike={(pkg) => handleToggleLike(pkg)}
        onSelectVehicle={(brand: string, model: string) => {
          setSelectedPackageForDetail(null);
          handleSelectVehicleItem(brand, model);
        }}
        onEditPackage={(pkg) => {
          setSelectedPackageForDetail(null);
          handleEditPackage(pkg);
        }}
        onDeletePackage={(pkg) => {
          handleDeletePackage(pkg);
        }}
      />

      {/* Ventana Emergente Personalizada OpiCar */}
      <OpiCarAlertModal
        {...alertConfig}
        onClose={() => setAlertConfig((prev) => ({ ...prev, visible: false }))}
      />
      </LinearGradient>
    </View>
  );
};
