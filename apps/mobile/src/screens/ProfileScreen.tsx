import React, { useState, useEffect, useCallback } from 'react';
import {
  Text,
  View,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  Modal,
  Alert,
  ScrollView,
  Image,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useAuth } from '../contexts/AuthContext';
import { supabase } from '../lib/supabase';
import { reviewService } from '../services/reviewService';
import { favoriteService } from '../services/favoriteService';
import { vehicleService } from '../services/vehicleService';
import { GroupedVehicleModel } from '../types/vehicle';
import { toTitleCase, formatModelName } from '../utils/formatters';
import { AdminReportsModal } from '../components/AdminReportsModal';
import { FavoriteVehiclesModal } from '../components/FavoriteVehiclesModal';
import { PackagesExplorerModal } from '../components/PackagesExplorerModal';

interface ProfileScreenProps {
  onBackToTelemetry?: () => void;
  onSelectModel?: (groupedModel: GroupedVehicleModel) => void;
  onRequestLogin?: () => void;
}

export const ProfileScreen: React.FC<ProfileScreenProps> = ({
  onBackToTelemetry,
  onSelectModel,
  onRequestLogin,
}) => {
  const { user, profile, signOut, updateProfile } = useAuth();
  const [isEditing, setIsEditing] = useState<boolean>(false);
  const [showAllReviewsModal, setShowAllReviewsModal] = useState<boolean>(false);
  const [showAdminModal, setShowAdminModal] = useState<boolean>(false);
  const [showFavoritesModal, setShowFavoritesModal] = useState<boolean>(false);
  const [showPackagesModal, setShowPackagesModal] = useState<boolean>(false);
  const [favoriteCount, setFavoriteCount] = useState<number>(0);
  const [newDisplayName, setNewDisplayName] = useState<string>(profile?.display_name || '');
  const [saving, setSaving] = useState<boolean>(false);
  const [loggingOut, setLoggingOut] = useState<boolean>(false);
  const [userReviews, setUserReviews] = useState<any[]>([]);
  const [loadingReviews, setLoadingReviews] = useState<boolean>(true);

  const fetchFavoritesCount = useCallback(async () => {
    if (!user) return;
    const keys = await favoriteService.getFavoriteKeys(user.id);
    setFavoriteCount(keys.size);
  }, [user]);

  useEffect(() => {
    fetchFavoritesCount();
  }, [fetchFavoritesCount]);

  const fetchUserReviews = useCallback(async () => {
    if (!user) return;
    setLoadingReviews(true);
    try {
      const { data } = await supabase
        .from('reviews')
        .select(`
          id,
          rating,
          body,
          created_at,
          vehicles (
            id,
            brand,
            model,
            year,
            version
          )
        `)
        .eq('user_id', user.id)
        .order('created_at', { ascending: false });

      setUserReviews(data || []);
    } catch (err) {
      console.warn('Error cargando reseñas del usuario:', err);
    } finally {
      setLoadingReviews(false);
    }
  }, [user]);

  useEffect(() => {
    fetchUserReviews();
  }, [fetchUserReviews]);

  const handleReviewPress = async (veh: any) => {
    if (!veh || !veh.brand || !veh.model || !onSelectModel) return;
    try {
      const res = await vehicleService.getGroupedVehicles({
        brand: veh.brand,
        search: veh.model,
        page: 1,
        limit: 5,
      });

      const matched = res.groupedModels.find(
        (gm) =>
          gm.brand.toUpperCase() === veh.brand.toUpperCase() &&
          gm.model.toUpperCase() === veh.model.toUpperCase()
      ) || res.groupedModels[0];

      if (matched) {
        if (showAllReviewsModal) setShowAllReviewsModal(false);
        onSelectModel(matched);
      }
    } catch (e) {
      console.error('Error opening vehicle from review:', e);
    }
  };

  const handleSaveProfile = async () => {
    if (!newDisplayName.trim()) return;
    setSaving(true);
    const { error } = await updateProfile(newDisplayName.trim());
    setSaving(false);
    if (error) {
      Alert.alert('Error', error);
    } else {
      setIsEditing(false);
    }
  };

  const handleSignOut = async () => {
    setLoggingOut(true);
    const { error } = await signOut();
    setLoggingOut(false);
    if (error) {
      Alert.alert('Error', error);
    }
  };

  const handleDeleteReview = async (reviewId: string) => {
    Alert.alert(
      'Eliminar Reseña',
      '¿Estás seguro de que deseas eliminar esta reseña?',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Eliminar',
          style: 'destructive',
          onPress: async () => {
            await reviewService.deleteReview(reviewId);
            await fetchUserReviews();
          },
        },
      ]
    );
  };

  const initialLetter = (profile?.display_name || user?.email || 'U')[0].toUpperCase();
  const reviewCount = userReviews.length;

  return (
    <View className="flex-1 bg-[#000000]">
      {/* Top Header Navigation Barra Negra Sólida */}
      <View className="bg-[#000000] pt-12 pb-4 px-5 border-b border-[#262626] flex-row items-center justify-between z-10">
        {onBackToTelemetry ? (
          <TouchableOpacity
            onPress={onBackToTelemetry}
            className="bg-[#141414] border border-[#262626] px-3.5 py-1.5 rounded-full flex-row items-center"
          >
            <Ionicons name="chevron-back" size={14} color="#FFFFFF" style={{ marginRight: 6 }} />
            <Text className="text-white font-sans font-bold text-xs">VOLVER AL CATÁLOGO</Text>
          </TouchableOpacity>
        ) : (
          <View />
        )}

        <TouchableOpacity
          onPress={onBackToTelemetry}
          className="flex-row items-center space-x-1.5 active:opacity-70"
        >
          <Image
            source={require('../../assets/logo1.png')}
            style={{ width: 18, height: 18 }}
            resizeMode="contain"
            className="mr-1"
          />
          <Text className="text-xs font-bold font-sans tracking-wider">
            <Text className="text-[#F9F9F9]">Opi</Text>
            <Text className="text-[#C1121F]">Car</Text>
          </Text>
        </TouchableOpacity>
      </View>

      <LinearGradient
        colors={['#2A2A2A', '#121212', '#050505']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{ flex: 1 }}
      >
        <ScrollView className="flex-1 px-5 pt-4" showsVerticalScrollIndicator={false}>
          {/* Header de Usuario */}
          <View className="flex-row items-center mb-6">
            {/* Avatar Cuadrado Rojo */}
            <View className="w-14 h-14 rounded-2xl bg-[#C1121F] items-center justify-center mr-4">
              <Text className="text-2xl font-bold font-sans text-white">
                {initialLetter}
              </Text>
            </View>

            {/* Info Principal del Conductor */}
            <View className="flex-1">
              <Text className="text-lg font-bold font-sans text-[#F9F9F9] tracking-tight">
                {profile?.display_name || 'test'}
              </Text>

              <Text className="text-xs font-sans text-[#A7A7A7] mt-0.5" numberOfLines={1}>
                {user?.email}
              </Text>

              {/* Badge Conductor Verificado */}
              <View className="flex-row items-center mt-1">
                <Ionicons name="shield-checkmark-outline" size={14} color="#38B000" style={{ marginRight: 4 }} />
                <Text className="text-xs font-sans text-[#38B000] font-medium">
                  Conductor verificado
                </Text>
              </View>
            </View>
          </View>

          {/* Grilla de Métricas (2 Tarjetas Side-by-Side: Reseñas y Favoritos) */}
          <View className="flex-row space-x-3 mb-6">
            <View className="flex-1 bg-[#141414] border border-[#262626] p-4 rounded-2xl mr-1.5">
              <Text className="text-xs font-sans text-[#A7A7A7] mb-1 font-medium">Reseñas</Text>
              <Text className="text-2xl font-sans font-bold text-[#F9F9F9]">
                {reviewCount}
              </Text>
            </View>

            {/* Tarjeta de Favoritos Reemplazando Nivel */}
            <TouchableOpacity
              onPress={() => setShowFavoritesModal(true)}
              className="flex-1 bg-[#141414] border border-[#262626] active:border-[#C1121F] p-4 rounded-2xl ml-1.5 justify-between"
            >
              <View className="flex-row justify-between items-center mb-1">
                <Text className="text-xs font-sans text-[#A7A7A7] font-medium">Favoritos</Text>
                <Ionicons name="heart" size={14} color="#C1121F" />
              </View>
              <Text className="text-2xl font-sans font-bold text-[#F9F9F9]">
                {favoriteCount}
              </Text>
            </TouchableOpacity>
          </View>

          {/* Sección Especial para Administradores */}
          {profile?.is_admin ? (
            <View className="mb-6 bg-[#C1121F]/15 border border-[#C1121F]/40 p-4 rounded-2xl">
              <View className="flex-row items-center justify-between">
                <View className="flex-row items-center space-x-2 flex-1 mr-2">
                  <Ionicons name="shield-checkmark" size={20} color="#C1121F" />
                  <View>
                    <Text className="text-sm font-bold font-sans text-[#F9F9F9]">
                      MODERACIÓN Y CONTROL
                    </Text>
                    <Text className="text-xs font-mono text-[#A7A7A7]">
                      Acceso como Administrador
                    </Text>
                  </View>
                </View>
                <TouchableOpacity
                  onPress={() => setShowAdminModal(true)}
                  className="bg-[#C1121F] active:bg-[#9E0D1B] px-3.5 py-2 rounded-xl flex-row items-center space-x-1.5"
                >
                  <Ionicons name="shield-outline" size={14} color="#FFFFFF" />
                  <Text className="text-xs font-mono font-bold text-white uppercase">PANEL ADMIN</Text>
                </TouchableOpacity>
              </View>
            </View>
          ) : null}

          {/* Lista de Reseñas Publicadas ("Mis reseñas") */}
          <Text className="text-xs font-sans text-[#A7A7A7] font-medium mb-2">
            Mis reseñas
          </Text>

          {loadingReviews ? (
            <ActivityIndicator size="small" color="#C1121F" className="py-4 mb-4" />
          ) : userReviews.length === 0 ? (
            <View className="bg-[#141414] border border-[#262626] p-4 rounded-2xl mb-6 items-center">
              <Text className="text-xs font-sans text-[#A7A7A7] text-center">
                Aún no has publicado reseñas sobre vehículos.
              </Text>
            </View>
          ) : (
            <View className="mb-6">
              {userReviews.slice(0, 2).map((rev) => {
                const cleanBody = (rev.body || '').replace(/^\[GENERAL\]\s*/i, '');
                const veh = rev.vehicles;
                const modelTitle = veh ? formatModelName(veh.brand, veh.model, veh.version) : 'Vehículo';

                return (
                  <TouchableOpacity
                    key={rev.id}
                    activeOpacity={0.8}
                    onPress={() => handleReviewPress(rev.vehicles)}
                    className="bg-[#141414] border border-[#262626] active:border-[#C1121F] p-4 rounded-2xl mb-3"
                  >
                    <View className="flex-row justify-between items-start mb-1">
                      <Text className="text-sm font-bold font-sans text-[#F9F9F9] flex-1 pr-2">
                        {veh?.brand ? `${toTitleCase(veh.brand)} ` : ''}{modelTitle}
                      </Text>

                      {/* Estrellas en Rojo Marca */}
                      <View className="flex-row space-x-0.5">
                        {[1, 2, 3, 4, 5].map((st) => (
                          <Ionicons
                            key={st}
                            name={st <= rev.rating ? 'star' : 'star-outline'}
                            size={13}
                            color="#C1121F"
                          />
                        ))}
                      </View>
                    </View>

                    <Text className="text-xs font-sans text-[#A7A7A7] leading-relaxed">
                      {cleanBody}
                    </Text>
                  </TouchableOpacity>
                );
              })}

              {reviewCount > 2 ? (
                <TouchableOpacity
                  onPress={() => setShowAllReviewsModal(true)}
                  className="w-full bg-[#141414] border border-[#262626] active:bg-[#262626] py-2.5 rounded-xl items-center flex-row justify-center mt-1"
                >
                  <Text className="text-xs font-sans text-[#C1121F] font-bold mr-1.5">
                    Ver todas mis reseñas ({reviewCount})
                  </Text>
                  <Ionicons name="chevron-forward" size={14} color="#C1121F" />
                </TouchableOpacity>
              ) : null}
            </View>
          )}

          {/* Menú de Opciones de la Cuenta */}
          <View className="bg-[#141414] border border-[#262626] rounded-2xl overflow-hidden mb-8">
            {/* Opción 1: Editar nombre */}
            <TouchableOpacity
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
            <TouchableOpacity
              onPress={() => setShowPackagesModal(true)}
              className="p-4 flex-row items-center space-x-3 border-b border-[#262626] active:bg-[#1F1F1F]"
            >
              <Ionicons name="cube-outline" size={18} color="#C1121F" style={{ marginRight: 10 }} />
              <Text className="text-sm font-sans font-medium text-[#F9F9F9] flex-1">
                Paquetes de autos
              </Text>
            </TouchableOpacity>

            {/* Opción 3: Explorar catálogo */}
            {onBackToTelemetry && (
              <TouchableOpacity
                onPress={onBackToTelemetry}
                className="p-4 flex-row items-center space-x-3 border-b border-[#262626] active:bg-[#1F1F1F]"
              >
                <Ionicons name="car-sport-outline" size={18} color="#FFFFFF" style={{ marginRight: 10 }} />
                <Text className="text-sm font-sans font-medium text-[#F9F9F9] flex-1">
                  Explorar catálogo
                </Text>
              </TouchableOpacity>
            )}

            {/* Opción 4: Cerrar sesión */}
            <TouchableOpacity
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
        </ScrollView>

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
                <TouchableOpacity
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
                <TouchableOpacity
                  onPress={() => setIsEditing(false)}
                  className="flex-1 bg-[#262626] py-3 rounded-xl items-center mr-2"
                >
                  <Text className="text-[#A7A7A7] font-sans text-xs font-bold uppercase">
                    Cancelar
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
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
        <Modal visible={showAllReviewsModal} animationType="slide" transparent={false}>
          <LinearGradient
            colors={['#2A2A2A', '#121212', '#050505']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={{ flex: 1 }}
          >
            <View className="flex-1 pt-12 px-5">
              <View className="flex-row items-center justify-between pb-4 border-b border-[#262626] mb-4">
                <View className="flex-row items-center">
                  <Ionicons name="chatbubbles-outline" size={18} color="#C1121F" style={{ marginRight: 8 }} />
                  <Text className="text-sm font-bold font-sans text-[#F9F9F9]">
                    Historial de reseñas ({reviewCount})
                  </Text>
                </View>

                <TouchableOpacity
                  onPress={() => setShowAllReviewsModal(false)}
                  className="bg-[#141414] border border-[#262626] px-3.5 py-1.5 rounded-full flex-row items-center active:bg-[#C1121F]"
                >
                  <Ionicons name="chevron-back" size={14} color="#FFFFFF" style={{ marginRight: 4 }} />
                  <Text className="text-xs font-sans font-bold text-white uppercase">Volver</Text>
                </TouchableOpacity>
              </View>

              <ScrollView showsVerticalScrollIndicator={false} className="flex-1 pb-6">
                {userReviews.map((rev) => {
                  const cleanBody = (rev.body || '').replace(/^\[GENERAL\]\s*/i, '');
                  const veh = rev.vehicles;

                  return (
                    <TouchableOpacity
                      key={rev.id}
                      activeOpacity={0.8}
                      onPress={() => handleReviewPress(veh)}
                      className="bg-[#141414] border border-[#262626] active:border-[#C1121F] p-4 rounded-2xl mb-3"
                    >
                      <View className="flex-row justify-between items-start mb-2">
                        <View className="flex-1 pr-2">
                          <Text className="text-xs font-sans text-[#C1121F] font-bold uppercase">
                            {veh ? toTitleCase(veh.brand) : 'OpiCar'}
                          </Text>
                          <Text className="text-sm font-bold font-sans text-[#F9F9F9]">
                            {veh ? formatModelName(veh.brand, veh.model, veh.version) : 'Vehículo'}
                          </Text>
                        </View>

                        <View className="flex-row space-x-0.5">
                          {[1, 2, 3, 4, 5].map((st) => (
                            <Ionicons
                              key={st}
                              name={st <= rev.rating ? 'star' : 'star-outline'}
                              size={12}
                              color="#C1121F"
                            />
                          ))}
                        </View>
                      </View>

                      <View className="flex-row justify-between items-center mb-2">
                        <TouchableOpacity
                          onPress={() => handleDeleteReview(rev.id)}
                          className="bg-[#C1121F]/20 px-2.5 py-1 rounded border border-[#C1121F]/40 flex-row items-center z-10"
                        >
                          <Ionicons name="trash-outline" size={10} color="#C1121F" style={{ marginRight: 4 }} />
                          <Text className="text-[10px] font-sans text-[#C1121F] font-bold">
                            ELIMINAR
                          </Text>
                        </TouchableOpacity>
                      </View>

                      <Text className="text-xs text-[#A7A7A7] leading-relaxed">
                        {cleanBody}
                      </Text>
                    </TouchableOpacity>
                  );
                })}

                <TouchableOpacity
                  onPress={() => setShowAllReviewsModal(false)}
                  className="bg-[#C1121F] active:bg-[#9E0D1B] py-3 rounded-xl items-center my-6"
                >
                  <Text className="text-xs font-sans text-white font-bold uppercase">
                    Volver al perfil de conductor
                  </Text>
                </TouchableOpacity>
              </ScrollView>
            </View>
          </LinearGradient>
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
      </LinearGradient>
    </View>
  );
};
