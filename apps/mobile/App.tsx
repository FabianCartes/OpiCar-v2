import { AlertProvider } from './src/components/AlertProvider';
// @ts-ignore
import './global.css';
import React, { useState, useEffect } from 'react';
import { StatusBar } from 'expo-status-bar';
import { View, ActivityIndicator, BackHandler, Platform } from 'react-native';
import { AuthProvider, useAuth } from './src/contexts/AuthContext';
import { AuthScreen } from './src/screens/AuthScreen';
import { HomeScreen } from './src/screens/HomeScreen';
import { CatalogScreen } from './src/screens/CatalogScreen';
import { PackagesScreen } from './src/screens/PackagesScreen';
import { ProfileScreen } from './src/screens/ProfileScreen';
import { VehicleDetailScreen } from './src/screens/VehicleDetailScreen';
import { BottomNavBar, MainTabType } from './src/components/BottomNavBar';
import { FavoriteVehiclesModal } from './src/components/FavoriteVehiclesModal';
import { GroupedVehicleModel } from './src/types/vehicle';
import {
  useFonts,
  Poppins_300Light,
  Poppins_400Regular,
  Poppins_500Medium,
  Poppins_600SemiBold,
  Poppins_700Bold,
  Poppins_800ExtraBold,
  Poppins_900Black,
} from '@expo-google-fonts/poppins';

