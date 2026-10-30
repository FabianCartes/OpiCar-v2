import React, { useEffect, useRef, useState } from 'react';
import { View, Animated } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

interface ShinyTextProps {
  text: string;
  withVectorIcon?: boolean;
  iconName?: keyof typeof Ionicons.glyphMap;
  speed?: number;
  className?: string;
  baseColor?: string;
  shineColor?: string;
}

const interpolateHex = (ratio: number, c1: string, c2: string): string => {
  const clamped = Math.max(0, Math.min(1, ratio));
  const r1 = parseInt(c1.slice(1, 3), 16);
  const g1 = parseInt(c1.slice(3, 5), 16);
  const b1 = parseInt(c1.slice(5, 7), 16);

  const r2 = parseInt(c2.slice(1, 3), 16);
  const g2 = parseInt(c2.slice(3, 5), 16);
  const b2 = parseInt(c2.slice(5, 7), 16);

  const r = Math.round(r1 + (r2 - r1) * clamped);
  const g = Math.round(g1 + (g2 - g1) * clamped);
  const b = Math.round(b1 + (b2 - b1) * clamped);

  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
};

export const ShinyText: React.FC<ShinyTextProps> = ({
  text,
  withVectorIcon = false,
  iconName = 'sparkles',
  speed = 2.2,
  className = '',
  baseColor = '#9A9A9A',
  shineColor = '#FFFFFF',
}) => {
  const chars = Array.from(text);
  const anim = useRef(new Animated.Value(0)).current;
  const [vectorIconColor, setVectorIconColor] = useState<string>(baseColor);

  useEffect(() => {
    const totalSteps = chars.length + 6;

    if (withVectorIcon) {
      const listenerId = anim.addListener(({ value }) => {
        // El ícono vectorial se ilumina al inicio de la secuencia (paso 0 a 3)
        if (value >= 0 && value <= 3) {
          const ratio = value <= 1.5 ? value / 1.5 : (3 - value) / 1.5;
          setVectorIconColor(interpolateHex(ratio, baseColor, shineColor));
        } else {
          setVectorIconColor(baseColor);
        }
      });

      const loop = Animated.loop(
        Animated.sequence([
          Animated.timing(anim, {
            toValue: totalSteps,
            duration: speed * 1000,
            useNativeDriver: false,
          }),
          Animated.delay(500),
          Animated.timing(anim, {
            toValue: 0,
            duration: 0,
            useNativeDriver: false,
          }),
        ])
      );
      loop.start();

      return () => {
        anim.removeListener(listenerId);
        loop.stop();
      };
    } else {
      const loop = Animated.loop(
        Animated.sequence([
          Animated.timing(anim, {
            toValue: totalSteps,
            duration: speed * 1000,
            useNativeDriver: false,
          }),
          Animated.delay(500),
          Animated.timing(anim, {
            toValue: 0,
            duration: 0,
            useNativeDriver: false,
          }),
        ])
      );
      loop.start();
      return () => loop.stop();
    }
  }, [anim, speed, chars.length, withVectorIcon, baseColor, shineColor]);

  return (
    <View className="flex-row items-center">
      {withVectorIcon ? (
        <View className="mr-2 justify-center items-center">
          <Ionicons
            name={iconName}
            size={18}
            color={vectorIconColor}
          />
        </View>
      ) : null}

      {chars.map((char, index) => {
        const color = anim.interpolate({
          inputRange: [index - 3, index, index + 3],
          outputRange: [baseColor, shineColor, baseColor],
          extrapolate: 'clamp',
        });

        return (
          <Animated.Text key={`char-${index}`} className={className} style={{ color }}>
            {char}
          </Animated.Text>
        );
      })}
    </View>
  );
};
