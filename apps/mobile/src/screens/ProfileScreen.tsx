import { appAlert as Alert } from '../components/AlertProvider';
import { onDataChange } from '../lib/dataEvents';
import { errorMessage } from '../lib/serviceErrors';
import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Text,
  View,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  Modal,
  ScrollView,
  Image,
  Animated,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import * as ImagePicker from 'expo-image-picker';
import * as ImageManipulator from 'expo-image-manipulator';
import { useAuth } from '../contexts/AuthContext';
import { supabase } from '../lib/supabase';
import { reviewService } from '../services/reviewService';
import { favoriteService } from '../services/favoriteService';
import { packageService } from '../services/packageService';
import { vehicleService } from '../services/vehicleService';
import { GroupedVehicleModel } from '../types/vehicle';
import { toTitleCase, formatModelName } from '../utils/formatters';
import { AdminReportsModal } from '../components/AdminReportsModal';
import { FavoriteVehiclesModal } from '../components/FavoriteVehiclesModal';
import { PackagesExplorerModal } from '../components/PackagesExplorerModal';
import { PhotoCreditsModal } from '../components/PhotoCreditsModal';
import { OpiCarAlertModal, OpiCarAlertConfig } from '../components/OpiCarAlertModal';

interface ProfileScreenProps {
  onBackToTelemetry?: () => void;
  onOpenPackagesTab?: (subTab?: 'public' | 'mine') => void;
  onSelectModel?: (groupedModel: GroupedVehicleModel, autoScrollToReview?: boolean) => void;
  onRequestLogin?: () => void;
}

