import React, { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  Image,
  Modal,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Vehicle, Review, AISummary, GroupedVehicleModel } from '../types/vehicle';
import { vehicleService } from '../services/vehicleService';
import { reviewService } from '../services/reviewService';
import { geminiService } from '../services/geminiService';
import { AiSummaryCard } from '../components/AiSummaryCard';
import { ReviewFormModal } from '../components/ReviewFormModal';
import { ReportFormModal } from '../components/ReportFormModal';
import { useAuth } from '../contexts/AuthContext';
import { toTitleCase, formatModelName, formatVersionName } from '../utils/formatters';

import { favoriteService } from '../services/favoriteService';

interface VehicleDetailScreenProps {
  groupedModel: GroupedVehicleModel;
  onBack: () => void;
  onRequestLogin?: () => void;
  autoScrollToUserReview?: boolean;
}

const SPEC_EXPLANATIONS: Record<string, { title: string; explanation: string; icon: string }> = {
  Cilindrada: {
    title: 'Cilindrada (cc)',
    explanation:
      'Volumen útil de los cilindros del motor en centímetros cúbicos. A mayor cilindrada, el vehículo entrega más potencia y torque, aunque suele requerir mayor consumo de combustible.',
    icon: 'speedometer-outline',
  },
  Potencia: {
    title: 'Potencia (HP)',
    explanation:
      'Expresada en Caballos de Fuerza (Horsepower). Mide la rapidez con la que el motor entrega energía, definiendo la aceleración máxima y velocidad final.',
    icon: 'flash-outline',
  },
  Combustible: {
    title: 'Tipo de Combustible',
    explanation:
      'Energía que utiliza el motor (Bencina, Diésel, Híbrido, Eléctrico). Influye directamente en el costo por kilómetro y el nivel de emisiones.',
    icon: 'flame-outline',
  },
  Transmisión: {
    title: 'Caja de Transmisión',
    explanation:
      'Sistema de cambios. La Manual (M/T) ofrece mayor control deportivo, mientras que la Automática (A/T / CVT) brinda máximo confort sin fatiga en tráfico urbano.',
    icon: 'hardware-chip-outline',
  },
  Tracción: {
    title: 'Sistema de Tracción',
    explanation:
      'Determina qué ruedas reciben la fuerza: Delantera (FWD) para economía, Trasera (RWD) para respuesta deportiva, o 4x4 / AWD para adherencia en lluvia o nieve.',
    icon: 'car-sport-outline',
  },
  Puertas: {
    title: 'Número de Puertas',
    explanation:
      'Accesos totales a cabina y maletero. Define el tipo de acceso de pasajeros (Sedán 4p, Hatchback 3p/5p, Coupé 2p).',
    icon: 'log-in-outline',
  },
  Origen: {
    title: 'País de Fabricación',
    explanation:
      'País oficial donde se ubica la planta de ensamblaje final del vehículo.',
    icon: 'globe-outline',
  },
  Tipo: {
    title: 'Tipo de Carrocería',
    explanation:
      'Categoría de diseño y utilidad del vehículo (ej. Sedán, SUV, Hatchback, Pickup, Station Wagon o Moto).',
    icon: 'car-outline',
  },
  Tasación: {
    title: 'Tasación Fiscal SII',
    explanation:
      'Valor oficial de referencia determinado anualmente por el Servicio de Impuestos Internos de Chile para fines tributarios.',
    icon: 'cash-outline',
  },
  Permiso: {
    title: 'Permiso de Circulación',
    explanation:
      'Monto anual estimado a pagar en la municipalidad correspondiente para transitar legalmente por las vías chilenas.',
    icon: 'card-outline',
  },
};

