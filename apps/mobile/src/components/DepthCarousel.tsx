import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  Animated,
  PanResponder,
  Easing,
  Image,
} from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { GroupedVehicleModel } from '../types/vehicle';
import { toTitleCase, formatModelName } from '../utils/formatters';
import { getVehicleBodyTypeInfo } from '../utils/vehicleHelpers';

interface DepthCarouselProps {
  items: GroupedVehicleModel[];
  onSelectModel: (model: GroupedVehicleModel) => void;
  cardWidth?: number;
  cardHeight?: number;
}

export const DepthCarousel: React.FC<DepthCarouselProps> = ({
  items,
  onSelectModel,
  cardWidth = 295,
  cardHeight = 365,
}) => {
  const [activeIndex, setActiveIndex] = useState<number>(0);
  const animPos = useRef(new Animated.Value(0)).current;

  // Animación de caída desde arriba con rebote spring al cargar por completo
  const dropAnim = useRef(new Animated.Value(-85)).current;
  const dropOpacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(dropOpacity, {
        toValue: 1,
        duration: 420,
        useNativeDriver: true,
      }),
      Animated.spring(dropAnim, {
        toValue: 0,
        tension: 75,
        friction: 7,
        useNativeDriver: true,
      }),
    ]).start();
  }, [dropAnim, dropOpacity]);

  // Animación ultra-fluida a 60 FPS ejecutada directamente en el GPU Native Driver
  useEffect(() => {
    Animated.timing(animPos, {
      toValue: activeIndex,
      duration: 320,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    }).start();
  }, [activeIndex, animPos]);

  const itemCount = useRef(items.length);
  itemCount.current = items.length;
  useEffect(() => { setActiveIndex(index => items.length ? Math.min(index, items.length - 1) : 0); }, [items.length]);

  // Gestos de arrastre horizontal (Swipe) con retorno infinito al llegar al final
  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, gestureState) => Math.abs(gestureState.dx) > 10,
      onPanResponderRelease: (_, gestureState) => {
        if (gestureState.dx < -35) {
          // Swipe izquierda -> siguiente (bucle continuo)
          setActiveIndex((prev) => (prev + 1) % Math.max(1, itemCount.current));
        } else if (gestureState.dx > 35) {
          // Swipe derecha -> anterior (bucle continuo)
          setActiveIndex((prev) => (prev - 1 + itemCount.current) % Math.max(1, itemCount.current));
        }
      },
    })
  ).current;

  const handleNext = () => {
    setActiveIndex((prev) => (prev + 1) % Math.max(1, itemCount.current));
  };

  const handlePrev = () => {
    setActiveIndex((prev) => (prev - 1 + itemCount.current) % Math.max(1, itemCount.current));
  };

  const getRankBadgeInfo = (index: number) => {
    switch (index) {
      case 0:
        return { label: 'TOP 1', bg: 'bg-[#D4AF37]', icon: 'trophy', textColor: 'text-black' };
      case 1:
        return { label: 'TOP 2', bg: 'bg-[#C0C0C0]', icon: 'trophy', textColor: 'text-black' };
      case 2:
        return { label: 'TOP 3', bg: 'bg-[#CD7F32]', icon: 'trophy', textColor: 'text-white' };
      default:
        return { label: `TOP ${index + 1}`, bg: 'bg-[#E6192E]', icon: 'trophy', textColor: 'text-white' };
    }
  };

  if (!items || items.length === 0) return null;

  return (
    <View className="w-full items-center justify-center my-2" style={{ height: cardHeight + 60 }}>
      {/* Stage del Depth Carousel */}
      <View
        {...panResponder.panHandlers}
        className="relative items-center justify-center w-full"
        style={{ height: cardHeight }}
      >
        {items.map((item, index) => {
          const rankInfo = getRankBadgeInfo(index);
          const representative = item.representativeVehicle;
          const bodyInfo = getVehicleBodyTypeInfo(representative);
          const formattedBrand = toTitleCase(item.brand);
          const formattedModel = formatModelName(item.brand, item.model, representative.version);
          const hasReviews = (item.reviewCount || 0) > 0;
          const ratingText = hasReviews && item.averageRating ? item.averageRating.toFixed(1) : null;

          // Interpolación dinámica 3D nativa ejecutada en GPU
          const translateX = animPos.interpolate({
            inputRange: [index - 3, index - 2, index - 1, index, index + 1, index + 2],
            outputRange: [135, 90, 45, 0, -160, -220],
            extrapolate: 'clamp',
          });

          const scale = animPos.interpolate({
            inputRange: [index - 3, index - 2, index - 1, index, index + 1],
            outputRange: [0.72, 0.81, 0.90, 1.0, 0.85],
            extrapolate: 'clamp',
          });

          const opacity = animPos.interpolate({
            inputRange: [index - 3, index - 2, index - 1, index, index + 0.6, index + 1],
            outputRange: [0.15, 0.5, 0.8, 1.0, 0.2, 0],
            extrapolate: 'clamp',
          });

          const overlayOpacity = animPos.interpolate({
            inputRange: [index - 3, index - 2, index - 1, index],
            outputRange: [0.7, 0.5, 0.25, 0],
            extrapolate: 'clamp',
          });

          // zIndex calculado para apilamiento correcto
          const zIndex = items.length - Math.abs(index - activeIndex);

          return (
            <Animated.View
              key={`${item.brand}-${item.model}-${index}`}
              style={{
                width: cardWidth,
                height: cardHeight,
                position: 'absolute',
                transform: [{ translateX }, { translateY: dropAnim }, { scale }],
                opacity: Animated.multiply(opacity, dropOpacity),
                zIndex,
              }}
            >
              <TouchableOpacity accessibilityRole="button"
                activeOpacity={0.9}
                onPress={() => {
                  if (index === activeIndex) {
                    onSelectModel(item);
                  } else {
                    setActiveIndex(index);
                  }
                }}
                className="w-full h-full bg-[#12141A] border border-[#2B2B2B] rounded-3xl p-4 shadow-2xl justify-between overflow-hidden relative"
              >
                {/* Capa de oscurecimiento para tarjetas en profundidad */}
                <Animated.View
                  pointerEvents="none"
                  className="absolute inset-0 bg-[#05060A] z-30 rounded-3xl"
                  style={{ opacity: overlayOpacity }}
                />

                {/* Banner de Foto Superior Prominente (55% de la tarjeta) */}
                <View className="absolute top-0 left-0 right-0 h-[210px] bg-[#1A1A1A] z-0 overflow-hidden">
                  {representative?.image_url ? (
                    <Image
                      source={{ uri: representative.image_url }}
                      style={{ width: '100%', height: '100%' }}
                      resizeMode="cover"
                    />
                  ) : (
                    <View className="w-full h-full items-center justify-center bg-[#1A1A1A]">
                      <View className="absolute inset-0 bg-[#E6192E]/5" />
                      {bodyInfo.iconFamily === 'MaterialCommunityIcons' ? (
                        <MaterialCommunityIcons
                          name={bodyInfo.iconName as any}
                          size={70}
                          color="#E6192E"
                        />
                      ) : (
                        <Ionicons
                          name={bodyInfo.iconName as any}
                          size={70}
                          color="#E6192E"
                        />
                      )}
                    </View>
                  )}

                  {/* Sombra Superior sutil para legibilidad de badges */}
                  <LinearGradient
                    colors={['rgba(0,0,0,0.65)', 'transparent']}
                    style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 50 }}
                  />

                  {/* Sombra Inferior Suave que se funde con el fondo de la tarjeta */}
                  <LinearGradient
                    colors={['transparent', 'rgba(18, 20, 26, 0.85)', '#12141A']}
                    style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: 75 }}
                  />
                </View>

                {/* Badges Flotantes sobre la Foto con Fondo Oscuro Translúcido y Sombra */}
                <View className="flex-row justify-between items-center z-10 pt-1">
                  {/* Badge Rank TOP 1, TOP 2, TOP 3, TOP 4... */}
                  <View className={`${rankInfo.bg} px-3.5 py-1.5 rounded-full flex-row items-center shadow-lg`}>
                    <Ionicons name={rankInfo.icon as any} size={14} color={index < 2 ? '#000000' : '#FFFFFF'} />
                    <Text className={`text-xs font-sans font-extrabold uppercase ml-1.5 ${rankInfo.textColor}`}>
                      {rankInfo.label}
                    </Text>
                  </View>

                  {/* Rating Badge Basado en Reseñas Reales */}
                  <View className={`px-3 py-1.5 rounded-full flex-row items-center shadow-lg ${hasReviews ? 'bg-[#E6192E]' : 'bg-[#000000]/70 border border-[#333333]'}`}>
                    <Ionicons name="star" size={13} color={hasReviews ? '#FFFFFF' : '#737373'} style={{ marginRight: 4 }} />
                    <Text className={`text-xs font-sans ${hasReviews ? 'text-white font-extrabold' : 'text-[#A7A7A7] font-semibold'}`}>
                      {hasReviews ? `${ratingText} (${item.reviewCount})` : 'Sin reseñas'}
                    </Text>
                  </View>
                </View>

                {/* Info del Vehículo (Ubicada en la parte inferior) */}
                <View className="mt-auto mb-2 z-10 pt-20">
                  <Text className="text-xs font-sans text-[#A7A7A7]" numberOfLines={1}>
                    {formattedBrand} · {item.minYear}–{item.maxYear}
                  </Text>
                  <Text className="text-lg font-extrabold font-sans text-[#F9F9F9] tracking-tight mt-0.5" numberOfLines={1}>
                    {formattedModel}
                  </Text>
                  <Text className="text-[11px] font-sans text-[#8A8A8A] mt-0.5" numberOfLines={1}>
                    {bodyInfo.label} · {item.totalVariants} {item.totalVariants === 1 ? 'versión' : 'versiones'}
                  </Text>
                </View>

                {/* Botón CTA Ver Ficha */}
                <View className="bg-[#E6192E]/15 border border-[#E6192E]/35 py-2.5 px-3.5 rounded-2xl flex-row justify-between items-center z-10">
                  <Text className="text-xs font-sans font-bold text-[#F9F9F9]">
                    Ver Ficha Técnica
                  </Text>
                  <Ionicons name="arrow-forward" size={14} color="#E6192E" />
                </View>
              </TouchableOpacity>
            </Animated.View>
          );
        })}
      </View>

      {/* Botones de Control de Navegación Lateral (Flechas Izquierda / Derecha) */}
      <View className="absolute left-1 right-1 flex-row justify-between pointer-events-box-none z-40">
        <TouchableOpacity accessibilityLabel="Vehículo anterior" accessibilityRole="button"
          onPress={handlePrev}
          activeOpacity={0.6}
          className="p-2 items-center justify-center"
        >
          <Ionicons name="chevron-back" size={32} color="#FFFFFF" />
        </TouchableOpacity>

        <TouchableOpacity accessibilityLabel="Vehículo siguiente" accessibilityRole="button"
          onPress={handleNext}
          activeOpacity={0.6}
          className="p-2 items-center justify-center"
        >
          <Ionicons name="chevron-forward" size={32} color="#FFFFFF" />
        </TouchableOpacity>
      </View>

      {/* Indicadores de Puntos Inferiores Animados Compactos y Redondos (60 FPS GPU) */}
      <View className="flex-row items-center justify-center mt-4 z-40">
        {items.map((_, idx) => {
          // El punto base es un círculo perfecto (7px x 7px). El activo se expande a cápsula (scaleX: 2.4)
          const dotScaleX = animPos.interpolate({
            inputRange: [idx - 1, idx, idx + 1],
            outputRange: [1.0, 2.4, 1.0],
            extrapolate: 'clamp',
          });

          const dotOpacity = animPos.interpolate({
            inputRange: [idx - 1, idx, idx + 1],
            outputRange: [0.3, 1.0, 0.3],
            extrapolate: 'clamp',
          });

          return (
            <TouchableOpacity accessibilityLabel="Mostrar vehículo del ranking" accessibilityRole="button"
              key={`dot-${idx}`}
              onPress={() => setActiveIndex(idx)}
              activeOpacity={0.7}
              style={{ marginHorizontal: 3, paddingVertical: 4 }}
            >
              <Animated.View
                style={{
                  height: 7,
                  width: 7,
                  borderRadius: 999,
                  backgroundColor: '#FFFFFF',
                  opacity: dotOpacity,
                  transform: [{ scaleX: dotScaleX }],
                }}
              />
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
};
