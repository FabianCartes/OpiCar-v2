import React, { useEffect, useRef } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  Animated,
  LayoutAnimation,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

export type MainTabType = 'home' | 'catalog' | 'packages' | 'profile';

interface BottomNavBarProps {
  activeTab: MainTabType;
  onSelectTab: (tab: MainTabType) => void;
}

interface AnimatedTabItemProps {
  label: string;
  activeIcon: string;
  inactiveIcon: string;
  isActive: boolean;
  onPress: () => void;
}

const AnimatedTabItem: React.FC<AnimatedTabItemProps> = ({
  label,
  activeIcon,
  inactiveIcon,
  isActive,
  onPress,
}) => {
  const progress = useRef(new Animated.Value(isActive ? 1 : 0)).current;

  useEffect(() => {
    Animated.timing(progress, {
      toValue: isActive ? 1 : 0,
      duration: 180,
      useNativeDriver: false,
    }).start();
  }, [isActive, progress]);

  // Interpolación de espaciado y fondo para la pestaña activa
  const paddingHorizontal = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [10, 14],
  });

  const backgroundColor = progress.interpolate({
    inputRange: [0, 1],
    outputRange: ['rgba(0, 0, 0, 0)', '#E6192E'],
  });

  const maxWidth = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 90],
  });

  const textOpacity = progress.interpolate({
    inputRange: [0, 0.4, 1],
    outputRange: [0, 0, 1],
  });

  const iconColor = isActive ? '#FFFFFF' : '#8A8A8A';

  return (
    <TouchableOpacity accessibilityRole="tab" accessibilityLabel={label} accessibilityState={{selected:isActive}}
      onPress={onPress}
      activeOpacity={0.7}
      hitSlop={{ top: 16, bottom: 16, left: 12, right: 12 }}
      style={{
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 4,
      }}
    >
      <Animated.View
        style={{
          backgroundColor,
          paddingHorizontal,
          paddingVertical: 11,
          borderRadius: 999,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          minWidth: 46,
        }}
      >
        <Ionicons
          name={(isActive ? activeIcon : inactiveIcon) as any}
          size={21}
          color={iconColor}
        />

        <Animated.View style={{ maxWidth, opacity: textOpacity, overflow: 'hidden' }}>
          <Text
            className="text-xs font-sans font-bold text-white ml-1.5 tracking-tight"
            numberOfLines={1}
          >
            {label}
          </Text>
        </Animated.View>
      </Animated.View>
    </TouchableOpacity>
  );
};

export const BottomNavBar: React.FC<BottomNavBarProps> = ({
  activeTab,
  onSelectTab,
}) => {
  const tabs: { key: MainTabType; label: string; activeIcon: string; inactiveIcon: string }[] = [
    {
      key: 'home',
      label: 'Inicio',
      activeIcon: 'home',
      inactiveIcon: 'home-outline',
    },
    {
      key: 'catalog',
      label: 'Catálogo',
      activeIcon: 'car',
      inactiveIcon: 'car-outline',
    },
    {
      key: 'packages',
      label: 'Paquetes',
      activeIcon: 'cube',
      inactiveIcon: 'cube-outline',
    },
    {
      key: 'profile',
      label: 'Perfil',
      activeIcon: 'person',
      inactiveIcon: 'person-outline',
    },
  ];

  const handleTabPress = (key: MainTabType) => {
    if (key !== activeTab) {
      LayoutAnimation.configureNext({
        duration: 180,
        create: { type: LayoutAnimation.Types.easeInEaseOut, property: LayoutAnimation.Properties.opacity },
        update: { type: LayoutAnimation.Types.easeInEaseOut },
        delete: { type: LayoutAnimation.Types.easeInEaseOut, property: LayoutAnimation.Properties.opacity },
      });
      onSelectTab(key);
    }
  };

  return (
    <View className="absolute bottom-5 left-4 right-4 z-40 items-center">
      {/* Contenedor Flotante Capsular Dividido en 4 Cuadrantes Táctiles de Ancho Completo */}
      <View className="bg-[#141414]/95 border border-[#2B2B2B] rounded-full px-1.5 py-1.5 flex-row items-center justify-between w-full max-w-[360px] shadow-2xl">
        {tabs.map((tab) => (
          <AnimatedTabItem
            key={tab.key}
            label={tab.label}
            activeIcon={tab.activeIcon}
            inactiveIcon={tab.inactiveIcon}
            isActive={activeTab === tab.key}
            onPress={() => handleTabPress(tab.key)}
          />
        ))}
      </View>
    </View>
  );
};

