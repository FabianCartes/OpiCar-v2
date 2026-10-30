import { ServiceErrorNotice } from '../components/ServiceErrorNotice';
import { errorMessage } from '../lib/serviceErrors';
import { onDataChange } from '../lib/dataEvents';
import React, { useEffect, useState, useRef } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  Image,
  Animated,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { GroupedVehicleModel } from '../types/vehicle';
import { vehicleService } from '../services/vehicleService';
import { ColorBendsBackground } from '../components/ColorBendsBackground';
import { DepthCarousel } from '../components/DepthCarousel';

interface HomeScreenProps {
  displayName: string;
  isActive?: boolean;
  onOpenCatalogWithFilter?: (brand?: string, fuel?: string, category?: string) => void;
  onSelectModel: (model: GroupedVehicleModel) => void;
  onOpenProfile: () => void;
  onOpenFavorites: () => void;
  onRequestLogin: () => void;
}

const Top10SkeletonLoader: React.FC = () => {
  const pulseAnim = useRef(new Animated.Value(0.35)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 0.85,
          duration: 750,
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 0.35,
          duration: 750,
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [pulseAnim]);

  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} className="py-2 pl-4 pr-10">
      {[1, 2, 3].map((idx) => (
        <Animated.View
          key={`skel-${idx}`}
          style={{ opacity: pulseAnim }}
          className="w-[270px] h-[360px] bg-[#141414] border border-[#2B2B2B] rounded-3xl p-5 justify-between mr-4 shadow-xl"
        >
          {/* Skeleton Header Badge */}
          <View className="flex-row justify-between items-center">
            <View className="w-16 h-6 rounded-full bg-[#262626]" />
            <View className="w-12 h-6 rounded-full bg-[#262626]" />
          </View>

          {/* Skeleton Center Vehicle Silhouette */}
          <View className="items-center justify-center my-4">
            <View className="w-36 h-24 rounded-2xl bg-[#1F1F1F] items-center justify-center border border-[#2A2A2A]">
              <Ionicons name="car-sport-outline" size={42} color="#333333" />
            </View>
          </View>

          {/* Skeleton Details & Rating Footer */}
          <View className="space-y-2.5">
            <View className="w-20 h-3 rounded-md bg-[#262626]" />
            <View className="w-40 h-5 rounded-md bg-[#2E2E2E]" />
            <View className="w-28 h-3 rounded-md bg-[#222222]" />

            <View className="flex-row items-center justify-between pt-3 border-t border-[#222222]">
              <View className="w-20 h-4 rounded-md bg-[#262626]" />
              <View className="w-16 h-4 rounded-md bg-[#E6192E]/25" />
            </View>
          </View>
        </Animated.View>
      ))}
    </ScrollView>
  );
};