export const ProfileScreen: React.FC<ProfileScreenProps> = ({
  onBackToTelemetry,
  onOpenPackagesTab,
  onSelectModel,
  onRequestLogin,
}) => {
  const { user, profile, signOut, updateProfile } = useAuth();
  const [isEditing, setIsEditing] = useState<boolean>(false);
  const [showAvatarPickerModal, setShowAvatarPickerModal] = useState<boolean>(false);
  const [uploadingAvatar, setUploadingAvatar] = useState<boolean>(false);
  const [showAllReviewsModal, setShowAllReviewsModal] = useState<boolean>(false);
  const [showAdminModal, setShowAdminModal] = useState<boolean>(false);
  const [showFavoritesModal, setShowFavoritesModal] = useState<boolean>(false);
  const [showPackagesModal, setShowPackagesModal] = useState<boolean>(false);
  const [showCreditsModal, setShowCreditsModal] = useState<boolean>(false);
  const [favoriteCount, setFavoriteCount] = useState<number>(0);
  const [userPackagesCount, setUserPackagesCount] = useState<number>(0);
  const [newDisplayName, setNewDisplayName] = useState<string>(profile?.display_name || '');
  const [saving, setSaving] = useState<boolean>(false);
  const [loggingOut, setLoggingOut] = useState<boolean>(false);
  const [userReviews, setUserReviews] = useState<any[]>([]);
  const [loadingReviews, setLoadingReviews] = useState<boolean>(true);

  // Estado para la ventana emergente personalizada OpiCar
  const [alertConfig, setAlertConfig] = useState<OpiCarAlertConfig>({
    visible: false,
    title: '',
    message: '',
  });

  // Animación de desvanecimiento del logo de fondo al hacer scroll
  const scrollY = useRef(new Animated.Value(0)).current;
  const logoOpacity = scrollY.interpolate({
    inputRange: [0, 130],
    outputRange: [0.15, 0],
    extrapolate: 'clamp',
  });

  const fetchFavoritesCount = useCallback(async () => {
    if (!user) return;
    try { const keys = await favoriteService.getFavoriteKeys(user.id); setFavoriteCount(keys.size); }
    catch (err) { Alert.alert('No se pudieron cargar tus favoritos',errorMessage(err,'Revisa la conexión.')); }
  }, [user]);

  const fetchUserPackagesCount = useCallback(async () => {
    if (!user) return;
    try { const count = await packageService.getUserPackagesCount(user.id); setUserPackagesCount(count); }
    catch (err) { Alert.alert('No se pudieron cargar tus paquetes',errorMessage(err,'Revisa la conexión.')); }
  }, [user]);

  useEffect(() => {
    fetchFavoritesCount();
    fetchUserPackagesCount();
  }, [fetchFavoritesCount, fetchUserPackagesCount]);

  const fetchUserReviews = useCallback(async () => {
    if (!user) return;
    setLoadingReviews(true);
    try {
      const data = await reviewService.getUserReviews(user.id);

      setUserReviews(data || []);
    } catch (err) {
      Alert.alert('No se pudieron cargar tus reseñas',errorMessage(err,'Revisa la conexión.'));
    } finally {
      setLoadingReviews(false);
    }
  }, [user]);

  useEffect(() => {
    fetchUserReviews();
  }, [fetchUserReviews]);

  useEffect(() => onDataChange(event => {
    if(event.entity === 'reviews') void fetchUserReviews();
    if(event.entity === 'favorites') void fetchFavoritesCount();
    if(event.entity === 'packages') void fetchUserPackagesCount();
  }), [fetchUserReviews,fetchFavoritesCount,fetchUserPackagesCount]);

  const handleReviewPress = async (veh: any) => {
    if (!veh || !veh.brand || !veh.model || !onSelectModel) return;
    try {
      const matched = await vehicleService.getModelByName(veh.brand, veh.model);

      if (matched && onSelectModel) {
        if (showAllReviewsModal) setShowAllReviewsModal(false);
        onSelectModel(matched, true);
      }
    } catch (e) {
      Alert.alert('No se pudo abrir la ficha',errorMessage(e,'Revisa la conexión.'));
    }
  };

  const processAndUploadAvatar = async (uri: string) => {
    if (!user) return;

    setUploadingAvatar(true);
    try {
      // 1. Redimensionar a máximo 500x500px y comprimir a calidad ~0.7
      const manipulated = await ImageManipulator.manipulateAsync(
        uri,
        [{ resize: { width: 500, height: 500 } }],
        { compress: 0.7, format: ImageManipulator.SaveFormat.JPEG }
      );

      // 2. Convertir URI en ArrayBuffer para Supabase Storage
      const response = await fetch(manipulated.uri);
      const arrayBuffer = await response.arrayBuffer();

      const filePath = `${user.id}/avatar.jpg`;

      // 3. Subir archivo a Supabase Storage en el bucket 'avatars' con upsert: true
      const { error: uploadError } = await supabase.storage
        .from('avatars')
        .upload(filePath, arrayBuffer, {
          contentType: 'image/jpeg',
          upsert: true,
        });

      if (uploadError) {
        throw new Error(uploadError.message || 'Error al subir la imagen al servidor.');
      }

      // 4. Obtener URL pública con timestamp para forzar refresco inmediato de caché
      const { data: publicUrlData } = supabase.storage
        .from('avatars')
        .getPublicUrl(filePath);

      const avatarUrlWithCacheBust = `${publicUrlData.publicUrl}?t=${Date.now()}`;

      // 5. Actualizar la tabla profiles y AuthContext
      const { error: updateError } = await updateProfile(
        profile?.display_name || user.email?.split('@')[0] || 'Conductor',
        avatarUrlWithCacheBust
      );

      if (updateError) {
        throw new Error(updateError);
      }

      setAlertConfig({
        visible: true,
        type: 'success',
        title: '¡FOTO ACTUALIZADA!',
        message: 'Tu foto de perfil se ha actualizado correctamente.',
        confirmText: 'ENTENDIDO',
        onConfirm: () => setAlertConfig((prev) => ({ ...prev, visible: false })),
      });
    } catch (err: any) {
      console.error('Error al procesar/subir foto de perfil:', err);
      setAlertConfig({
        visible: true,
        type: 'danger',
        title: 'ERROR DE SUBIDA',
        message: err?.message || 'No se pudo subir la foto de perfil. Inténtalo nuevamente.',
        onConfirm: () => setAlertConfig((prev) => ({ ...prev, visible: false })),
      });
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handlePickImage = async (source: 'camera' | 'gallery') => {
    if (!user) return;

    try {
      if (source === 'camera') {
        const { status } = await ImagePicker.requestCameraPermissionsAsync();
        if (status !== 'granted') {
          setAlertConfig({
            visible: true,
            type: 'info',
            title: 'PERMISO DENEGADO',
            message: 'Necesitamos permiso de acceso a tu cámara para tomar una foto de perfil.',
            onConfirm: () => setAlertConfig((prev) => ({ ...prev, visible: false })),
          });
          return;
        }

        const result = await ImagePicker.launchCameraAsync({
          mediaTypes: ['images'],
          allowsEditing: true,
          aspect: [1, 1],
          quality: 1,
        });

        if (result.canceled || !result.assets || result.assets.length === 0) {
          return;
        }

        await processAndUploadAvatar(result.assets[0].uri);
      } else {
        const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (status !== 'granted') {
          setAlertConfig({
            visible: true,
            type: 'info',
            title: 'PERMISO DENEGADO',
            message: 'Necesitamos permiso de acceso a tu galería para cambiar tu foto de perfil.',
            onConfirm: () => setAlertConfig((prev) => ({ ...prev, visible: false })),
          });
          return;
        }

        const result = await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ['images'],
          allowsEditing: true,
          aspect: [1, 1],
          quality: 1,
        });

        if (result.canceled || !result.assets || result.assets.length === 0) {
          return;
        }

        await processAndUploadAvatar(result.assets[0].uri);
      }
    } catch (err: any) {
      console.error('Error seleccionando imagen:', err);
      setAlertConfig({
        visible: true,
        type: 'danger',
        title: 'ERROR',
        message: err?.message || 'Ocurrió un error al abrir la cámara o galería.',
        onConfirm: () => setAlertConfig((prev) => ({ ...prev, visible: false })),
      });
    }
  };

  const handleSaveProfile = async () => {
    if (!newDisplayName.trim()) return;
    setSaving(true);
    const { error } = await updateProfile(newDisplayName.trim());
    setSaving(false);
    if (error) {
      setAlertConfig({
        visible: true,
        type: 'danger',
        title: 'ERROR',
        message: error,
        onConfirm: () => setAlertConfig((prev) => ({ ...prev, visible: false })),
      });
    } else {
      setIsEditing(false);
    }
  };

  const handleSignOut = () => {
    setAlertConfig({
      visible: true,
      type: 'logout',
      title: '¿CERRAR SESIÓN?',
      message: '¿Estás seguro de que deseas cerrar sesión en OpiCar?',
      confirmText: 'CERRAR SESIÓN',
      cancelText: 'CANCELAR',
      onConfirm: async () => {
        setAlertConfig((prev) => ({ ...prev, loading: true }));
        const { error } = await signOut();
        setAlertConfig((prev) => ({ ...prev, visible: false, loading: false }));
        if (error) {
          setAlertConfig({
            visible: true,
            type: 'danger',
            title: 'ERROR',
            message: error,
            onConfirm: () => setAlertConfig((prev) => ({ ...prev, visible: false })),
          });
        }
      },
    });
  };

  const handleDeleteReview = (reviewId: string) => {
    setAlertConfig({
      visible: true,
      type: 'confirm',
      title: '¿ELIMINAR RESEÑA?',
      message: '¿Estás seguro de que deseas eliminar esta reseña permanentemente?',
      confirmText: 'ELIMINAR',
      cancelText: 'CANCELAR',
      onConfirm: async () => {
        setAlertConfig((prev) => ({ ...prev, loading: true }));
        const deleted = await reviewService.deleteReview(reviewId);
        if (!deleted) { Alert.alert('No se pudo eliminar', 'El servidor no confirmó la eliminación.'); return; }
        await fetchUserReviews();
        setAlertConfig((prev) => ({ ...prev, visible: false, loading: false }));
      },
    });
  };

  const initialLetter = (profile?.display_name || user?.email || 'U')[0].toUpperCase();
  const reviewCount = userReviews.length;

  return (
    <View className="flex-1 bg-[#121212] relative">
      <LinearGradient
        colors={['#121212', '#080808', '#000000']}
        start={{ x: 0, y: 0 }}
        end={{ x: 0, y: 1 }}
        style={{ flex: 1 }}
      >
        {/* Marca de Agua Semitransparente con Logo 7 Detrás de la Info de Usuario con desvanecimiento dinámico */}
        <Animated.View
          pointerEvents="none"
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            alignItems: 'center',
            justifyContent: 'flex-start',
            overflow: 'hidden',
            zIndex: 0,
            opacity: logoOpacity,
          }}
        >
          <Image
            source={require('../../assets/logo7.png')}
            style={{ width: 620, height: 400, marginTop: -28 }}
            resizeMode="contain"
          />
        </Animated.View>

        {/* Header Superior con Botón Catálogo Bajado un Poco (pt-10) y Sin Logo Derecho */}
        <View className="pt-10 pb-2 px-5 flex-row items-center justify-between z-10">
          {onBackToTelemetry ? (
            <TouchableOpacity accessibilityRole="button"
              onPress={onBackToTelemetry}
              className="bg-[#1A1A1A] border border-[#2B2B2B] px-4 py-2 rounded-2xl flex-row items-center active:bg-[#252525] shadow-md"
            >
              <Ionicons name="chevron-back" size={16} color="#FFFFFF" style={{ marginRight: 6 }} />
              <Text className="text-white font-sans font-extrabold text-xs tracking-wider">CATÁLOGO</Text>
            </TouchableOpacity>
          ) : (
            <View />
          )}
        </View>

        <Animated.ScrollView
          className="flex-1 px-5 pt-2 z-10"
          contentContainerStyle={{ paddingBottom: 110 }}
          showsVerticalScrollIndicator={false}
          onScroll={Animated.event(
            [{ nativeEvent: { contentOffset: { y: scrollY } } }],
            { useNativeDriver: true }
          )}
          scrollEventThrottle={16}
        >
          {/* Header de Usuario Centrado */}
          <View className="items-center mb-7">
            {/* Avatar Círculo Grande Centrado (w-28 h-28) con Borde Rojo Prominente */}
            <TouchableOpacity accessibilityRole="button"
              onPress={() => setShowAvatarPickerModal(true)}
              activeOpacity={0.8}
              disabled={uploadingAvatar}
              className="relative mb-3.5"
            >
              <View className="w-28 h-28 rounded-full bg-[#1A1A1A] border-3 border-[#E6192E] items-center justify-center shadow-2xl shadow-[#E6192E]/30 overflow-hidden relative">
                {profile?.avatar_url ? (
                  <Image
                    source={{ uri: profile.avatar_url }}
                    style={{ width: '100%', height: '100%' }}
                    resizeMode="cover"
                  />
                ) : (
                  <Text className="text-5xl font-extrabold font-sans text-[#F9F9F9]">
                    {initialLetter}
                  </Text>
                )}

                {/* Overlay de carga con spinner en color de acento (#E6192E) */}
                {uploadingAvatar && (
                  <View className="absolute inset-0 bg-black/75 items-center justify-center z-20">
                    <ActivityIndicator size="large" color="#E6192E" />
                  </View>
                )}
              </View>

              {/* Botón Flotante de Cámara */}
              <View className="absolute bottom-0 right-0 w-8 h-8 rounded-full bg-[#E6192E] items-center justify-center border-2 border-[#121212] shadow-lg">
                <Ionicons name="camera" size={14} color="#FFFFFF" />
              </View>
            </TouchableOpacity>

            {/* Info Principal Centrada del Conductor */}
            <TouchableOpacity accessibilityRole="button"
              onPress={() => {
                setNewDisplayName(profile?.display_name || '');
                setIsEditing(true);
              }}
              activeOpacity={0.7}
              className="flex-row items-center justify-center"
            >
              <Text className="text-3xl font-extrabold font-sans text-[#F9F9F9] tracking-tight text-center">
                {profile?.display_name || 'Conductor OpiCar'}
              </Text>
              <Ionicons name="pencil-sharp" size={16} color="#E6192E" style={{ marginLeft: 6 }} />
            </TouchableOpacity>

            <Text className="text-sm font-sans text-[#A7A7A7] mt-1 text-center font-mono">
              {user?.email}
            </Text>

            {/* Badge Conductor Verificado Centrado */}
            <View className="flex-row items-center justify-center bg-[#38B000]/15 border border-[#38B000]/40 px-4 py-1.5 rounded-full mt-3.5 shadow-sm">
              <Ionicons name="shield-checkmark" size={15} color="#38B000" style={{ marginRight: 6 }} />
              <Text className="text-xs font-sans text-[#38B000] font-extrabold tracking-wide uppercase">
                Conductor Verificado
              </Text>
            </View>
          </View>

          {/* Grilla de Métricas Tríptica (Reseñas, Favoritos, Paquetes) con Separación Amplia (mr-3) */}
          <View className="flex-row items-center justify-between mb-7">
            <TouchableOpacity accessibilityRole="button"
              onPress={() => setShowAllReviewsModal(true)}
              className="flex-1 bg-[#141414] border border-[#2B2B2B] active:border-[#E6192E] py-4 px-3 rounded-3xl items-center mr-3 shadow-xl"
            >
              <Ionicons name="chatbubbles" size={20} color="#E6192E" style={{ marginBottom: 6 }} />
              <Text className="text-2xl font-sans font-extrabold text-[#F9F9F9]">
                {reviewCount}
              </Text>
              <Text className="text-xs font-sans text-[#A7A7A7] font-semibold mt-0.5">Reseñas</Text>
            </TouchableOpacity>

            <TouchableOpacity accessibilityRole="button"
              onPress={() => setShowFavoritesModal(true)}
              className="flex-1 bg-[#141414] border border-[#2B2B2B] active:border-[#E6192E] py-4 px-3 rounded-3xl items-center mr-3 shadow-xl"
            >
              <Ionicons name="heart" size={20} color="#E6192E" style={{ marginBottom: 6 }} />
              <Text className="text-2xl font-sans font-extrabold text-[#F9F9F9]">
                {favoriteCount}
              </Text>
              <Text className="text-xs font-sans text-[#A7A7A7] font-semibold mt-0.5">Favoritos</Text>
            </TouchableOpacity>

            <TouchableOpacity accessibilityRole="button"
              onPress={() => {
                if (onOpenPackagesTab) {
                  onOpenPackagesTab('mine');
                } else {
                  setShowPackagesModal(true);
                }
              }}
              className="flex-1 bg-[#141414] border border-[#2B2B2B] active:border-[#E6192E] py-4 px-3 rounded-3xl items-center shadow-xl"
            >
              <Ionicons name="cube" size={20} color="#E6192E" style={{ marginBottom: 6 }} />
              <Text className="text-2xl font-sans font-extrabold text-[#F9F9F9]">
                {userPackagesCount}
              </Text>
              <Text className="text-xs font-sans text-[#A7A7A7] font-semibold mt-0.5">Paquetes</Text>
            </TouchableOpacity>
          </View>

          {/* Sección Especial para Administradores */}
          {profile?.is_admin ? (
            <View className="mb-7 bg-[#E6192E]/15 border border-[#E6192E]/40 p-4.5 rounded-3xl shadow-xl">
              <View className="flex-row items-center justify-between">
                <View className="flex-row items-center space-x-2 flex-1 mr-2">
                  <Ionicons name="shield-checkmark" size={22} color="#E6192E" />
                  <View>
                    <Text className="text-sm font-extrabold font-sans text-[#F9F9F9]">
                      MODERACIÓN Y CONTROL
                    </Text>
                    <Text className="text-xs font-mono text-[#A7A7A7]">
                      Acceso como Administrador
                    </Text>
                  </View>
                </View>
                <TouchableOpacity accessibilityRole="button"
                  onPress={() => setShowAdminModal(true)}
                  className="bg-[#E6192E] active:bg-[#B80F1E] px-4 py-2.5 rounded-2xl flex-row items-center space-x-1.5 shadow-lg"
                >
                  <Ionicons name="shield-outline" size={14} color="#FFFFFF" />
                  <Text className="text-xs font-sans font-extrabold text-white uppercase">PANEL ADMIN</Text>
                </TouchableOpacity>
              </View>
            </View>
          ) : null}

          {/* Lista de Reseñas Publicadas ("Mis reseñas") Grandes y Elegantes */}
          <View className="flex-row justify-between items-center mb-3">
            <Text className="text-xs font-sans text-[#E6192E] font-extrabold uppercase tracking-wider">
              Mis reseñas ({reviewCount})
            </Text>
          </View>

          {loadingReviews ? (
            <ActivityIndicator size="small" color="#E6192E" className="py-4 mb-4" />
          ) : userReviews.length === 0 ? (
            <View className="bg-[#141414] border border-[#2B2B2B] p-5 rounded-3xl mb-6 items-center">
              <Ionicons name="chatbubble-outline" size={32} color="#555555" style={{ marginBottom: 8 }} />
              <Text className="text-xs font-sans text-[#A7A7A7] text-center">
                Aún no has publicado reseñas sobre vehículos.
              </Text>
            </View>
          ) : (
            <View className="mb-6">
              {userReviews.slice(0, 2).map((rev) => {
                const isGeneral = Boolean(rev.body && rev.body.startsWith('[GENERAL]'));
                const cleanBody = (rev.body || '').replace(/^\[GENERAL\]\s*/i, '');
                const veh = Array.isArray(rev.vehicles) ? rev.vehicles[0] : rev.vehicles;
                const modelTitle = veh ? formatModelName(veh.brand, veh.model, veh.version) : 'Vehículo';
                const displayYear = isGeneral ? 'General' : (veh?.year ? `${veh.year}` : null);

                return (
                  <View
                    key={rev.id}


                    className="bg-[#121212] border border-[#2B2B2B] active:border-[#E6192E] rounded-3xl mb-3.5 shadow-2xl relative overflow-hidden flex-row min-h-[145px] p-0"
                  >
                    {/* LADO IZQUIERDO (48% de ancho): Foto al Ras o Silueta con Sombras Uniformes */}
                    <TouchableOpacity accessibilityRole="button" accessibilityLabel="Ver vehículo de esta reseña" onPress={() => handleReviewPress(veh)} className="w-[48%] bg-[#0D0D0D] p-3 justify-between relative overflow-hidden shrink-0">
                      {veh?.image_url ? (
                        <Image
                          source={{ uri: veh.image_url.split('?')[0] }}
                          style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, opacity: 0.85 }}
                          resizeMode="cover"
                        />
                      ) : (
                        <View className="absolute inset-0 bg-[#181818] items-center justify-center">
                          <Ionicons name="car-sport" size={55} color="#E6192E" style={{ opacity: 0.22 }} />
                        </View>
                      )}

                      {/* Sombra Inferior Suave para legibilidad */}
                      <LinearGradient
                        colors={['transparent', 'rgba(0,0,0,0.75)', '#050505']}
                        style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: 90, zIndex: 5 }}
                      />
                      {/* Sombra Lateral Derecha para eliminar linea de corte */}
                      <LinearGradient
                        colors={['transparent', 'rgba(18,18,18,0.6)', '#121212']}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 0 }}
                        style={{ position: 'absolute', top: 0, right: 0, bottom: 0, width: 32, zIndex: 6 }}
                      />

                      {/* Fila Superior: Marca + Badge de Año */}
                      <View className="flex-row items-center justify-between z-10">
                        <Text className="text-xs font-sans font-extrabold text-[#FFFFFF] tracking-wide flex-1 pr-1 drop-shadow-md" numberOfLines={1}>
                          {veh?.brand ? toTitleCase(veh.brand) : 'Auto'}
                        </Text>

                        {displayYear ? (
                          <View className="bg-black/60 border border-white/20 px-2 py-0.5 rounded-md shrink-0 backdrop-blur-md">
                            <Text className="text-[10px] font-sans font-bold text-[#E0E0E0]">
                              {displayYear}
                            </Text>
                          </View>
                        ) : null}
                      </View>

                      {/* Fila Inferior: Nombre del Modelo + Badge Rojo de Estrellas */}
                      <View className="z-10 pt-2 pb-0">
                        <Text className="text-sm font-extrabold font-sans text-[#FFFFFF] tracking-tight drop-shadow-lg" numberOfLines={1}>
                          {modelTitle}
                        </Text>

                        {/* Pill de Calificación de Estrellas (Estilo Paquetes) */}
                        <View className="flex-row items-center space-x-1 bg-[#E6192E] px-2.5 py-0.5 rounded-full mt-1.5 self-start shadow-md">
                          <Ionicons name="star" size={10} color="#FFFFFF" />
                          <Text className="text-[10px] font-sans font-extrabold text-white">
                            {rev.rating}.0
                          </Text>
                        </View>
                      </View>
                    </TouchableOpacity>

                    {/* LADO DERECHO (Flex-1): Exclusivamente el Texto de la Reseña, Fecha y Borrar */}
                    <View className="flex-1 p-3.5 justify-between bg-[#121212] z-10">
                      <ScrollView showsVerticalScrollIndicator={false} className="flex-1 max-h-[85px] mb-2">
                        <Text className="text-xs font-sans text-[#E0E0E0] leading-relaxed">
                          {cleanBody}
                        </Text>
                      </ScrollView>

                      {/* Pie Derecho: Fecha + Botón Borrar */}
                      <View className="flex-row justify-between items-center pt-2 border-t border-[#222222]">
                        <Text className="text-[10px] font-sans text-[#888888] font-medium">
                          {new Date(rev.created_at).toLocaleDateString('es-ES', {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric',
                          })}
                        </Text>

                        <TouchableOpacity accessibilityRole="button"
                          onPress={() => handleDeleteReview(rev.id)}
                          className="flex-row items-center space-x-1 bg-[#1F1F1F] border border-[#333333] px-2.5 py-1 rounded-xl active:bg-[#C1121F]/30"
                        >
                          <Ionicons name="trash-outline" size={11} color="#E6192E" />
                          <Text className="text-[10px] font-sans text-[#E6192E] font-bold">Borrar</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  </View>
                );
              })}

              {reviewCount > 2 ? (
                <TouchableOpacity accessibilityRole="button"
                  onPress={() => setShowAllReviewsModal(true)}
                  className="w-full bg-[#141414] border border-[#2B2B2B] active:bg-[#262626] py-3 rounded-2xl items-center flex-row justify-center mt-1 shadow-md"
                >
                  <Text className="text-xs font-sans text-[#E6192E] font-extrabold uppercase tracking-wider mr-1.5">
                    Ver más ({reviewCount - 2} {reviewCount - 2 === 1 ? 'reseña más' : 'reseñas más'})
                  </Text>
                  <Ionicons name="chevron-forward" size={14} color="#E6192E" />
                </TouchableOpacity>
              ) : null}
            </View>
          )}

          {/* Menú de Opciones de la Cuenta */}
          <View className="bg-[#141414] border border-[#262626] rounded-2xl overflow-hidden mb-8">
            {/* Opción 0: Cambiar foto de perfil */}
            <TouchableOpacity accessibilityRole="button"
              onPress={() => setShowAvatarPickerModal(true)}
              className="p-4 flex-row items-center space-x-3 border-b border-[#262626] active:bg-[#1F1F1F]"
            >
              <Ionicons name="camera-outline" size={18} color="#E6192E" style={{ marginRight: 10 }} />
              <Text className="text-sm font-sans font-medium text-[#F9F9F9] flex-1">
                Cambiar foto de perfil
              </Text>
            </TouchableOpacity>

            {/* Opción 1: Editar nombre */}
            <TouchableOpacity accessibilityRole="button"
              onPress={() => {
                setNewDisplayName(profile?.display_name || '');
                setIsEditing(true);
              }}
              className="p-4 flex-row items-center space-x-3 border-b border-[#262626] active:bg-[#1F1F1F]"
            >
              <Ionicons name="create-outline" size={18} color="#FFFFFF" style={{ marginRight: 10 }} />
              <Text className="text-sm font-sans font-medium text-[#F9F9F9] flex-1">
                Editar nombre
              </Text>
            </TouchableOpacity>

            {/* Opción 2: Paquetes de autos */}
            <TouchableOpacity accessibilityRole="button"
              onPress={() => {
                if (onOpenPackagesTab) {
                  onOpenPackagesTab();
                } else {
                  setShowPackagesModal(true);
                }
              }}
              className="p-4 flex-row items-center space-x-3 border-b border-[#262626] active:bg-[#1F1F1F]"
            >
              <Ionicons name="cube-outline" size={18} color="#C1121F" style={{ marginRight: 10 }} />
              <Text className="text-sm font-sans font-medium text-[#F9F9F9] flex-1">
                Paquetes de autos
              </Text>
            </TouchableOpacity>

            {/* Opción 3: Explorar catálogo */}
            {onBackToTelemetry && (
              <TouchableOpacity accessibilityRole="button"
                onPress={onBackToTelemetry}
                className="p-4 flex-row items-center space-x-3 border-b border-[#262626] active:bg-[#1F1F1F]"
              >
                <Ionicons name="car-sport-outline" size={18} color="#FFFFFF" style={{ marginRight: 10 }} />
                <Text className="text-sm font-sans font-medium text-[#F9F9F9] flex-1">
                  Explorar catálogo
                </Text>
              </TouchableOpacity>
            )}

            {/* Opción 4: Créditos y licencias de fotos */}
            <TouchableOpacity accessibilityRole="button"
              onPress={() => setShowCreditsModal(true)}
              className="p-4 flex-row items-center space-x-3 border-b border-[#262626] active:bg-[#1F1F1F]"
            >
              <Ionicons name="camera-outline" size={18} color="#E6192E" style={{ marginRight: 10 }} />
              <Text className="text-sm font-sans font-medium text-[#F9F9F9] flex-1">
                Créditos y licencias de fotos
              </Text>
            </TouchableOpacity>

            {/* Opción 4: Cerrar sesión */}
            <TouchableOpacity accessibilityRole="button"
              onPress={handleSignOut}
              disabled={loggingOut}
              className="p-4 flex-row items-center space-x-3 active:bg-[#1F1F1F]"
            >
              <Ionicons name="log-out-outline" size={18} color="#C1121F" style={{ marginRight: 10 }} />
              <Text className="text-sm font-sans font-medium text-[#C1121F] flex-1">
                Cerrar sesión
              </Text>
            </TouchableOpacity>
          </View>
        </Animated.ScrollView>

        {/* Modal 1: Editar Nombre de Perfil */}
        <Modal visible={isEditing} transparent animationType="slide">
          <View className="flex-1 bg-black/80 justify-end">
            <View className="bg-[#141414] border-t border-[#262626] p-6 rounded-t-3xl shadow-2xl">
              <View className="flex-row justify-between items-center mb-4">
                <View className="flex-row items-center">
                  <Ionicons name="pencil-outline" size={16} color="#C1121F" style={{ marginRight: 6 }} />
                  <Text className="text-base font-bold font-sans text-[#F9F9F9]">
                    Editar nombre de conductor
                  </Text>
                </View>
                <TouchableOpacity accessibilityLabel="Cancelar edición del perfil" accessibilityRole="button"
                  onPress={() => setIsEditing(false)}
                  className="w-8 h-8 rounded-full bg-[#262626] items-center justify-center"
                >
                  <Ionicons name="close" size={16} color="#A7A7A7" />
                </TouchableOpacity>
              </View>

              <Text className="text-xs font-sans text-[#A7A7A7] mb-2 font-medium">
                Nombre de pantalla:
              </Text>
              <TextInput
                value={newDisplayName}
                onChangeText={setNewDisplayName}
                placeholder="Ingresa tu nuevo nombre"
                placeholderTextColor="#646464"
                className="bg-[#0A0A0A] text-[#F9F9F9] font-sans text-sm px-4 py-3 rounded-xl border border-[#262626] focus:border-[#C1121F] mb-6"
              />

              <View className="flex-row space-x-3">
                <TouchableOpacity accessibilityRole="button"
                  onPress={() => setIsEditing(false)}
                  className="flex-1 bg-[#262626] py-3 rounded-xl items-center mr-2"
                >
                  <Text className="text-[#A7A7A7] font-sans text-xs font-bold uppercase">
                    Cancelar
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity accessibilityRole="button"
                  onPress={handleSaveProfile}
                  disabled={saving}
                  className="flex-1 bg-[#C1121F] active:bg-[#9E0D1B] py-3 rounded-xl items-center flex-row justify-center"
                >
                  {saving ? (
                    <ActivityIndicator color="#FFFFFF" />
                  ) : (
                    <Text className="text-white font-sans text-xs font-bold uppercase">
                      Guardar cambios
                    </Text>
                  )}
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>

        {/* Modal 2: Pantalla Completa "Ver Todas las Reseñas del Usuario" */}
        <Modal
          visible={showAllReviewsModal}
          animationType="slide"
          transparent={false}
          statusBarTranslucent={true}
          presentationStyle="fullScreen"
          onRequestClose={() => setShowAllReviewsModal(false)}
        >
          <View style={{ flex: 1, backgroundColor: '#000000' }}>
            <LinearGradient
              colors={['#121212', '#080808', '#000000']}
              start={{ x: 0, y: 0 }}
              end={{ x: 0, y: 1 }}
              style={{ flex: 1, width: '100%', height: '100%' }}
            >
              <View className="flex-1 pt-14 px-5 pb-4">
                <View className="flex-row items-center justify-between pb-4 border-b border-[#262626] mb-4">
                  <View className="flex-row items-center">
                    <Ionicons name="chatbubbles-outline" size={24} color="#E6192E" style={{ marginRight: 10 }} />
                    <Text className="text-lg font-extrabold font-sans text-[#F9F9F9] tracking-tight">
                      Historial de reseñas ({reviewCount})
                    </Text>
                  </View>

                  <TouchableOpacity accessibilityRole="button"
                    onPress={() => setShowAllReviewsModal(false)}
                    className="bg-[#141414] border border-[#262626] px-4 py-2 rounded-full flex-row items-center active:bg-[#E6192E] shadow-md"
                  >
                    <Ionicons name="chevron-back" size={18} color="#FFFFFF" style={{ marginRight: 4 }} />
                    <Text className="text-sm font-sans font-extrabold text-white uppercase">Volver</Text>
                  </TouchableOpacity>
                </View>

                <ScrollView showsVerticalScrollIndicator={false} className="flex-1 pb-6">
                  {userReviews.map((rev) => {
                    const isGeneral = Boolean(rev.body && rev.body.startsWith('[GENERAL]'));
                    const cleanBody = (rev.body || '').replace(/^\[GENERAL\]\s*/i, '');
                    const veh = Array.isArray(rev.vehicles) ? rev.vehicles[0] : rev.vehicles;
                    const displayYear = isGeneral ? 'General' : (veh?.year ? `${veh.year}` : null);

                    return (
                      <View
                        key={rev.id}


                        className="bg-[#121212] border border-[#2B2B2B] active:border-[#E6192E] rounded-3xl mb-3 shadow-2xl relative overflow-hidden flex-row min-h-[145px] p-0"
                      >
                        {/* LADO IZQUIERDO (48% de ancho): Foto al Ras o Silueta con Sombras Uniformes */}
                        <TouchableOpacity accessibilityRole="button" accessibilityLabel="Ver vehículo de esta reseña" onPress={() => handleReviewPress(veh)} className="w-[48%] bg-[#0D0D0D] p-3 justify-between relative overflow-hidden shrink-0">
                          {veh?.image_url ? (
                            <Image
                              source={{ uri: veh.image_url.split('?')[0] }}
                              style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, opacity: 0.85 }}
                              resizeMode="cover"
                            />
                          ) : (
                            <View className="absolute inset-0 bg-[#181818] items-center justify-center">
                              <Ionicons name="car-sport" size={55} color="#E6192E" style={{ opacity: 0.22 }} />
                            </View>
                          )}

                          {/* Sombra Inferior Suave para legibilidad */}
                          <LinearGradient
                            colors={['transparent', 'rgba(0,0,0,0.75)', '#050505']}
                            style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: 90, zIndex: 5 }}
                          />
                          {/* Sombra Lateral Derecha para eliminar linea de corte */}
                          <LinearGradient
                            colors={['transparent', 'rgba(18,18,18,0.6)', '#121212']}
                            start={{ x: 0, y: 0 }}
                            end={{ x: 1, y: 0 }}
                            style={{ position: 'absolute', top: 0, right: 0, bottom: 0, width: 32, zIndex: 6 }}
                          />

                          {/* Fila Superior: Marca + Badge de Año */}
                          <View className="flex-row items-center justify-between z-10">
                            <Text className="text-xs font-sans font-extrabold text-[#FFFFFF] tracking-wide flex-1 pr-1 drop-shadow-md" numberOfLines={1}>
                              {veh ? toTitleCase(veh.brand) : 'Auto'}
                            </Text>

                            {displayYear ? (
                              <View className="bg-black/60 border border-white/20 px-2 py-0.5 rounded-md shrink-0 backdrop-blur-md">
                                <Text className="text-[10px] font-sans font-bold text-[#E0E0E0]">
                                  {displayYear}
                                </Text>
                              </View>
                            ) : null}
                          </View>

                          {/* Fila Inferior: Nombre del Modelo + Badge Rojo de Estrellas */}
                          <View className="z-10 pt-2 pb-0">
                            <Text className="text-sm font-extrabold font-sans text-[#FFFFFF] tracking-tight drop-shadow-lg" numberOfLines={1}>
                              {veh ? formatModelName(veh.brand, veh.model, veh.version) : 'Vehículo'}
                            </Text>

                            {/* Pill de Calificación de Estrellas (Estilo Paquetes) */}
                            <View className="flex-row items-center space-x-1 bg-[#E6192E] px-2.5 py-0.5 rounded-full mt-1.5 self-start shadow-md">
                              <Ionicons name="star" size={10} color="#FFFFFF" />
                              <Text className="text-[10px] font-sans font-extrabold text-white">
                                {rev.rating}.0
                              </Text>
                            </View>
                          </View>
                        </TouchableOpacity>

                        {/* LADO DERECHO (Flex-1): Exclusivamente el Texto de la Reseña, Fecha y Borrar */}
                        <View className="flex-1 p-3.5 justify-between bg-[#121212] z-10">
                          <ScrollView showsVerticalScrollIndicator={false} className="flex-1 max-h-[85px] mb-2">
                            <Text className="text-xs font-sans text-[#E0E0E0] leading-relaxed">
                              {cleanBody}
                            </Text>
                          </ScrollView>

                          {/* Pie Derecho: Fecha + Botón Borrar */}
                          <View className="flex-row justify-between items-center pt-2 border-t border-[#222222]">
                            <Text className="text-[10px] font-sans text-[#888888] font-medium">
                              {new Date(rev.created_at).toLocaleDateString('es-ES', {
                                day: 'numeric',
                                month: 'short',
                                year: 'numeric',
                              })}
                            </Text>

                            <TouchableOpacity accessibilityRole="button"
                              onPress={() => handleDeleteReview(rev.id)}
                              className="flex-row items-center space-x-1 bg-[#1F1F1F] border border-[#333333] px-2.5 py-1 rounded-xl active:bg-[#C1121F]/30"
                            >
                              <Ionicons name="trash-outline" size={11} color="#E6192E" />
                              <Text className="text-[10px] font-sans text-[#E6192E] font-bold">Borrar</Text>
                            </TouchableOpacity>
                          </View>
                        </View>
                      </View>
                    );
                  })}
                </ScrollView>
              </View>
            </LinearGradient>
          </View>
        </Modal>

        {/* Modal del Panel de Administración para Moderación de Reseñas */}
        <AdminReportsModal
          visible={showAdminModal}
          onClose={() => setShowAdminModal(false)}
        />

        {/* Modal 3: Vehículos Favoritos */}
        <FavoriteVehiclesModal
          visible={showFavoritesModal}
          userId={user?.id}
          onClose={() => {
            setShowFavoritesModal(false);
            fetchFavoritesCount();
          }}
          onSelectModel={(gm) => {
            setShowFavoritesModal(false);
            if (onSelectModel) onSelectModel(gm);
          }}
        />

        {/* Modal 4: Explorador de Paquetes de Autos */}
        <PackagesExplorerModal
          visible={showPackagesModal}
          userId={user?.id}
          authorName={profile?.display_name || user?.email?.split('@')[0]}
          onClose={() => setShowPackagesModal(false)}
          onSelectModel={(gm) => {
            setShowPackagesModal(false);
            if (onSelectModel) onSelectModel(gm);
          }}
          onRequestLogin={onRequestLogin}
        />

        {/* Modal Emergente de Selección de Origen de Foto de Perfil */}
        <Modal
          visible={showAvatarPickerModal}
          transparent
          animationType="fade"
          onRequestClose={() => setShowAvatarPickerModal(false)}
        >
          <View className="flex-1 bg-black/80 justify-end sm:justify-center items-center p-4">
            <View className="bg-[#141414] border border-[#262626] rounded-3xl p-5 w-full max-w-sm">
              <Text className="text-base font-extrabold font-sans text-[#F9F9F9] mb-1 text-center uppercase tracking-wide">
                Foto de Perfil
              </Text>
              <Text className="text-xs font-sans text-[#A7A7A7] mb-5 text-center">
                Selecciona una opción para actualizar tu avatar
              </Text>

              <TouchableOpacity accessibilityRole="button"
                onPress={() => {
                  setShowAvatarPickerModal(false);
                  handlePickImage('camera');
                }}
                className="bg-[#1A1A1A] border border-[#262626] active:border-[#E6192E] p-4 rounded-2xl flex-row items-center mb-3"
              >
                <View className="w-10 h-10 rounded-xl bg-[#E6192E]/15 border border-[#E6192E]/40 items-center justify-center mr-3">
                  <Ionicons name="camera" size={20} color="#E6192E" />
                </View>
                <View className="flex-1">
                  <Text className="text-sm font-bold font-sans text-[#F9F9F9]">Tomar foto</Text>
                  <Text className="text-[10px] font-sans text-[#A7A7A7]">Usa tu cámara en tiempo real</Text>
                </View>
                <Ionicons name="chevron-forward" size={16} color="#646464" />
              </TouchableOpacity>

              <TouchableOpacity accessibilityRole="button"
                onPress={() => {
                  setShowAvatarPickerModal(false);
                  handlePickImage('gallery');
                }}
                className="bg-[#1A1A1A] border border-[#262626] active:border-[#E6192E] p-4 rounded-2xl flex-row items-center mb-4"
              >
                <View className="w-10 h-10 rounded-xl bg-[#E6192E]/15 border border-[#E6192E]/40 items-center justify-center mr-3">
                  <Ionicons name="images" size={20} color="#E6192E" />
                </View>
                <View className="flex-1">
                  <Text className="text-sm font-bold font-sans text-[#F9F9F9]">Elegir de galería</Text>
                  <Text className="text-[10px] font-sans text-[#A7A7A7]">Selecciona desde tu dispositivo</Text>
                </View>
                <Ionicons name="chevron-forward" size={16} color="#646464" />
              </TouchableOpacity>

              <TouchableOpacity accessibilityRole="button"
                onPress={() => setShowAvatarPickerModal(false)}
                className="bg-[#141414] border border-[#262626] py-3 rounded-xl items-center"
              >
                <Text className="text-xs font-bold font-sans text-[#A7A7A7] uppercase tracking-wider">
                  CANCELAR
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>

        {/* Modal 5: Créditos y Licencias de Fotos */}
        <PhotoCreditsModal
          visible={showCreditsModal}
          onClose={() => setShowCreditsModal(false)}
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
