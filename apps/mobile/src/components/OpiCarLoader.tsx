import React, { useEffect, useRef } from 'react';
import { View, Text, Animated, Easing } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

interface OpiCarLoaderProps {
  message?: string;
  type?: 'full' | 'skeleton' | 'inline';
}

export const OpiCarLoader: React.FC<OpiCarLoaderProps> = ({
  message = 'Cargando modelos...',
  type = 'skeleton',
}) => {
  const pulseAnim = useRef(new Animated.Value(0.4)).current;
  const scaleAnim = useRef(new Animated.Value(0.95)).current;

  useEffect(() => {
    const pulseLoop = Animated.loop(
      Animated.sequence([
        Animated.parallel([
          Animated.timing(pulseAnim, {
            toValue: 1,
            duration: 750,
            easing: Easing.ease,
            useNativeDriver: true,
          }),
          Animated.timing(scaleAnim, {
            toValue: 1.05,
            duration: 750,
            easing: Easing.ease,
            useNativeDriver: true,
          }),
        ]),
        Animated.parallel([
          Animated.timing(pulseAnim, {
            toValue: 0.4,
            duration: 750,
            easing: Easing.ease,
            useNativeDriver: true,
          }),
          Animated.timing(scaleAnim, {
            toValue: 0.95,
            duration: 750,
            easing: Easing.ease,
            useNativeDriver: true,
          }),
        ]),
      ])
    );
    pulseLoop.start();

    return () => pulseLoop.stop();
  }, [pulseAnim, scaleAnim]);

  if (type === 'inline') {
    return (
      <View className="flex-row items-center justify-center py-4">
        <Animated.View style={{ transform: [{ scale: scaleAnim }], opacity: pulseAnim }} className="mr-3">
          <Ionicons name="car" size={18} color="#E6192E" />
        </Animated.View>
        <Text className="text-xs font-sans font-bold text-[#A7A7A7]">{message}</Text>
      </View>
    );
  }

  return (
    <View className="flex-1 w-full py-2">
      {/* Cabecera Indicadora con Logo OpiCar Pulsante */}
      <View className="flex-row items-center justify-center mb-4 bg-[#141414]/90 border border-[#262626] py-3 px-5 rounded-2xl mx-1 shadow-lg">
        <Animated.View
          style={{
            transform: [{ scale: scaleAnim }],
            opacity: pulseAnim,
          }}
          className="w-7 h-7 bg-[#E6192E]/20 rounded-full items-center justify-center border border-[#E6192E]/60 mr-3.5"
        >
          <Ionicons name="car" size={16} color="#E6192E" />
        </Animated.View>

        <Text className="text-xs font-sans font-bold text-[#F9F9F9] tracking-wide">
          {message}
        </Text>
      </View>

      {/* Esqueletos Animados de Tarjetas de Vehículos (Idénticos al layout de VehicleCard: Silueta a la IZQUIERDA, Info a la DERECHA) */}
      <View className="space-y-3">
        {[1, 2, 3, 4].map((key) => (
          <Animated.View
            key={`skeleton-${key}`}
            style={{ opacity: pulseAnim }}
            className="w-full bg-[#121212] border border-[#2B2B2B] rounded-3xl p-3.5 flex-row items-center justify-between h-[114px]"
          >
            {/* Contenedor Izquierdo: Silueta (IZQUIERDA) + Textos e Info (DERECHA) */}
            <View className="flex-row items-center flex-1 pr-2">
              {/* Recuadro Izquierdo de Silueta de Auto */}
              <View className="w-20 h-20 bg-[#1A1A1A] border border-[#2B2B2B] rounded-2xl flex items-center justify-center mr-4">
                <Ionicons name="car-outline" size={38} color="#383838" />
              </View>

              {/* Textos e Info del Vehículo a la DERECHA */}
              <View className="flex-1">
                {/* Marca · Años */}
                <View className="w-24 h-3.5 bg-[#242424] rounded-md mb-2" />

                {/* Modelo Principal */}
                <View className="w-36 h-5 bg-[#333333] rounded-lg mb-2.5" />

                {/* Badges de Calificación y Tipo de Carrocería */}
                <View className="flex-row items-center space-x-2">
                  <View className="w-14 h-4 bg-[#E6192E]/25 rounded-full border border-[#E6192E]/40" />
                  <View className="w-24 h-4 bg-[#242424] rounded-full" />
                </View>
              </View>
            </View>

            {/* Icono de Favorito Placeholder */}
            <View className="w-7 h-7 bg-[#1A1A1A] rounded-full border border-[#2A2A2A] items-center justify-center">
              <Ionicons name="heart-outline" size={14} color="#383838" />
            </View>
          </Animated.View>
        ))}
      </View>
    </View>
  );
};
