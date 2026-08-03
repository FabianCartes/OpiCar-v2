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
} from 'react-native';
import { useAuth } from '../contexts/AuthContext';
import { supabase } from '../lib/supabase';
import { reviewService } from '../services/reviewService';
import { toTitleCase, formatModelName } from '../utils/formatters';

export const ProfileScreen: React.FC<{ onBackToTelemetry?: () => void }> = ({ onBackToTelemetry }) => {
  const { user, profile, signOut, updateProfile } = useAuth();
  const [isEditing, setIsEditing] = useState<boolean>(false);
  const [newDisplayName, setNewDisplayName] = useState<string>(profile?.display_name || '');
  const [saving, setSaving] = useState<boolean>(false);
  const [loggingOut, setLoggingOut] = useState<boolean>(false);
  const [userReviews, setUserReviews] = useState<any[]>([]);
  const [loadingReviews, setLoadingReviews] = useState<boolean>(true);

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
    <View className="flex-1 bg-[#000000] pt-12">
      {/* Top Header Navigation */}
      <View className="flex-row items-center justify-between px-5 pb-4 border-b border-[#333333]">
        {onBackToTelemetry ? (
          <TouchableOpacity
            onPress={onBackToTelemetry}
            className="bg-[#333333] px-3.5 py-1.5 rounded-full flex-row items-center space-x-1"
          >
            <Text className="text-white font-mono font-bold text-xs">‹ VOLVER AL CATÁLOGO</Text>
          </TouchableOpacity>
        ) : (
          <View />
        )}

        <Text className="text-xs font-mono text-[#E85002] uppercase font-bold tracking-widest">
          OPICAR CREDENCIAL
        </Text>
      </View>

      <ScrollView className="flex-1 px-5 pt-4" showsVerticalScrollIndicator={false}>
        {/* Card Hero Credencial OpiCar VIP */}
        <View className="bg-gradient-to-b from-[#222222] to-[#111111] border border-[#E85002]/40 rounded-3xl p-6 mb-5 shadow-2xl relative overflow-hidden">
          {/* Subtle background glow accent */}
          <View className="absolute -top-10 -right-10 w-32 h-32 bg-[#E85002]/20 rounded-full blur-2xl" />

          <View className="flex-row items-center space-x-4 mb-4">
            {/* Avatar Badge */}
            <View className="w-20 h-20 rounded-2xl bg-[#E85002] items-center justify-center border-2 border-[#FFFFFF]/20 shadow-xl">
              <Text className="text-3xl font-black font-mono text-white">
                {initialLetter}
              </Text>
            </View>

            {/* Info Principal */}
            <View className="flex-1">
              <View className="bg-[#E85002]/20 border border-[#E85002]/50 px-2.5 py-0.5 rounded-md self-start mb-1">
                <Text className="text-[10px] font-mono text-[#E85002] font-bold uppercase">
                  🏎️ CONDUCTOR VERIFICADO
                </Text>
              </View>

              <Text className="text-xl font-black font-sans text-[#F9F9F9] tracking-tight">
                {profile?.display_name || 'Conductor OpiCar'}
              </Text>

              <Text className="text-xs font-mono text-[#A7A7A7] mt-0.5" numberOfLines={1}>
                {user?.email}
              </Text>
            </View>
          </View>

          {/* Sub-bar con ID único de miembro */}
          <View className="flex-row justify-between items-center pt-3 border-t border-[#333333] mt-1">
            <Text className="text-[10px] font-mono text-[#646464] uppercase">
              ID MIEMBRO: #{user?.id ? user.id.substring(0, 8).toUpperCase() : '00000000'}
            </Text>
            <View className="flex-row items-center space-x-1.5">
              <View className="w-2 h-2 rounded-full bg-emerald-400" />
              <Text className="text-[10px] font-mono text-emerald-400 font-bold">
                ACTIVO
              </Text>
            </View>
          </View>
        </View>

        {/* Grilla de Telemetría & Estadísticas del Conductor */}
        <Text className="text-xs font-mono text-[#E85002] font-bold uppercase tracking-wider mb-2.5">
          📊 TELEMETRÍA Y ACTIVIDAD EN OPICAR
        </Text>

        <View className="flex-row flex-wrap gap-2.5 mb-6">
          <View className="flex-1 min-w-[45%] bg-[#333333]/50 border border-[#333333] p-4 rounded-2xl">
            <Text className="text-[10px] font-mono text-[#A7A7A7] uppercase mb-1">
              💬 RESEÑAS PUBLICADAS
            </Text>
            <Text className="text-2xl font-black font-mono text-[#E85002]">
              {reviewCount}
            </Text>
            <Text className="text-[10px] font-mono text-[#646464] mt-0.5">
              {reviewCount === 1 ? 'opinión registrada' : 'opiniones registradas'}
            </Text>
          </View>

          <View className="flex-1 min-w-[45%] bg-[#333333]/50 border border-[#333333] p-4 rounded-2xl">
            <Text className="text-[10px] font-mono text-[#A7A7A7] uppercase mb-1">
              🏆 NIVEL DE CONDUCTOR
            </Text>
            <Text className="text-lg font-black font-sans text-[#F9F9F9]">
              {reviewCount >= 5 ? 'Experto' : reviewCount >= 1 ? 'Activo' : 'Explorador'}
            </Text>
            <Text className="text-[10px] font-mono text-[#646464] mt-0.5">
              Comunidad OpiCar
            </Text>
          </View>
        </View>

        {/* Lista de Reseñas Publicadas del Usuario */}
        <Text className="text-xs font-mono text-[#E85002] font-bold uppercase tracking-wider mb-2.5">
          💬 MIS RESEÑAS PUBLICADAS ({reviewCount})
        </Text>

        {loadingReviews ? (
          <ActivityIndicator size="small" color="#E85002" className="py-4 mb-4" />
        ) : userReviews.length === 0 ? (
          <View className="bg-[#333333]/30 border border-[#333333] p-4 rounded-2xl mb-6 items-center">
            <Text className="text-xs font-mono text-[#A7A7A7] text-center">
              Aún no has publicado reseñas sobre vehículos.
            </Text>
          </View>
        ) : (
          <View className="space-y-3 mb-6">
            {userReviews.map((rev) => {
              const isGeneral = rev.body?.startsWith('[GENERAL]');
              const cleanBody = (rev.body || '').replace(/^\[GENERAL\]\s*/i, '');
              const veh = rev.vehicles;

              return (
                <View
                  key={rev.id}
                  className="bg-[#333333]/60 border border-[#333333] p-4 rounded-2xl"
                >
                  <View className="flex-row justify-between items-start mb-2">
                    <View className="flex-1 pr-2">
                      <Text className="text-xs font-mono text-[#E85002] font-bold uppercase">
                        {veh ? toTitleCase(veh.brand) : 'OPICAR'}
                      </Text>
                      <Text className="text-sm font-bold font-sans text-[#F9F9F9]">
                        {veh ? formatModelName(veh.brand, veh.model, veh.version) : 'Vehículo'}
                      </Text>
                    </View>

                    <Text className="text-xs">
                      {'⭐'.repeat(rev.rating)}
                    </Text>
                  </View>

                  <View className="flex-row justify-between items-center mb-2">
                    {isGeneral ? (
                      <View className="bg-[#E85002]/15 px-2 py-0.5 rounded border border-[#E85002]/30 self-start">
                        <Text className="text-[10px] font-mono text-[#E85002] font-bold">
                          🌟 Opinión General del Modelo
                        </Text>
                      </View>
                    ) : (
                      <View className="bg-[#E85002]/15 px-2 py-0.5 rounded border border-[#E85002]/30 self-start">
                        <Text className="text-[10px] font-mono text-[#E85002] font-bold">
                          🚗 Dueño modelo {veh?.year || ''}
                        </Text>
                      </View>
                    )}

                    <TouchableOpacity
                      onPress={() => handleDeleteReview(rev.id)}
                      className="bg-[#C1121F]/20 px-2 py-1 rounded border border-[#C1121F]/40"
                    >
                      <Text className="text-[10px] font-mono text-[#C1121F] font-bold">
                        🗑️ ELIMINAR
                      </Text>
                    </TouchableOpacity>
                  </View>

                  <Text className="text-xs text-[#A7A7A7] leading-relaxed">
                    {cleanBody}
                  </Text>
                </View>
              );
            })}
          </View>
        )}

        {/* Menú de Acciones de Perfil */}
        <Text className="text-xs font-mono text-[#E85002] font-bold uppercase tracking-wider mb-2.5">
          ⚙️ OPCIONES DE CUENTA
        </Text>

        <View className="space-y-3 mb-8">
          <TouchableOpacity
            onPress={() => {
              setNewDisplayName(profile?.display_name || '');
              setIsEditing(true);
            }}
            className="w-full bg-[#333333]/60 border border-[#333333] active:border-[#E85002] p-4 rounded-2xl flex-row justify-between items-center"
          >
            <View className="flex-row items-center space-x-3">
              <View className="w-9 h-9 rounded-xl bg-[#E85002]/20 items-center justify-center border border-[#E85002]/40">
                <Text className="text-sm">✏️</Text>
              </View>
              <View>
                <Text className="text-sm font-bold font-sans text-[#F9F9F9]">
                  Editar Nombre de Conductor
                </Text>
                <Text className="text-[10px] font-mono text-[#A7A7A7]">
                  Cambia cómo te ven otros usuarios en las reseñas
                </Text>
              </View>
            </View>
            <Text className="text-[#E85002] font-mono text-sm font-bold">›</Text>
          </TouchableOpacity>

          {onBackToTelemetry && (
            <TouchableOpacity
              onPress={onBackToTelemetry}
              className="w-full bg-[#333333]/60 border border-[#333333] active:border-[#E85002] p-4 rounded-2xl flex-row justify-between items-center"
            >
              <View className="flex-row items-center space-x-3">
                <View className="w-9 h-9 rounded-xl bg-[#000000] items-center justify-center border border-[#333333]">
                  <Text className="text-sm">🚗</Text>
                </View>
                <View>
                  <Text className="text-sm font-bold font-sans text-[#F9F9F9]">
                    Explorar Catálogo de Vehículos
                  </Text>
                  <Text className="text-[10px] font-mono text-[#A7A7A7]">
                    Ver tasaciones, permutar o consultar fichas de IA
                  </Text>
                </View>
              </View>
              <Text className="text-[#E85002] font-mono text-sm font-bold">›</Text>
            </TouchableOpacity>
          )}

          <TouchableOpacity
            onPress={handleSignOut}
            disabled={loggingOut}
            className="w-full bg-[#C1121F]/15 border border-[#C1121F]/60 active:bg-[#C1121F] p-4 rounded-2xl flex-row justify-between items-center mt-2"
          >
            <View className="flex-row items-center space-x-3">
              <View className="w-9 h-9 rounded-xl bg-[#C1121F]/30 items-center justify-center border border-[#C1121F]/50">
                <Text className="text-sm">🚪</Text>
              </View>
              <View>
                <Text className="text-sm font-bold font-sans text-[#C1121F]">
                  Cerrar Sesión
                </Text>
                <Text className="text-[10px] font-mono text-[#A7A7A7]">
                  Salir de tu cuenta de forma segura
                </Text>
              </View>
            </View>
            {loggingOut ? (
              <ActivityIndicator color="#C1121F" />
            ) : (
              <Text className="text-[#C1121F] font-mono text-sm font-bold">›</Text>
            )}
          </TouchableOpacity>
        </View>
      </ScrollView>

      {/* Modal para Editar Nombre de Perfil */}
      <Modal visible={isEditing} transparent animationType="slide">
        <View className="flex-1 bg-black/80 justify-end">
          <View className="bg-[#1A1A1A] border-t border-[#333333] p-6 rounded-t-3xl shadow-2xl">
            <View className="flex-row justify-between items-center mb-4">
              <Text className="text-base font-bold font-mono text-[#F9F9F9] uppercase">
                ✏️ EDITAR NOMBRE DE CONDUCTOR
              </Text>
              <TouchableOpacity
                onPress={() => setIsEditing(false)}
                className="w-8 h-8 rounded-full bg-[#333333] items-center justify-center"
              >
                <Text className="text-[#A7A7A7] font-bold">✕</Text>
              </TouchableOpacity>
            </View>

            <Text className="text-xs font-mono text-[#A7A7A7] uppercase mb-2">
              NOMBRE DE PANTALLA:
            </Text>
            <TextInput
              value={newDisplayName}
              onChangeText={setNewDisplayName}
              placeholder="Ingresa tu nuevo nombre"
              placeholderTextColor="#646464"
              className="bg-[#000000] text-[#F9F9F9] font-sans text-sm px-4 py-3 rounded-xl border border-[#333333] focus:border-[#E85002] mb-6"
            />

            <View className="flex-row space-x-3">
              <TouchableOpacity
                onPress={() => setIsEditing(false)}
                className="flex-1 bg-[#333333] py-3 rounded-xl items-center"
              >
                <Text className="text-[#A7A7A7] font-mono text-xs font-bold uppercase">
                  CANCELAR
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={handleSaveProfile}
                disabled={saving}
                className="flex-1 bg-[#E85002] active:bg-[#C1121F] py-3 rounded-xl items-center flex-row justify-center space-x-2"
              >
                {saving ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text className="text-white font-mono text-xs font-bold uppercase">
                    GUARDAR CAMBIOS
                  </Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
};
