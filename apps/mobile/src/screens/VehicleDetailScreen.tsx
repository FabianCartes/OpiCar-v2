import React, { useEffect, useState, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { Vehicle, Review, AISummary, GroupedVehicleModel } from '../types/vehicle';
import { vehicleService } from '../services/vehicleService';
import { reviewService } from '../services/reviewService';
import { geminiService } from '../services/geminiService';
import { AiSummaryCard } from '../components/AiSummaryCard';
import { ReviewFormModal } from '../components/ReviewFormModal';
import { useAuth } from '../contexts/AuthContext';
import { toTitleCase, formatModelName, formatVersionName } from '../utils/formatters';

interface VehicleDetailScreenProps {
  groupedModel: GroupedVehicleModel;
  onBack: () => void;
  onRequestLogin?: () => void;
}

export const VehicleDetailScreen: React.FC<VehicleDetailScreenProps> = ({
  groupedModel,
  onBack,
  onRequestLogin,
}) => {
  const { user } = useAuth();
  const [allVariants, setAllVariants] = useState<Vehicle[]>([]);
  const [loadingVariants, setLoadingVariants] = useState<boolean>(true);

  // Selección interactiva de Año y Versión
  const [selectedYear, setSelectedYear] = useState<number>(groupedModel.maxYear);
  const [selectedVehicle, setSelectedVehicle] = useState<Vehicle>(
    groupedModel.representativeVehicle
  );

  const [reviews, setReviews] = useState<Review[]>([]);
  const [summary, setSummary] = useState<AISummary | null>(null);
  const [loadingReviews, setLoadingReviews] = useState<boolean>(true);
  const [loadingSummary, setLoadingSummary] = useState<boolean>(true);
  const [modalVisible, setModalVisible] = useState<boolean>(false);

  // Reseña dejada previamente por el usuario actual (si existe)
  const userReview = useMemo(() => {
    if (!user) return null;
    return reviews.find((r) => r.user_id === user.id) || null;
  }, [user, reviews]);

  // 1. Cargar todas las variantes (años y versiones) del modelo
  useEffect(() => {
    async function loadVariants() {
      setLoadingVariants(true);
      const variants = await vehicleService.getModelVariants(
        groupedModel.brand,
        groupedModel.model
      );
      setAllVariants(variants);

      if (variants.length > 0) {
        const years = Array.from(new Set(variants.map((v) => v.year))).sort((a, b) => b - a);
        const newestYear = years[0];
        setSelectedYear(newestYear);

        const initialVehicle = variants.find((v) => v.year === newestYear) || variants[0];
        setSelectedVehicle((prev) => (prev?.id === initialVehicle.id ? prev : initialVehicle));
      }
      setLoadingVariants(false);
    }

    loadVariants();
  }, [groupedModel]);

  // Años disponibles ordenados de más reciente a más antiguo
  const availableYears = useMemo(() => {
    const years = Array.from(new Set(allVariants.map((v) => v.year)));
    return years.sort((a, b) => b - a);
  }, [allVariants]);

  // Versiones disponibles para el Año seleccionado
  const availableVersionsForYear = useMemo(() => {
    if (!selectedYear) return [];
    return allVariants.filter((v) => v.year === selectedYear);
  }, [allVariants, selectedYear]);

  // Cargar reseñas y resumen de IA para el modelo (incluyendo todas sus variantes)
  const loadReviewsAndAI = useCallback(async (activeVehicle: Vehicle, variantsList: Vehicle[]) => {
    setLoadingReviews(true);
    setLoadingSummary(true);

    const variantIds = variantsList.length > 0 ? variantsList.map((v) => v.id) : [activeVehicle.id];
    const fetchedReviews = await reviewService.getReviewsByVehicleIds(variantIds);
    setReviews(fetchedReviews);
    setLoadingReviews(false);

    const aiSummary = await geminiService.getOrGenerateAISummary(activeVehicle, fetchedReviews);
    setSummary(aiSummary);
    setLoadingSummary(false);
  }, []);

  useEffect(() => {
    if (selectedVehicle) {
      loadReviewsAndAI(selectedVehicle, allVariants);
    }
  }, [selectedVehicle, allVariants, loadReviewsAndAI]);

  // Cambiar de año
  const handleSelectYear = (year: number) => {
    setSelectedYear(year);
    const variantsForYear = allVariants.filter((v) => v.year === year);
    if (variantsForYear.length > 0) {
      setSelectedVehicle(variantsForYear[0]);
    }
  };

  // Cambiar de versión
  const handleSelectVersion = (vehicleVariant: Vehicle) => {
    setSelectedVehicle(vehicleVariant);
  };

  // Abrir modal de opinar o solicitar login si es invitado
  const handleOpenReviewForm = () => {
    if (!user) {
      Alert.alert(
        'Iniciar Sesión Requerido',
        'Para compartir tu experiencia con la comunidad de OpiCar debes iniciar sesión o registrarte.',
        [
          { text: 'Cancelar', style: 'cancel' },
          {
            text: 'Iniciar Sesión / Registrarse',
            onPress: () => {
              if (onRequestLogin) onRequestLogin();
            },
          },
        ]
      );
      return;
    }

    setModalVisible(true);
  };

  // Manejar envío o edición de reseña (1 reseña por usuario por modelo)
  const handleReviewSubmit = async (
    rating: number,
    comment: string,
    targetYear: number | null
  ): Promise<boolean> => {
    if (!user) {
      handleOpenReviewForm();
      return false;
    }

    const isGeneralChoice = targetYear === null;
    let targetVehicleId = selectedVehicle.id;

    if (!isGeneralChoice && targetYear !== null) {
      const match = allVariants.find((v) => Number(v.year) === Number(targetYear));
      if (match) {
        targetVehicleId = match.id;
      }
    } else {
      targetVehicleId = groupedModel.representativeVehicle.id;
    }

    // Agregar o quitar tag [GENERAL] según la elección
    const cleanCommentText = comment.replace(/^\[GENERAL\]\s*/i, '').trim();
    const finalCommentBody = isGeneralChoice ? `[GENERAL]\n${cleanCommentText}` : cleanCommentText;

    // Si ya existe una reseña de este usuario para este modelo, la actualizamos directamente
    if (userReview) {
      const { review, error } = await reviewService.updateReview(
        userReview.id,
        rating,
        finalCommentBody,
        targetVehicleId
      );

      if (error) {
        Alert.alert('Error', error);
        return false;
      }

      if (review) {
        await loadReviewsAndAI(selectedVehicle, allVariants);
        return true;
      }

      return false;
    }

    const { review, error } = await reviewService.createReview(
      targetVehicleId,
      user.id,
      rating,
      finalCommentBody
    );

    if (error) {
      Alert.alert('Error', error);
      return false;
    }

    if (review) {
      await loadReviewsAndAI(selectedVehicle, allVariants);
      return true;
    }

    return false;
  };

  // Eliminar reseña del usuario
  const handleReviewDelete = async () => {
    if (userReview) {
      await reviewService.deleteReview(userReview.id);
      await loadReviewsAndAI(selectedVehicle, allVariants);
    }
  };

  // Promedio de estrellas
  const averageRating =
    reviews.length > 0
      ? (reviews.reduce((acc, r) => acc + r.rating, 0) / reviews.length).toFixed(1)
      : null;

  return (
    <View className="flex-1 bg-[#000000] pt-12">
      {/* Top Header */}
      <View className="flex-row items-center justify-between px-4 pb-3 border-b border-[#333333]">
        <TouchableOpacity
          onPress={onBack}
          className="bg-[#333333] px-3.5 py-1.5 rounded-full flex-row items-center space-x-1"
        >
          <Text className="text-white font-mono font-bold text-xs">‹ VOLVER AL CATÁLOGO</Text>
        </TouchableOpacity>

        <Text className="text-xs font-mono text-[#E85002] uppercase font-bold tracking-wider">
          OPICAR TELEMETRÍA
        </Text>
      </View>

      <ScrollView className="flex-1 px-4" showsVerticalScrollIndicator={false}>
        {/* Título Principal del Modelo */}
        <View className="mt-4 mb-3">
          <Text className="text-xs font-mono text-[#E85002] font-bold uppercase tracking-wider mb-1">
            {toTitleCase(groupedModel.brand)}
          </Text>
          <Text className="text-2xl font-black font-sans text-[#F9F9F9] tracking-tight">
            {formatModelName(groupedModel.brand, groupedModel.model, selectedVehicle.version)}
          </Text>
          {averageRating ? (
            <View className="flex-row items-center space-x-2 mt-1">
              <Text className="text-xs font-mono font-bold text-[#FFB703]">
                ⭐ {averageRating} / 5.0
              </Text>
              <Text className="text-xs font-mono text-[#A7A7A7]">
                ({reviews.length} {reviews.length === 1 ? 'reseña' : 'reseñas'})
              </Text>
            </View>
          ) : null}
        </View>

        {/* 1. Selector Horizontal de Años */}
        <View className="mb-4">
          <Text className="text-xs font-mono text-[#A7A7A7] uppercase mb-2">
            📅 SELECCIONAR AÑO-MODELO:
          </Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} className="flex-row space-x-2">
            {availableYears.map((yr) => {
              const isSelected = selectedYear === yr;
              return (
                <TouchableOpacity
                  key={yr}
                  onPress={() => handleSelectYear(yr)}
                  className={`px-3 py-1.5 rounded-xl border mr-2 ${
                    isSelected
                      ? 'bg-[#E85002] border-[#E85002]'
                      : 'bg-[#333333]/60 border-[#333333]'
                  }`}
                >
                  <Text className={`text-xs font-mono font-bold ${isSelected ? 'text-white' : 'text-[#A7A7A7]'}`}>
                    {yr}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>

        {/* 2. Selector Horizontal de Versiones para el Año seleccionado */}
        {availableVersionsForYear.length > 1 ? (
          <View className="mb-5">
            <Text className="text-xs font-mono text-[#A7A7A7] uppercase mb-2">
              🏷️ VERSIÓN / EQUIPAMIENTO ({selectedYear}):
            </Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} className="flex-row space-x-2">
              {availableVersionsForYear.map((variant) => {
                const isSelected = selectedVehicle.id === variant.id;
                const formattedVer = formatVersionName(variant.model, variant.version);
                return (
                  <TouchableOpacity
                    key={variant.id}
                    onPress={() => handleSelectVersion(variant)}
                    className={`px-3 py-1.5 rounded-xl border mr-2 ${
                      isSelected
                        ? 'bg-[#E85002]/20 border-[#E85002]'
                        : 'bg-[#333333]/40 border-[#333333]'
                    }`}
                  >
                    <Text className={`text-xs font-mono font-bold ${isSelected ? 'text-[#E85002]' : 'text-[#A7A7A7]'}`}>
                      {formattedVer} {variant.engine_cc ? `(${variant.engine_cc}cc)` : ''}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        ) : null}

        {/* Ficha de Specs Grid */}
        <View className="mb-5">
          <Text className="text-xs font-mono text-[#E85002] font-bold uppercase tracking-wider mb-2">
            📊 ESPECIFICACIONES TÉCNICAS ({selectedVehicle.year})
          </Text>

          <View className="flex-row flex-wrap gap-2">
            {selectedVehicle.engine_cc ? (
              <View className="flex-1 min-w-[45%] bg-[#333333]/40 border border-[#333333] p-3 rounded-xl">
                <Text className="text-[10px] font-mono text-[#A7A7A7] uppercase">Cilindrada</Text>
                <Text className="text-sm font-mono font-bold text-[#F9F9F9] mt-0.5">
                  {selectedVehicle.engine_cc} cc
                </Text>
              </View>
            ) : null}

            {selectedVehicle.horsepower ? (
              <View className="flex-1 min-w-[45%] bg-[#333333]/40 border border-[#333333] p-3 rounded-xl">
                <Text className="text-[10px] font-mono text-[#A7A7A7] uppercase">Potencia</Text>
                <Text className="text-sm font-mono font-bold text-[#F9F9F9] mt-0.5">
                  {selectedVehicle.horsepower} HP
                </Text>
              </View>
            ) : null}

            {selectedVehicle.fuel_type ? (
              <View className="flex-1 min-w-[45%] bg-[#333333]/40 border border-[#333333] p-3 rounded-xl">
                <Text className="text-[10px] font-mono text-[#A7A7A7] uppercase">Combustible</Text>
                <Text className="text-sm font-mono font-bold text-[#F9F9F9] mt-0.5">
                  {selectedVehicle.fuel_type}
                </Text>
              </View>
            ) : null}

            {selectedVehicle.transmission ? (
              <View className="flex-1 min-w-[45%] bg-[#333333]/40 border border-[#333333] p-3 rounded-xl">
                <Text className="text-[10px] font-mono text-[#A7A7A7] uppercase">Transmisión</Text>
                <Text className="text-sm font-mono font-bold text-[#F9F9F9] mt-0.5">
                  {selectedVehicle.transmission} {selectedVehicle.gears ? `(${selectedVehicle.gears} vel)` : ''}
                </Text>
              </View>
            ) : null}

            {selectedVehicle.drivetrain ? (
              <View className="flex-1 min-w-[45%] bg-[#333333]/40 border border-[#333333] p-3 rounded-xl">
                <Text className="text-[10px] font-mono text-[#A7A7A7] uppercase">Tracción</Text>
                <Text className="text-sm font-mono font-bold text-[#F9F9F9] mt-0.5">
                  {selectedVehicle.drivetrain}
                </Text>
              </View>
            ) : null}

            {selectedVehicle.doors ? (
              <View className="flex-1 min-w-[45%] bg-[#333333]/40 border border-[#333333] p-3 rounded-xl">
                <Text className="text-[10px] font-mono text-[#A7A7A7] uppercase">Puertas</Text>
                <Text className="text-sm font-mono font-bold text-[#F9F9F9] mt-0.5">
                  {selectedVehicle.doors} puertas
                </Text>
              </View>
            ) : null}

            {selectedVehicle.country_origin ? (
              <View className="flex-1 min-w-[45%] bg-[#333333]/40 border border-[#333333] p-3 rounded-xl">
                <Text className="text-[10px] font-mono text-[#A7A7A7] uppercase">País de Origen</Text>
                <Text className="text-sm font-mono font-bold text-[#F9F9F9] mt-0.5">
                  {selectedVehicle.country_origin}
                </Text>
              </View>
            ) : null}

            {selectedVehicle.vehicle_type ? (
              <View className="flex-1 min-w-[45%] bg-[#333333]/40 border border-[#333333] p-3 rounded-xl">
                <Text className="text-[10px] font-mono text-[#A7A7A7] uppercase">Tipo de Vehículo</Text>
                <Text className="text-sm font-mono font-bold text-[#F9F9F9] mt-0.5">
                  {selectedVehicle.vehicle_type}
                </Text>
              </View>
            ) : null}

            {selectedVehicle.fiscal_valuation ? (
              <View className="flex-1 min-w-[45%] bg-[#333333]/40 border border-[#333333] p-3 rounded-xl">
                <Text className="text-[10px] font-mono text-[#A7A7A7] uppercase">Tasación Fiscal SII ({selectedVehicle.valuation_year})</Text>
                <Text className="text-sm font-mono font-bold text-[#E85002] mt-0.5">
                  ${selectedVehicle.fiscal_valuation.toLocaleString('es-CL')}
                </Text>
              </View>
            ) : null}

            {selectedVehicle.circulation_permit ? (
              <View className="flex-1 min-w-[45%] bg-[#333333]/40 border border-[#333333] p-3 rounded-xl">
                <Text className="text-[10px] font-mono text-[#A7A7A7] uppercase">Permiso Circulación ({selectedVehicle.valuation_year})</Text>
                <Text className="text-sm font-mono font-bold text-[#F9F9F9] mt-0.5">
                  ${selectedVehicle.circulation_permit.toLocaleString('es-CL')}
                </Text>
              </View>
            ) : null}
          </View>
        </View>

        {/* Badges de Equipamiento */}
        <View className="mb-5">
          <Text className="text-xs font-mono text-[#E85002] font-bold uppercase tracking-wider mb-2">
            🛠️ EQUIPAMIENTO INCLUIDO
          </Text>
          <View className="flex-row flex-wrap gap-1.5">
            {selectedVehicle.equipment && selectedVehicle.equipment.length > 0 ? (
              selectedVehicle.equipment.map((item, idx) => (
                <View
                  key={idx}
                  className="bg-[#333333]/60 px-3 py-1 rounded-lg border border-[#333333]"
                >
                  <Text className="text-xs font-mono text-[#F9F9F9]">{item}</Text>
                </View>
              ))
            ) : (
              <View className="bg-[#333333]/40 px-3 py-1.5 rounded-lg border border-[#333333]">
                <Text className="text-xs font-mono text-[#A7A7A7]">
                  Equipamiento Base / Estándar de Fábrica
                </Text>
              </View>
            )}
          </View>
        </View>

        {/* Tarjeta de Resumen con IA Gemini */}
        <AiSummaryCard summary={summary} loading={loadingSummary} />

        {/* Sección de Reseñas de Usuarios */}
        <View className="mb-6">
          <View className="flex-row justify-between items-center mb-3">
            <Text className="text-xs font-mono text-[#E85002] font-bold uppercase tracking-wider">
              💬 RESEÑAS DE CONDUCTORES
            </Text>

            <TouchableOpacity
              onPress={handleOpenReviewForm}
              className="bg-[#E85002] active:bg-[#C1121F] px-3 py-1.5 rounded-xl flex-row items-center space-x-1"
            >
              <Text className="text-xs font-mono font-bold text-white">
                {userReview ? '✏️ EDITAR RESEÑA' : '✍️ OPINAR'}
              </Text>
            </TouchableOpacity>
          </View>

          {loadingReviews ? (
            <ActivityIndicator size="small" color="#E85002" className="py-4" />
          ) : reviews.length === 0 ? (
            <View className="bg-[#333333]/30 border border-[#333333] p-5 rounded-2xl items-center">
              <Text className="text-xs font-mono text-[#A7A7A7] text-center mb-3">
                Sé el primero en dejar una reseña sobre este modelo.
              </Text>
              <TouchableOpacity
                onPress={handleOpenReviewForm}
                className="bg-[#333333] border border-[#E85002] px-4 py-2 rounded-xl"
              >
                <Text className="text-xs font-mono text-[#E85002] font-bold">
                  ESCRIBIR LA PRIMERA RESEÑA
                </Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View className="space-y-3">
              {reviews.map((rev) => {
                const isGeneral = rev.body.startsWith('[GENERAL]');
                const cleanBodyText = rev.body.replace(/^\[GENERAL\]\s*/i, '');

                return (
                  <View
                    key={rev.id}
                    className="bg-[#333333]/60 border border-[#333333] p-4 rounded-xl mb-2"
                  >
                    <View className="flex-row justify-between items-center mb-2">
                      <View className="flex-row items-center space-x-2">
                        <View className="w-6 h-6 rounded-full bg-[#E85002]/30 items-center justify-center border border-[#E85002]/50">
                          <Text className="text-[10px] font-mono text-[#F9F9F9]">👤</Text>
                        </View>
                        <Text className="text-xs font-mono font-bold text-[#F9F9F9]">
                          {rev.profiles?.display_name || 'Conductor'}
                        </Text>
                      </View>

                      <Text className="text-xs">
                        {'⭐'.repeat(rev.rating)}
                      </Text>
                    </View>

                    {isGeneral ? (
                      <View className="bg-[#E85002]/15 px-2 py-0.5 rounded border border-[#E85002]/30 self-start mb-2">
                        <Text className="text-[10px] font-mono text-[#E85002] font-bold">
                          🌟 Opinión General del Modelo
                        </Text>
                      </View>
                    ) : (
                      <View className="bg-[#E85002]/15 px-2 py-0.5 rounded border border-[#E85002]/30 self-start mb-2">
                        <Text className="text-[10px] font-mono text-[#E85002] font-bold">
                          🚗 Dueño modelo {rev.vehicles?.year || selectedYear}
                        </Text>
                      </View>
                    )}

                    <Text className="text-xs text-[#A7A7A7] leading-relaxed">
                      {cleanBodyText}
                    </Text>
                  </View>
                );
              })}
            </View>
          )}
        </View>
      </ScrollView>

      {/* Modal de Formulario de Reseña */}
      <ReviewFormModal
        visible={modalVisible}
        onClose={() => setModalVisible(false)}
        onSubmit={handleReviewSubmit}
        onDelete={userReview ? handleReviewDelete : undefined}
        availableYears={availableYears}
        currentActiveYear={selectedYear}
        initialRating={userReview?.rating || 5}
        initialComment={userReview?.body ? userReview.body.replace(/^\[GENERAL\]\s*/i, '') : ''}
        initialYear={
          userReview
            ? userReview.body.startsWith('[GENERAL]')
              ? null
              : userReview.vehicles?.year
            : selectedYear
        }
        isEditing={Boolean(userReview)}
      />
    </View>
  );
};