export const VehicleDetailScreen: React.FC<VehicleDetailScreenProps> = ({
  groupedModel,
  onBack,
  onRequestLogin,
  autoScrollToUserReview,
}) => {
  const { user } = useAuth();
  const scrollViewRef = useRef<ScrollView>(null);

  // Estado del modal explicativo de especificaciones técnicas
  const [selectedSpecForExplanation, setSelectedSpecForExplanation] = useState<{
    key: string;
    val: string;
  } | null>(null);

  const [allVariants, setAllVariants] = useState<Vehicle[]>([]);
  const [loadingVariants, setLoadingVariants] = useState<boolean>(true);

  // Selección interactiva de Año y Versión
  const [selectedYear, setSelectedYear] = useState<number>(groupedModel.maxYear || new Date().getFullYear());
  const [selectedVehicle, setSelectedVehicle] = useState<Vehicle>(
    groupedModel.representativeVehicle
  );

  const [reviews, setReviews] = useState<Review[]>([]);
  const [summary, setSummary] = useState<AISummary | null>(null);
  const [loadingReviews, setLoadingReviews] = useState<boolean>(true);
  const [loadingSummary, setLoadingSummary] = useState<boolean>(true);
  const [modalVisible, setModalVisible] = useState<boolean>(false);
  const [showAllEquipment, setShowAllEquipment] = useState<boolean>(false);
  const [isFavorite, setIsFavorite] = useState<boolean>(false);

  // Cargar estado de favorito
  useEffect(() => {
    if (user?.id) {
      favoriteService
        .getFavoriteKeys(user.id)
        .then((keys) => {
          const key = `${groupedModel.brand.trim().toUpperCase()}::${groupedModel.model.trim().toUpperCase()}`;
          setIsFavorite(keys.has(key));
        });
    }
  }, [user?.id, groupedModel]);

  const handleToggleFavoriteVehicle = async () => {
    if (!user) {
      if (onRequestLogin) onRequestLogin();
      return;
    }

    const { isFavorite: newStatus } = await favoriteService.toggleFavorite(
      user.id,
      groupedModel.brand,
      groupedModel.model
    );
    setIsFavorite(newStatus);
  };

  // Cargar todas las variantes (años y versiones) para el modelo seleccionado
  const loadVariants = useCallback(async () => {
    setLoadingVariants(true);
    const variants = await vehicleService.getModelVariants(groupedModel.brand, groupedModel.model);
    setAllVariants(variants);

    if (variants.length > 0) {
      const matchForCurrentYear = variants.find((v) => v.year === selectedYear);
      if (matchForCurrentYear) {
        setSelectedVehicle(matchForCurrentYear);
      } else {
        const highestYear = Math.max(...variants.map((v) => v.year));
        setSelectedYear(highestYear);
        const matchHighest = variants.find((v) => v.year === highestYear);
        if (matchHighest) setSelectedVehicle(matchHighest);
      }
    }
    setLoadingVariants(false);
  }, [groupedModel.brand, groupedModel.model]);

  useEffect(() => {
    loadVariants();
  }, [loadVariants]);

  const [reportModalVisible, setReportModalVisible] = useState<boolean>(false);
  const [reportingReview, setReportingReview] = useState<Review | null>(null);

  // Cargar Reseñas y Resumen IA para todas las variantes del modelo
  const loadReviewsAndAI = useCallback(async (activeVehicle: Vehicle, variantsList: Vehicle[]) => {
    setLoadingReviews(true);
    setLoadingSummary(true);

    const variantIds = variantsList.length > 0 ? variantsList.map((v) => v.id) : [activeVehicle.id];
    const fetchedReviews = await reviewService.getReviewsByVehicleIds(variantIds, user?.id);
    setReviews(fetchedReviews);
    setLoadingReviews(false);

    const aiSummary = await geminiService.getOrGenerateAISummary(activeVehicle, fetchedReviews);
    setSummary(aiSummary);
    setLoadingSummary(false);
  }, [user?.id]);

  useEffect(() => {
    loadReviewsAndAI(
      selectedVehicle,
      allVariants.length > 0 ? allVariants : [selectedVehicle]
    );
  }, [allVariants, selectedVehicle, loadReviewsAndAI]);

  // Auto-scroll a las reseñas si viene de presionar una reseña propia
  useEffect(() => {
    if (autoScrollToUserReview && !loadingReviews) {
      const timer = setTimeout(() => {
        scrollViewRef.current?.scrollToEnd({ animated: true });
      }, 400);
      return () => clearTimeout(timer);
    }
  }, [autoScrollToUserReview, loadingReviews]);

  // Años únicos disponibles para el modelo ordenados desc
  const availableYears = useMemo(() => {
    const years = Array.from(new Set(allVariants.map((v) => v.year)));
    return years.sort((a, b) => b - a);
  }, [allVariants]);

  // Versiones disponibles para el año seleccionado
  const availableVersionsForYear = useMemo(() => {
    return allVariants.filter((v) => v.year === selectedYear);
  }, [allVariants, selectedYear]);

  // Manejar cambio de año
  const handleSelectYear = (year: number) => {
    setSelectedYear(year);
    const firstVariantForYear = allVariants.find((v) => v.year === year);
    if (firstVariantForYear) {
      setSelectedVehicle(firstVariantForYear);
    }
  };

  // Manejar cambio de versión
  const handleSelectVersion = (variant: Vehicle) => {
    setSelectedVehicle(variant);
  };

  // Detectar si el usuario actual ya ha opinado sobre este modelo
  const userReview = useMemo(() => {
    if (!user) return null;
    return reviews.find((r) => r.user_id === user.id) || null;
  }, [reviews, user]);

  // Manejador para abrir formulario de reseña con verificación de auth
  const handleOpenReviewForm = () => {
    if (!user) {
      if (onRequestLogin) {
        onRequestLogin();
      } else {
        Alert.alert(
          'Inicia Sesión',
          'Debes iniciar sesión para opinar sobre este vehículo.',
          [{ text: 'Entendido' }]
        );
      }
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
        // Cargar las reseñas y la IA de forma asíncrona sin bloquear el cierre del modal
        loadReviewsAndAI(selectedVehicle, allVariants);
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
      // Cargar las reseñas de forma asíncrona
      loadReviewsAndAI(selectedVehicle, allVariants);
      return true;
    }

    return false;
  };

  const handleReviewDelete = async () => {
    if (!userReview) return;
    try {
      const ok = await reviewService.deleteReview(userReview.id);
      if (ok) {
        loadReviewsAndAI(selectedVehicle, allVariants);
      }
    } catch (error) {
      console.error('Error deleting review:', error);
    }
  };

  const handleToggleLike = async (targetReview: Review) => {
    if (!user) {
      if (onRequestLogin) onRequestLogin();
      return;
    }

    const currentlyLiked = Boolean(targetReview.user_has_liked);
    const currentCount = targetReview.likes_count || 0;

    setReviews((prev) =>
      prev.map((r) => {
        if (r.id === targetReview.id) {
          return {
            ...r,
            user_has_liked: !currentlyLiked,
            likes_count: currentlyLiked ? Math.max(0, currentCount - 1) : currentCount + 1,
          };
        }
        return r;
      })
    );

    const { error } = await reviewService.toggleLikeReview(targetReview.id, user.id);
    if (error) {
      setReviews((prev) =>
        prev.map((r) => {
          if (r.id === targetReview.id) {
            return {
              ...r,
              user_has_liked: currentlyLiked,
              likes_count: currentCount,
            };
          }
          return r;
        })
      );
      Alert.alert('Error', error);
    }
  };

  const handleOpenReportModal = (targetReview: Review) => {
    if (!user) {
      if (onRequestLogin) onRequestLogin();
      return;
    }
    setReportingReview(targetReview);
    setReportModalVisible(true);
  };

  const handleReportSubmit = async (reason: string, details?: string) => {
    if (!user || !reportingReview) return false;

    const { success, error } = await reviewService.createReport(
      reportingReview.id,
      user.id,
      reason,
      details
    );

    if (error) {
      Alert.alert('Error', error);
      return false;
    } else {
      Alert.alert(
        'Reporte Enviado',
        'Gracias por ayudarnos a mantener una comunidad limpia y respetuosa.'
      );
      return success;
    }
  };

  return (
    <View className="flex-1 bg-[#000000]">
      {/* Top Header Barra Superior Negra Sólida */}
      <View className="bg-[#000000] pt-12 pb-3 px-4 border-b border-[#262626] flex-row items-center justify-between z-10">
        <TouchableOpacity
          onPress={onBack}
          className="flex-row items-center space-x-1"
        >
          <Ionicons name="chevron-back" size={16} color="#A7A7A7" />
          <Text className="text-[#A7A7A7] font-sans font-medium text-xs">Catálogo</Text>
        </TouchableOpacity>

        <TouchableOpacity onPress={onBack} className="flex-row items-center active:opacity-70">
          <Text className="text-xs font-bold font-sans">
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
        <ScrollView ref={scrollViewRef} className="flex-1 px-4 pt-4" showsVerticalScrollIndicator={false}>
          {/* Header de Modelo y Botón de Favorito */}
          <View className="flex-row justify-between items-start mb-4">
            <View className="flex-1 pr-2">
              <Text className="text-xs font-sans text-[#A7A7A7] font-medium mb-0.5">
                {toTitleCase(groupedModel.brand)}
              </Text>
              <Text className="text-3xl font-sans font-bold text-[#F9F9F9] tracking-tight">
                {groupedModel.model}
              </Text>
            </View>

            <TouchableOpacity
              onPress={handleToggleFavoriteVehicle}
              className={`flex-row items-center space-x-1.5 px-3.5 py-2 rounded-xl border ${
                isFavorite
                  ? 'bg-[#C1121F]/20 border-[#C1121F]'
                  : 'bg-[#141414] border-[#262626]'
              }`}
            >
              <Ionicons
                name={isFavorite ? 'heart' : 'heart-outline'}
                size={18}
                color={isFavorite ? '#C1121F' : '#A7A7A7'}
              />
              <Text
                className={`text-xs font-sans font-bold ${
                  isFavorite ? 'text-[#C1121F]' : 'text-[#A7A7A7]'
                }`}
              >
                {isFavorite ? 'Guardado' : 'Guardar'}
              </Text>
            </TouchableOpacity>
          </View>

          <View className="mb-5">
            <ScrollView horizontal showsHorizontalScrollIndicator={false} className="flex-row space-x-2">
              {availableYears.map((yr) => {
                const isSelected = selectedYear === yr;
                return (
                  <TouchableOpacity
                    key={yr}
                    onPress={() => handleSelectYear(yr)}
                    className={`px-4 py-2 rounded-xl border mr-2 ${
                      isSelected
                        ? 'bg-[#C1121F] border-[#C1121F]'
                        : 'bg-[#141414] border-[#262626]'
                    }`}
                  >
                    <Text className={`text-xs font-sans font-bold ${isSelected ? 'text-white' : 'text-[#A7A7A7]'}`}>
                      {yr}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>

          {availableVersionsForYear.length > 1 ? (
            <View className="mb-5">
              <Text className="text-xs font-sans text-[#A7A7A7] mb-2 font-medium">
                Versión / Equipamiento ({selectedYear}):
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
                          ? 'bg-[#C1121F]/20 border-[#C1121F]'
                          : 'bg-[#141414] border-[#262626]'
                      }`}
                    >
                      <Text className={`text-xs font-sans font-medium ${isSelected ? 'text-[#C1121F] font-bold' : 'text-[#A7A7A7]'}`}>
                        {formattedVer} {variant.engine_cc ? `(${variant.engine_cc}cc)` : ''}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            </View>
          ) : null}

          {/* Ficha Completa de Especificaciones Técnicas Grid */}
          <View className="mb-5">
            <Text className="text-xs font-sans text-[#C1121F] font-bold uppercase tracking-wider mb-2.5">
              Especificaciones Técnicas ({selectedVehicle.year})
            </Text>

            <View className="flex-row flex-wrap justify-between gap-y-2.5">
              {selectedVehicle.engine_cc ? (
                <TouchableOpacity
                  onPress={() =>
                    setSelectedSpecForExplanation({ key: 'Cilindrada', val: `${selectedVehicle.engine_cc} cc` })
                  }
                  className="w-[48%] bg-[#141414] border border-[#262626] active:border-[#C1121F] p-3 rounded-2xl"
                >
                  <View className="flex-row justify-between items-center">
                    <Text className="text-[10px] font-sans text-[#A7A7A7] font-medium">Cilindrada</Text>
                    <Ionicons name="information-circle-outline" size={12} color="#646464" />
                  </View>
                  <Text className="text-sm font-sans font-bold text-[#F9F9F9] mt-0.5">
                    {selectedVehicle.engine_cc} cc
                  </Text>
                </TouchableOpacity>
              ) : null}

              {selectedVehicle.horsepower ? (
                <TouchableOpacity
                  onPress={() =>
                    setSelectedSpecForExplanation({ key: 'Potencia', val: `${selectedVehicle.horsepower} HP` })
                  }
                  className="w-[48%] bg-[#141414] border border-[#262626] active:border-[#C1121F] p-3 rounded-2xl"
                >
                  <View className="flex-row justify-between items-center">
                    <Text className="text-[10px] font-sans text-[#A7A7A7] font-medium">Potencia</Text>
                    <Ionicons name="information-circle-outline" size={12} color="#646464" />
                  </View>
                  <Text className="text-sm font-sans font-bold text-[#F9F9F9] mt-0.5">
                    {selectedVehicle.horsepower} HP
                  </Text>
                </TouchableOpacity>
              ) : null}

              {selectedVehicle.fuel_type ? (
                <TouchableOpacity
                  onPress={() =>
                    setSelectedSpecForExplanation({ key: 'Combustible', val: selectedVehicle.fuel_type || '' })
                  }
                  className="w-[48%] bg-[#141414] border border-[#262626] active:border-[#C1121F] p-3 rounded-2xl"
                >
                  <View className="flex-row justify-between items-center">
                    <Text className="text-[10px] font-sans text-[#A7A7A7] font-medium">Combustible</Text>
                    <Ionicons name="information-circle-outline" size={12} color="#646464" />
                  </View>
                  <Text className="text-sm font-sans font-bold text-[#F9F9F9] mt-0.5">
                    {selectedVehicle.fuel_type}
                  </Text>
                </TouchableOpacity>
              ) : null}

              {selectedVehicle.transmission ? (
                <TouchableOpacity
                  onPress={() =>
                    setSelectedSpecForExplanation({
                      key: 'Transmisión',
                      val: `${selectedVehicle.transmission} ${selectedVehicle.gears ? `(${selectedVehicle.gears} vel)` : ''}`,
                    })
                  }
                  className="w-[48%] bg-[#141414] border border-[#262626] active:border-[#C1121F] p-3 rounded-2xl"
                >
                  <View className="flex-row justify-between items-center">
                    <Text className="text-[10px] font-sans text-[#A7A7A7] font-medium">Transmisión</Text>
                    <Ionicons name="information-circle-outline" size={12} color="#646464" />
                  </View>
                  <Text className="text-sm font-sans font-bold text-[#F9F9F9] mt-0.5">
                    {selectedVehicle.transmission} {selectedVehicle.gears ? `(${selectedVehicle.gears} vel)` : ''}
                  </Text>
                </TouchableOpacity>
              ) : null}

              {selectedVehicle.drivetrain ? (
                <TouchableOpacity
                  onPress={() =>
                    setSelectedSpecForExplanation({ key: 'Tracción', val: selectedVehicle.drivetrain || '' })
                  }
                  className="w-[48%] bg-[#141414] border border-[#262626] active:border-[#C1121F] p-3 rounded-2xl"
                >
                  <View className="flex-row justify-between items-center">
                    <Text className="text-[10px] font-sans text-[#A7A7A7] font-medium">Tracción</Text>
                    <Ionicons name="information-circle-outline" size={12} color="#646464" />
                  </View>
                  <Text className="text-sm font-sans font-bold text-[#F9F9F9] mt-0.5">
                    {selectedVehicle.drivetrain}
                  </Text>
                </TouchableOpacity>
              ) : null}

              {selectedVehicle.doors ? (
                <TouchableOpacity
                  onPress={() =>
                    setSelectedSpecForExplanation({ key: 'Puertas', val: `${selectedVehicle.doors} puertas` })
                  }
                  className="w-[48%] bg-[#141414] border border-[#262626] active:border-[#C1121F] p-3 rounded-2xl"
                >
                  <View className="flex-row justify-between items-center">
                    <Text className="text-[10px] font-sans text-[#A7A7A7] font-medium">Puertas</Text>
                    <Ionicons name="information-circle-outline" size={12} color="#646464" />
                  </View>
                  <Text className="text-sm font-sans font-bold text-[#F9F9F9] mt-0.5">
                    {selectedVehicle.doors} puertas
                  </Text>
                </TouchableOpacity>
              ) : null}

              {selectedVehicle.country_origin ? (
                <TouchableOpacity
                  onPress={() =>
                    setSelectedSpecForExplanation({ key: 'Origen', val: selectedVehicle.country_origin || '' })
                  }
                  className="w-[48%] bg-[#141414] border border-[#262626] active:border-[#C1121F] p-3 rounded-2xl"
                >
                  <View className="flex-row justify-between items-center">
                    <Text className="text-[10px] font-sans text-[#A7A7A7] font-medium">País de Origen</Text>
                    <Ionicons name="information-circle-outline" size={12} color="#646464" />
                  </View>
                  <Text className="text-sm font-sans font-bold text-[#F9F9F9] mt-0.5">
                    {selectedVehicle.country_origin}
                  </Text>
                </TouchableOpacity>
              ) : null}

              {selectedVehicle.vehicle_type ? (
                <TouchableOpacity
                  onPress={() =>
                    setSelectedSpecForExplanation({ key: 'Tipo', val: selectedVehicle.vehicle_type || '' })
                  }
                  className="w-[48%] bg-[#141414] border border-[#262626] active:border-[#C1121F] p-3 rounded-2xl"
                >
                  <View className="flex-row justify-between items-center">
                    <Text className="text-[10px] font-sans text-[#A7A7A7] font-medium">Tipo de Vehículo</Text>
                    <Ionicons name="information-circle-outline" size={12} color="#646464" />
                  </View>
                  <Text className="text-sm font-sans font-bold text-[#F9F9F9] mt-0.5">
                    {selectedVehicle.vehicle_type}
                  </Text>
                </TouchableOpacity>
              ) : null}

              {selectedVehicle.fiscal_valuation ? (
                <TouchableOpacity
                  onPress={() =>
                    setSelectedSpecForExplanation({
                      key: 'Tasación',
                      val: `$${selectedVehicle.fiscal_valuation?.toLocaleString('es-CL')}`,
                    })
                  }
                  className="w-[48%] bg-[#141414] border border-[#262626] active:border-[#C1121F] p-3 rounded-2xl"
                >
                  <View className="flex-row justify-between items-center">
                    <Text className="text-[10px] font-sans text-[#A7A7A7] font-medium">
                      Tasación SII ({selectedVehicle.valuation_year || selectedVehicle.year})
                    </Text>
                    <Ionicons name="information-circle-outline" size={12} color="#646464" />
                  </View>
                  <Text className="text-sm font-sans font-bold text-[#C1121F] mt-0.5">
                    ${selectedVehicle.fiscal_valuation.toLocaleString('es-CL')}
                  </Text>
                </TouchableOpacity>
              ) : null}

              {selectedVehicle.circulation_permit ? (
                <TouchableOpacity
                  onPress={() =>
                    setSelectedSpecForExplanation({
                      key: 'Permiso',
                      val: `$${selectedVehicle.circulation_permit?.toLocaleString('es-CL')}`,
                    })
                  }
                  className="w-[48%] bg-[#141414] border border-[#262626] active:border-[#C1121F] p-3 rounded-2xl"
                >
                  <View className="flex-row justify-between items-center">
                    <Text className="text-[10px] font-sans text-[#A7A7A7] font-medium">
                      Permiso Circulación ({selectedVehicle.valuation_year || selectedVehicle.year})
                    </Text>
                    <Ionicons name="information-circle-outline" size={12} color="#646464" />
                  </View>
                  <Text className="text-sm font-sans font-bold text-[#F9F9F9] mt-0.5">
                    ${selectedVehicle.circulation_permit.toLocaleString('es-CL')}
                  </Text>
                </TouchableOpacity>
              ) : null}
            </View>
          </View>

          {/* Badges de Equipamiento Incluido */}
          <View className="mb-5">
            <View className="flex-row justify-between items-center mb-2">
              <Text className="text-xs font-sans text-[#C1121F] font-bold uppercase tracking-wider">
                Equipamiento Incluido
              </Text>
              {selectedVehicle.equipment && selectedVehicle.equipment.length > 10 ? (
                <TouchableOpacity
                  onPress={() => setShowAllEquipment(!showAllEquipment)}
                  className="flex-row items-center space-x-1"
                >
                  <Text className="text-xs font-sans text-[#C1121F] font-bold">
                    {showAllEquipment
                      ? 'Ver menos'
                      : `Ver más (+${selectedVehicle.equipment.length - 10})`}
                  </Text>
                  <Ionicons
                    name={showAllEquipment ? 'chevron-up' : 'chevron-down'}
                    size={14}
                    color="#C1121F"
                  />
                </TouchableOpacity>
              ) : null}
            </View>
            <View className="flex-row flex-wrap gap-1.5">
              {selectedVehicle.equipment && selectedVehicle.equipment.length > 0 ? (
                (showAllEquipment
                  ? selectedVehicle.equipment
                  : selectedVehicle.equipment.slice(0, 10)
                ).map((item, idx) => (
                  <View
                    key={idx}
                    className="bg-[#141414] border border-[#262626] px-3 py-1.5 rounded-xl mr-1.5 mb-1.5"
                  >
                    <Text className="text-xs font-sans text-[#F9F9F9]">{item}</Text>
                  </View>
                ))
              ) : (
                <View className="bg-[#141414] border border-[#262626] px-3 py-1.5 rounded-xl">
                  <Text className="text-xs font-sans text-[#A7A7A7]">
                    Equipamiento Base / Estándar de Fábrica
                  </Text>
                </View>
              )}
            </View>
          </View>

          {/* Tarjeta de Resumen con IA Gemini */}
          <AiSummaryCard summary={summary} loading={loadingSummary} />

          <View className="mb-6">
            <View className="flex-row justify-between items-center mb-3">
              <Text className="text-base font-sans font-bold text-[#F9F9F9]">Reseñas</Text>
              <TouchableOpacity onPress={handleOpenReviewForm}>
                <Text className="text-xs font-sans font-bold text-[#C1121F]">
                  {userReview ? 'Editar reseña' : 'Escribir reseña'}
                </Text>
              </TouchableOpacity>
            </View>

            {loadingReviews ? (
              <ActivityIndicator size="small" color="#C1121F" className="py-4" />
            ) : reviews.length === 0 ? (
              <View className="bg-[#141414] border border-[#262626] p-5 rounded-2xl items-center">
                <Text className="text-xs font-sans text-[#A7A7A7] text-center mb-3">
                  Sé el primero en dejar una reseña sobre este modelo.
                </Text>
                <TouchableOpacity
                  onPress={handleOpenReviewForm}
                  className="bg-[#141414] border border-[#C1121F] px-4 py-2 rounded-xl flex-row items-center space-x-1.5"
                >
                  <Ionicons name="create-outline" size={14} color="#C1121F" />
                  <Text className="text-xs font-sans text-[#C1121F] font-bold">
                    ESCRIBIR LA PRIMERA RESEÑA
                  </Text>
                </TouchableOpacity>
              </View>
            ) : (
              <View className="space-y-3">
                {reviews.map((rev) => {
                  const isGeneral = rev.body.startsWith('[GENERAL]');
                  const cleanBodyText = rev.body.replace(/^\[GENERAL\]\s*/i, '');
                  const isOwnReview = user?.id === rev.user_id;

                  return (
                    <View
                      key={rev.id}
                      className={`bg-[#141414] border p-4 rounded-2xl mb-3 ${
                        isOwnReview ? 'border-[#C1121F]/60' : 'border-[#262626]'
                      }`}
                    >
                      <View className="flex-row justify-between items-center mb-2">
                        <View className="flex-row items-center space-x-2">
                          <Ionicons
                            name="person-circle-outline"
                            size={20}
                            color={isOwnReview ? '#C1121F' : '#A7A7A7'}
                          />
                          <Text className="text-xs font-sans font-bold text-[#F9F9F9]">
                            {rev.profiles?.display_name || 'Conductor'}
                          </Text>
                        </View>
                        <View className="flex-row space-x-0.5">
                          {[1, 2, 3, 4, 5].map((st) => (
                            <Ionicons
                              key={st}
                              name={st <= rev.rating ? 'star' : 'star-outline'}
                              size={12}
                              color="#FFB703"
                            />
                          ))}
                        </View>
                      </View>
                      <Text className="text-xs text-[#A7A7A7] leading-relaxed mb-3">
                        {cleanBodyText}
                      </Text>
                      <View className="flex-row items-center justify-between pt-2 border-t border-[#262626]">
                        <TouchableOpacity
                          onPress={() => handleToggleLike(rev)}
                          className={`flex-row items-center space-x-1.5 px-2.5 py-1 rounded-lg border ${
                            rev.user_has_liked
                              ? 'bg-[#C1121F]/20 border-[#C1121F]'
                              : 'bg-[#141414] border-[#262626]'
                          }`}
                        >
                          <Ionicons
                            name={rev.user_has_liked ? 'heart' : 'heart-outline'}
                            size={14}
                            color={rev.user_has_liked ? '#C1121F' : '#A7A7A7'}
                          />
                          <Text className={`text-xs font-sans font-bold ${rev.user_has_liked ? 'text-[#C1121F]' : 'text-[#A7A7A7]'}`}>
                            {rev.likes_count || 0}
                          </Text>
                        </TouchableOpacity>
                        {!isOwnReview ? (
                          <TouchableOpacity
                            onPress={() => handleOpenReportModal(rev)}
                            className="flex-row items-center space-x-1 px-2 py-1 rounded-lg bg-[#141414]"
                          >
                            <Ionicons name="flag-outline" size={13} color="#646464" />
                            <Text className="text-[10px] font-sans text-[#646464]">Reportar</Text>
                          </TouchableOpacity>
                        ) : null}
                      </View>
                    </View>
                  );
                })}
              </View>
            )}
          </View>
        </ScrollView>
      </LinearGradient>

      <ReviewFormModal
        visible={modalVisible}
        onClose={() => setModalVisible(false)}
        onSubmit={handleReviewSubmit}
        onDelete={userReview ? handleReviewDelete : undefined}
        availableYears={availableYears}
        currentActiveYear={selectedYear}
        initialRating={userReview?.rating || 5}
        initialComment={userReview?.body ? userReview.body.replace(/^\[GENERAL\]\s*/i, '') : ''}
        isEditing={Boolean(userReview)}
      />

      <ReportFormModal
        visible={reportModalVisible}
        onClose={() => {
          setReportModalVisible(false);
          setReportingReview(null);
        }}
        onSubmit={handleReportSubmit}
      />

      {/* Modal explicativo de especificación técnica */}
      <Modal
        visible={Boolean(selectedSpecForExplanation)}
        transparent
        animationType="fade"
        onRequestClose={() => setSelectedSpecForExplanation(null)}
      >
        <View className="flex-1 bg-black/80 justify-center items-center px-5">
          <View className="bg-[#141414] border border-[#262626] rounded-3xl p-6 w-full max-w-sm">
            {selectedSpecForExplanation && (
              <>
                <View className="flex-row items-center space-x-3 mb-3">
                  <View className="w-10 h-10 rounded-2xl bg-[#C1121F]/20 border border-[#C1121F] items-center justify-center mr-3">
                    <Ionicons
                      name={
                        (
                          SPEC_EXPLANATIONS[selectedSpecForExplanation.key]?.icon ||
                          'information-circle-outline'
                        ) as any
                      }
                      size={20}
                      color="#C1121F"
                    />
                  </View>
                  <View className="flex-1">
                    <Text className="text-[10px] font-sans text-[#A7A7A7] uppercase font-bold">
                      ESPECIFICACIÓN TÉCNICA
                    </Text>
                    <Text className="text-base font-bold font-sans text-[#F9F9F9]">
                      {SPEC_EXPLANATIONS[selectedSpecForExplanation.key]?.title ||
                        selectedSpecForExplanation.key}
                    </Text>
                  </View>
                </View>

                <View className="bg-[#0A0A0A] border border-[#262626] p-3 rounded-2xl mb-4">
                  <Text className="text-xs font-sans text-[#A7A7A7] font-medium mb-0.5">
                    Valor en este modelo:
                  </Text>
                  <Text className="text-base font-sans font-bold text-[#C1121F]">
                    {selectedSpecForExplanation.val}
                  </Text>
                </View>

                <Text className="text-xs font-sans text-[#A7A7A7] leading-relaxed mb-5">
                  {SPEC_EXPLANATIONS[selectedSpecForExplanation.key]?.explanation ||
                    'Detalle técnico registrado para este modelo en la base de datos oficial.'}
                </Text>

                <TouchableOpacity
                  onPress={() => setSelectedSpecForExplanation(null)}
                  className="bg-[#C1121F] active:bg-[#9E0D1B] py-3 rounded-xl items-center"
                >
                  <Text className="text-xs font-sans font-bold text-white uppercase">ENTENDIDO</Text>
                </TouchableOpacity>
              </>
            )}
          </View>
        </View>
      </Modal>
    </View>
  );
};