function MainApp() {
  const { user, profile, loading: authLoading } = useAuth();

  // Estado de vista actual: 'home' | 'catalog' | 'packages' | 'profile' | 'detail' | 'auth'
  const [currentTab, setCurrentTab] = useState<MainTabType>('home');
  const [isDetailView, setIsDetailView] = useState<boolean>(false);
  const [isAuthView, setIsAuthView] = useState<boolean>(false);

  const [selectedModel, setSelectedModel] = useState<GroupedVehicleModel | null>(null);
  const [autoScrollToReview, setAutoScrollToReview] = useState<boolean>(false);
  const [showFavoritesModal, setShowFavoritesModal] = useState<boolean>(false);
  const [catalogCategoryFilter, setCatalogCategoryFilter] = useState<string | undefined>(undefined);
  const [packagesSubTab, setPackagesSubTab] = useState<'public' | 'mine'>('public');

  const prevUserRef = React.useRef(user);

  // Escuchar cuando el usuario inicia o cierra sesión
  useEffect(() => {
    // Al iniciar sesión: redirigir inmediatamente a 'home' (Inicio)
    if (user && !prevUserRef.current) {
      setIsAuthView(false);
      setCurrentTab('home');
      setIsDetailView(false);
    }
    // Al cerrar sesión: redirigir inmediatamente a pantalla de Login/Registro
    else if (!user && prevUserRef.current) {
      setIsAuthView(true);
      setCurrentTab('home');
      setIsDetailView(false);
    }
    prevUserRef.current = user;
  }, [user]);

  // Escuchar el botón nativo de atrás de Android
  useEffect(() => {
    const onBackPress = () => {
      if (isDetailView) {
        setIsDetailView(false);
        return true;
      }
      if (isAuthView) {
        setIsAuthView(false);
        return true;
      }
      if (currentTab !== 'home') {
        setCurrentTab('home');
        return true;
      }
      return false;
    };

    if (Platform.OS === 'web') return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', onBackPress);
    return () => subscription.remove();
  }, [isDetailView, isAuthView, currentTab]);

  const handleSelectTab = (tab: MainTabType) => {
    setIsDetailView(false);
    setIsAuthView(false);

    if (tab === 'profile' && !user) {
      setIsAuthView(true);
      return;
    }

    if (tab === 'packages') {
      setPackagesSubTab('public');
    }

    setCurrentTab(tab);
  };

  const handleOpenPackagesTab = (subTab: 'public' | 'mine' = 'mine') => {
    setPackagesSubTab(subTab);
    setIsDetailView(false);
    setIsAuthView(false);
    setCurrentTab('packages');
  };

  const handleSelectModel = (model: GroupedVehicleModel, autoScroll: boolean = false) => {
    setSelectedModel(model);
    setAutoScrollToReview(autoScroll);
    setIsDetailView(true);
  };

  const handleRequestLogin = () => {
    setIsAuthView(true);
  };

  if (authLoading) {
    return (
      <View className="flex-1 bg-[#000000] items-center justify-center">
        <ActivityIndicator size="large" color="#E6192E" />
      </View>
    );
  }

  // Si el usuario está en pantalla de Autenticación
  if (isAuthView) {
    return <AuthScreen />;
  }

  const displayName = user ? (profile?.display_name || user.email || 'Conductor') : 'Invitado';

  return (
    <View className="flex-1 bg-[#000000]">
      <StatusBar style="light" />

      {/* Contenido Principal según el estado */}
      <View className="flex-1">
        {/* Pantalla de Detalle de Vehículo (sobrepuesto cuando está activo) */}
        {isDetailView && selectedModel ? (
          <VehicleDetailScreen
            groupedModel={selectedModel}
            onBack={() => {
              setIsDetailView(false);
              setAutoScrollToReview(false);
            }}
            onRequestLogin={handleRequestLogin}
            autoScrollToUserReview={autoScrollToReview}
          />
        ) : null}

        {/* Pestañas Principales (Permanecen SIEMPRE montadas en memoria con display: flex/none) */}
        <View style={{ flex: 1, display: isDetailView ? 'none' : 'flex' }}>
          {/* Pestaña INICIO */}
          <View style={{ flex: 1, display: currentTab === 'home' ? 'flex' : 'none' }}>
            <HomeScreen
              displayName={displayName}
              isActive={currentTab === 'home'}
              onOpenCatalogWithFilter={(brand, fuel, category) => {
                setCatalogCategoryFilter(category);
                setCurrentTab('catalog');
              }}
              onSelectModel={(model) => handleSelectModel(model, false)}
              onOpenProfile={() => {
                if (user) {
                  setCurrentTab('profile');
                } else {
                  handleRequestLogin();
                }
              }}
              onOpenFavorites={() => {
                if (user) {
                  setShowFavoritesModal(true);
                } else {
                  handleRequestLogin();
                }
              }}
              onRequestLogin={handleRequestLogin}
            />
          </View>

          {/* Pestaña CATÁLOGO (Montado para preservar posición de scroll y filtros activos) */}
          <View style={{ flex: 1, display: currentTab === 'catalog' ? 'flex' : 'none' }}>
            <CatalogScreen
              displayName={displayName}
              categoryFilter={catalogCategoryFilter}
              onClearCategoryFilter={() => setCatalogCategoryFilter(undefined)}
              onOpenProfile={() => {
                if (user) {
                  setCurrentTab('profile');
                } else {
                  handleRequestLogin();
                }
              }}
              onSelectModel={(model) => handleSelectModel(model, false)}
              onRequestLogin={handleRequestLogin}
            />
          </View>

          {/* Pestaña PAQUETES */}
          <View style={{ flex: 1, display: currentTab === 'packages' ? 'flex' : 'none' }}>
            <PackagesScreen
              userId={user?.id}
              userDisplayName={profile?.display_name || user?.email?.split('@')[0]}
              initialTab={packagesSubTab}
              onSelectModel={(model) => handleSelectModel(model, false)}
              onRequestLogin={handleRequestLogin}
              onOpenProfile={() => {
                if (user) {
                  setCurrentTab('profile');
                } else {
                  handleRequestLogin();
                }
              }}
            />
          </View>

          {/* Pestaña PERFIL */}
          <View style={{ flex: 1, display: currentTab === 'profile' ? 'flex' : 'none' }}>
            {user ? (
              <ProfileScreen
                onBackToTelemetry={() => setCurrentTab('catalog')}
                onOpenPackagesTab={(subTab) => handleOpenPackagesTab(subTab || 'mine')}
                onSelectModel={(model, autoScroll = false) => handleSelectModel(model, autoScroll)}
                onRequestLogin={handleRequestLogin}
              />
            ) : null}
          </View>
        </View>
      </View>

      {/* Modal Global de Favoritos */}
      <FavoriteVehiclesModal
        visible={showFavoritesModal}
        userId={user?.id}
        onClose={() => setShowFavoritesModal(false)}
        onSelectModel={(model) => handleSelectModel(model, false)}
      />

      {/* Barra de Navegación Inferior Fija (Visibles si no estamos en detalle) */}
      {!isDetailView && (
        <BottomNavBar
          activeTab={currentTab}
          onSelectTab={handleSelectTab}
        />
      )}
    </View>
  );
}

export default function App() {
  const [fontsLoaded, fontError] = useFonts({
    Poppins_300Light,
    Poppins_400Regular,
    Poppins_500Medium,
    Poppins_600SemiBold,
    Poppins_700Bold,
    Poppins_800ExtraBold,
    Poppins_900Black,
  });

  const [fontTimeout, setFontTimeout] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setFontTimeout(true);
    }, 3000);
    return () => clearTimeout(timer);
  }, []);

  if (!fontsLoaded && !fontError && !fontTimeout) {
    return (
      <View className="flex-1 bg-[#000000] items-center justify-center">
        <ActivityIndicator size="large" color="#E6192E" />
      </View>
    );
  }

  return (
    <AlertProvider><AuthProvider>
      <MainApp />
    </AuthProvider></AlertProvider>
  );
}
