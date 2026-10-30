import React, { useEffect, useRef } from 'react';
import { View, Animated, StyleSheet, Dimensions, Easing } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

interface ColorBendsBackgroundProps {
  children?: React.ReactNode;
}

export const ColorBendsBackground: React.FC<ColorBendsBackgroundProps> = ({ children }) => {
  // Valor animado nativo continuo (bucle pausado ultra-suave a 28 segundos)
  const animTime = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const animationLoop = Animated.loop(
      Animated.timing(animTime, {
        toValue: 1,
        duration: 28000, // 28 segundos de movimiento lento, sereno y majestuoso
        easing: Easing.linear,
        useNativeDriver: true,
      })
    );
    animationLoop.start();
    return () => animationLoop.stop();
  }, [animTime]);

  // Opacidad sutil tipo respiración (oscila de forma pausada entre 65% y 95%)
  const opacityRibbon = animTime.interpolate({
    inputRange: [0, 0.25, 0.5, 0.75, 1],
    outputRange: [0.65, 0.95, 0.7, 0.9, 0.65],
  });

  const opacityGlow = animTime.interpolate({
    inputRange: [0, 0.25, 0.5, 0.75, 1],
    outputRange: [0.6, 0.85, 0.65, 0.8, 0.6],
  });

  // Movimiento ultra-despacio y delicado (recorrido sutil de 35px)
  const translateX1 = animTime.interpolate({
    inputRange: [0, 0.25, 0.5, 0.75, 1],
    outputRange: [0, 35, 0, -35, 0],
  });

  const translateY1 = animTime.interpolate({
    inputRange: [0, 0.25, 0.5, 0.75, 1],
    outputRange: [0, -25, 0, 25, 0],
  });

  const rotate1 = animTime.interpolate({
    inputRange: [0, 0.25, 0.5, 0.75, 1],
    outputRange: ['-35deg', '-26deg', '-35deg', '-40deg', '-35deg'],
  });

  const scale1 = animTime.interpolate({
    inputRange: [0, 0.25, 0.5, 0.75, 1],
    outputRange: [1, 1.12, 1.04, 1.1, 1],
  });

  // Cinta 2
  const translateX2 = animTime.interpolate({
    inputRange: [0, 0.25, 0.5, 0.75, 1],
    outputRange: [0, -30, 0, 30, 0],
  });

  const translateY2 = animTime.interpolate({
    inputRange: [0, 0.25, 0.5, 0.75, 1],
    outputRange: [0, 25, 0, -25, 0],
  });

  const rotate2 = animTime.interpolate({
    inputRange: [0, 0.25, 0.5, 0.75, 1],
    outputRange: ['-25deg', '-34deg', '-25deg', '-20deg', '-25deg'],
  });

  // Cinta 3
  const translateX3 = animTime.interpolate({
    inputRange: [0, 0.25, 0.5, 0.75, 1],
    outputRange: [0, 25, -15, 20, 0],
  });

  return (
    <View style={styles.container}>
      {/* 1. Fondo Negro Absoluto Base */}
      <View style={StyleSheet.absoluteFill} className="bg-[#000000]" />

      {/* 2. Resplandor Difuso Ambiental de Fondo */}
      <Animated.View
        style={[
          styles.ambientGlow,
          {
            opacity: opacityGlow,
            transform: [
              { translateX: translateX1 },
              { translateY: translateY1 },
              { scale: scale1 },
            ],
          },
        ]}
      >
        <LinearGradient
          colors={['transparent', 'rgba(230, 25, 46, 0.28)', 'rgba(255, 69, 0, 0.18)', 'transparent']}
          start={{ x: 0, y: 0.3 }}
          end={{ x: 1, y: 0.7 }}
          style={StyleSheet.absoluteFill}
        />
      </Animated.View>

      {/* 3. Cinta S-Curve Diagonal 2: Naranja Fuego (#FF4500) */}
      <Animated.View
        style={[
          styles.sCurveRibbonSecondary,
          {
            opacity: opacityRibbon,
            transform: [
              { translateX: translateX2 },
              { translateY: translateY2 },
              { rotate: rotate2 },
            ],
          },
        ]}
      >
        <LinearGradient
          colors={[
            'transparent',
            'rgba(255, 69, 0, 0.2)',
            'rgba(255, 69, 0, 0.95)',
            'rgba(230, 25, 46, 0.95)',
            'rgba(230, 25, 46, 0.2)',
            'transparent',
          ]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
      </Animated.View>

      {/* 4. Cinta S-Curve Diagonal Núcleo: Rojo Eléctrico (#E6192E) */}
      <Animated.View
        style={[
          styles.sCurveRibbonPrimary,
          {
            opacity: opacityRibbon,
            transform: [
              { translateX: translateX1 },
              { translateY: translateY1 },
              { rotate: rotate1 },
              { scale: scale1 },
            ],
          },
        ]}
      >
        <LinearGradient
          colors={[
            'transparent',
            'rgba(230, 25, 46, 0.25)',
            'rgba(230, 25, 46, 1.0)',
            'rgba(255, 85, 0, 1.0)',
            'rgba(230, 25, 46, 0.3)',
            'transparent',
          ]}
          start={{ x: 0.1, y: 0 }}
          end={{ x: 0.9, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
      </Animated.View>

      {/* 5. Cinta S-Curve Diagonal 3: Carmesí (#FF1E27) */}
      <Animated.View
        style={[
          styles.sCurveRibbonTertiary,
          {
            opacity: opacityRibbon,
            transform: [
              { translateX: translateX3 },
              { rotate: rotate1 },
            ],
          },
        ]}
      >
        <LinearGradient
          colors={[
            'transparent',
            'rgba(255, 30, 39, 0.85)',
            'rgba(255, 100, 0, 0.95)',
            'transparent',
          ]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
      </Animated.View>

      {/* 6. Capa de Viñeta Oscura de Transición */}
      <LinearGradient
        colors={['rgba(0, 0, 0, 0.2)', 'rgba(0, 0, 0, 0.5)', '#000000']}
        start={{ x: 0, y: 0 }}
        end={{ x: 0, y: 1 }}
        style={StyleSheet.absoluteFill}
      />

      {/* Contenido Renderizado sobre el Fondo Animado */}
      <View style={styles.content}>{children}</View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000000',
    position: 'relative',
    overflow: 'hidden',
  },
  ambientGlow: {
    position: 'absolute',
    top: -SCREEN_HEIGHT * 0.1,
    right: -SCREEN_WIDTH * 0.2,
    width: SCREEN_WIDTH * 1.6,
    height: SCREEN_HEIGHT * 0.85,
    borderRadius: 300,
  },
  sCurveRibbonPrimary: {
    position: 'absolute',
    top: SCREEN_HEIGHT * 0.02,
    right: -SCREEN_WIDTH * 0.35,
    width: SCREEN_WIDTH * 1.65,
    height: 68,
    borderRadius: 34,
  },
  sCurveRibbonSecondary: {
    position: 'absolute',
    top: SCREEN_HEIGHT * 0.12,
    right: -SCREEN_WIDTH * 0.25,
    width: SCREEN_WIDTH * 1.55,
    height: 52,
    borderRadius: 26,
  },
  sCurveRibbonTertiary: {
    position: 'absolute',
    top: SCREEN_HEIGHT * 0.24,
    right: -SCREEN_WIDTH * 0.2,
    width: SCREEN_WIDTH * 1.45,
    height: 36,
    borderRadius: 18,
  },
  content: {
    flex: 1,
    zIndex: 10,
  },
});