export const HomeScreen: React.FC<HomeScreenProps> = ({
  displayName,
  isActive = true,
  onOpenCatalogWithFilter,
  onSelectModel,
}) => {
  const [serviceError, setServiceError] = useState('');
  const [revision, setRevision] = useState(0);
  useEffect(() => onDataChange(event => { if (event.entity === 'reviews') setRevision(value => value + 1); }), []);
  const [top10Models, setTop10Models] = useState<GroupedVehicleModel[]>([]);
  const [loadingTop10, setLoadingTop10] = useState<boolean>(true);

  // Animaciones de entrada para logos y subtítulo con botón
  const logoFadeAnim = useRef(new Animated.Value(0)).current;
  const logoScaleAnim = useRef(new Animated.Value(0.85)).current;

  const contentFadeAnim = useRef(new Animated.Value(0)).current;
  const contentSlideAnim = useRef(new Animated.Value(20)).current;

  // Animación de barrido de luz diagonal (top-left a bottom-right) para la copa
  const trophyShineAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    let isMounted = true;
    // Secuencia de entrada de la pantalla de inicio
    Animated.sequence([
      Animated.parallel([
        Animated.timing(logoFadeAnim, {
          toValue: 1,
          duration: 500,
          useNativeDriver: true,
        }),
        Animated.spring(logoScaleAnim, {
          toValue: 1,
          tension: 75,
          friction: 7,
          useNativeDriver: true,
        }),
      ]),
      Animated.parallel([
        Animated.timing(contentFadeAnim, {
          toValue: 1,
          duration: 450,
          useNativeDriver: true,
        }),
        Animated.timing(contentSlideAnim, {
          toValue: 0,
          duration: 450,
          useNativeDriver: true,
        }),
      ]),
    ]).start();

    // Loop continuo de barrido de luz diagonal de esquina superior izquierda a inferior derecha
    const shineLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(trophyShineAnim, {
          toValue: 1,
          duration: 1800,
          useNativeDriver: true,
        }),
        Animated.delay(600),
        Animated.timing(trophyShineAnim, {
          toValue: 0,
          duration: 0,
          useNativeDriver: true,
        }),
      ])
    );
    shineLoop.start();

    return () => {
      isMounted = false;
      shineLoop.stop();
    };
  }, [logoFadeAnim, logoScaleAnim, contentFadeAnim, contentSlideAnim, trophyShineAnim]);

  useEffect(() => {
    if (!isActive) return;
    let active = true;
    setLoadingTop10(true); setServiceError('');
    vehicleService.getTop10Vehicles().then(models => { if(active) setTop10Models(models); })
      .catch(error => { if(active) setServiceError(errorMessage(error,'No se pudieron cargar los vehículos destacados.')); })
      .finally(() => { if(active) setLoadingTop10(false); });
    return () => { active = false; };
  }, [isActive, revision]);

  const categories = [
    {
      id: 'suv',
      title: 'SUVs & Crossovers',
      subtitle: 'Espacio, altura y versatilidad',
      icon: 'car-sport-outline',
      filterCategory: 'SUV',
    },
    {
      id: 'sedan',
      title: 'Sedán & Confort',
      subtitle: 'Elegancia y suavidad de marcha',
      icon: 'car-outline',
      filterCategory: 'Sedán',
    },
    {
      id: 'hatchback',
      title: 'Hatchbacks & Ciudad',
      subtitle: 'Ágiles y consumo eficiente',
      icon: 'grid-outline',
      filterCategory: 'Hatchback',
    },
    {
      id: 'camioneta',
      title: 'Camionetas & Trabajo',
      subtitle: 'Fuerza y gran capacidad',
      icon: 'construct-outline',
      filterCategory: 'Camioneta',
    },
    {
      id: 'descapotable',
      title: 'Descapotables & Cabriolet',
      subtitle: 'Libertad al aire libre',
      icon: 'sunny-outline',
      filterCategory: 'Descapotable',
    },
    {
      id: 'moto',
      title: 'Motos & Dos Ruedas',
      subtitle: 'Agilidad urbana y pasión',
      icon: 'bicycle-outline',
      filterCategory: 'Moto',
    },
  ];

  return (
    <View className="flex-1 bg-[#000000]">
      <ServiceErrorNotice message={serviceError} onRetry={()=>setRevision(value=>value+1)} />
      {/* Fondo Animado Fluido desde el tope de la pantalla */}
      <ColorBendsBackground>
        <ScrollView className="flex-1" showsVerticalScrollIndicator={false}>
          {/* Header Superior con Logo 7 y Logo 5 con animación de entrada */}
          <Animated.View
            style={{
              opacity: logoFadeAnim,
              transform: [{ scale: logoScaleAnim }],
            }}
            className="pt-10 pb-0 px-4 items-center justify-center"
          >
            <View className="flex-row items-center justify-center h-[95px] overflow-hidden">
              <Image
                source={require('../../assets/logo7.png')}
                style={{ width: 220, height: 80, marginRight: -25, marginLeft: -70 }}
                resizeMode="contain"
              />
              <Image
                source={require('../../assets/logo5.png')}
                style={{ width: 190, height: 58, marginLeft: -40 }}
                resizeMode="contain"
              />
            </View>
          </Animated.View>

          {/* Subtítulo del Logo y Botón de Catálogo con animación de entrada */}
          <Animated.View
            style={{
              opacity: contentFadeAnim,
              transform: [{ translateY: contentSlideAnim }],
            }}
            className="px-4 pt-1 pb-4 items-center w-full"
          >
            <Text className="text-base font-semibold font-sans text-[#E2E2E2] leading-relaxed text-center mb-4 max-w-[320px]">
              Encuentra especificaciones y valoraciones reales para elegir tu auto ideal.
            </Text>

            <TouchableOpacity accessibilityRole="button"
              onPress={() => onOpenCatalogWithFilter && onOpenCatalogWithFilter()}
              activeOpacity={0.85}
              className="bg-[#E6192E] active:bg-[#B80F1E] py-3.5 px-7 rounded-2xl items-center justify-center shadow-lg shadow-[#E6192E]/25"
            >
              <Text className="text-white font-sans text-xs font-bold uppercase tracking-wider">
                Explorar Catálogo
              </Text>
            </TouchableOpacity>
          </Animated.View>

          {/* SECCIÓN DESTACADA: TOP 10 AUTOS MEJORES VALORADOS CON BARRIDO DIAGONAL DE LUZ EN COPA BLANCA */}
          <View className="pt-2 pb-4">
            <View className="px-4 flex-row items-center mb-3">
              <View className="w-12 h-12 rounded-2xl bg-[#E6192E] border border-white/30 items-center justify-center mr-3 shadow-lg shadow-[#E6192E]/40 overflow-hidden relative">
                {/* Icono de Copa Blanco */}
                <Ionicons name="trophy" size={26} color="#FFFFFF" />

                {/* Barrido de Luz Diagonal (Esquina Superior Izquierda a Inferior Derecha) */}
                <Animated.View
                  pointerEvents="none"
                  style={{
                    position: 'absolute',
                    top: -15,
                    left: -15,
                    width: 30,
                    height: 80,
                    transform: [
                      {
                        translateX: trophyShineAnim.interpolate({
                          inputRange: [0, 1],
                          outputRange: [-45, 65],
                        }),
                      },
                      {
                        translateY: trophyShineAnim.interpolate({
                          inputRange: [0, 1],
                          outputRange: [-45, 65],
                        }),
                      },
                      { rotate: '45deg' },
                    ],
                  }}
                >
                  <LinearGradient
                    colors={[
                      'rgba(255, 255, 255, 0)',
                      'rgba(255, 255, 255, 0.85)',
                      'rgba(255, 255, 255, 0)',
                    ]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={{ flex: 1 }}
                  />
                </Animated.View>
              </View>

              <View className="flex-1">
                <Text className="text-lg font-extrabold font-sans text-[#F9F9F9] tracking-tight">
                  TOP 10 AUTOS MEJORES VALORADOS
                </Text>
                <Text className="text-xs font-sans text-[#A7A7A7]">
                  Puntuación y opiniones en tiempo real
                </Text>
              </View>
            </View>

            {loadingTop10 ? (
              <Top10SkeletonLoader />
            ) : top10Models && top10Models.length > 0 ? (
              <DepthCarousel
                items={top10Models}
                onSelectModel={onSelectModel}
                cardWidth={295}
                cardHeight={365}
              />
            ) : <Text className="text-[#A7A7A7] text-sm px-4 py-3">El ranking aparecerá cuando existan vehículos con reseñas.</Text>}
          </View>

          {/* SECCIÓN CATEGORÍAS POPULARES: EXPLORAR POR TIPO (AMPLIADA Y ELEGANTE) */}
          <View className="px-4 pt-3 pb-28">
            <View className="flex-row items-center justify-between mb-3.5">
              <View className="flex-row items-center space-x-2">
                <View className="w-2 h-5 bg-[#E6192E] rounded-full mr-2" />
                <Text className="text-lg font-extrabold font-sans text-[#F9F9F9] tracking-tight uppercase">
                  EXPLORAR POR TIPO
                </Text>
              </View>
              <Text className="text-xs text-[#8A8A8A] font-sans">
                Elige según tu estilo
              </Text>
            </View>

            <View className="flex-row flex-wrap justify-between">
              {categories.map((cat) => (
                <TouchableOpacity accessibilityRole="button"
                  key={cat.id}
                  onPress={() => onOpenCatalogWithFilter && onOpenCatalogWithFilter('Todas', 'Todos', cat.filterCategory)}
                  activeOpacity={0.8}
                  className="w-[48.5%] bg-[#121212] border border-[#222222] active:border-[#E6192E] p-4 rounded-2xl mb-3.5 shadow-xl flex-col justify-between"
                  style={{ minHeight: 115 }}
                >
                  <View className="flex-row items-center justify-between mb-2">
                    <View className="w-11 h-11 rounded-xl bg-[#E6192E]/15 border border-[#E6192E]/30 items-center justify-center">
                      <Ionicons name={cat.icon as any} size={22} color="#E6192E" />
                    </View>
                    <Ionicons name="chevron-forward" size={16} color="#555555" />
                  </View>
                  <View>
                    <Text className="text-sm font-bold font-sans text-[#F9F9F9] mb-0.5" numberOfLines={1}>
                      {cat.title}
                    </Text>
                    <Text className="text-[11px] font-sans text-[#A7A7A7] leading-tight" numberOfLines={2}>
                      {cat.subtitle}
                    </Text>
                  </View>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        </ScrollView>
      </ColorBendsBackground>
    </View>
  );
};
