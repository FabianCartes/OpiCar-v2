import './global.css';
import React, { useState, useEffect } from 'react';
import { StatusBar } from 'expo-status-bar';
import { View, ActivityIndicator, BackHandler } from 'react-native';
import { AuthProvider, useAuth } from './src/contexts/AuthContext';
import { AuthScreen } from './src/screens/AuthScreen';
import { ProfileScreen } from './src/screens/ProfileScreen';
import { CatalogScreen } from './src/screens/CatalogScreen';
import { VehicleDetailScreen } from './src/screens/VehicleDetailScreen';
import { GroupedVehicleModel } from './src/types/vehicle';

function MainApp() {
  const { user, profile, loading: authLoading } = useAuth();
  const [currentView, setCurrentView] = useState<'catalog' | 'detail' | 'profile' | 'auth'>('catalog');
  const [selectedModel, setSelectedModel] = useState<GroupedVehicleModel | null>(null);
  const [autoScrollToReview, setAutoScrollToReview] = useState<boolean>(false);

  // Escuchar cuando el usuario se autentica para llevarlo automáticamente al catálogo
  useEffect(() => {
    if (user && currentView === 'auth') {
      setCurrentView('catalog');
    }
  }, [user, currentView]);

  // Escuchar el botón nativo de atrás de Android (gestos y hardware back button)
  useEffect(() => {
    const onBackPress = () => {
      if (currentView === 'detail' || currentView === 'profile' || currentView === 'auth') {
        setCurrentView('catalog');
        return true; // Intercepta el botón y vuelve al catálogo sin salir de la app
      }
      return false; // En el catálogo principal, permite la salida estándar
    };

    const subscription = BackHandler.addEventListener('hardwareBackPress', onBackPress);
    return () => subscription.remove();
  }, [currentView]);

  if (authLoading) {
    return (
      <View className="flex-1 bg-[#000000] items-center justify-center">
        <ActivityIndicator size="large" color="#C1121F" />
      </View>
    );
  }

  // Si el usuario presiona iniciar sesión o quiere ir a su perfil no estando autenticado
  if (currentView === 'auth' || (currentView === 'profile' && !user)) {
    return <AuthScreen />;
  }

  return (
    <View className="flex-1 bg-[#000000]">
      <StatusBar style="light" />

      {/* Vista de Catálogo (Mantenida montada para preservar filtros, marca seleccionada y posición de scroll) */}
      <View style={{ flex: 1, display: currentView === 'catalog' ? 'flex' : 'none' }}>
        <CatalogScreen
          displayName={user ? (profile?.display_name || user.email) : 'Invitado'}
          onOpenProfile={() => {
            if (user) {
              setCurrentView('profile');
            } else {
              setCurrentView('auth');
            }
          }}
          onSelectModel={(model) => {
            setSelectedModel(model);
            setAutoScrollToReview(false);
            setCurrentView('detail');
          }}
          onRequestLogin={() => setCurrentView('auth')}
        />
      </View>

      {/* Vista de Ficha de Detalle de Modelo */}
      {currentView === 'detail' && selectedModel ? (
        <VehicleDetailScreen
          groupedModel={selectedModel}
          onBack={() => setCurrentView('catalog')}
          onRequestLogin={() => setCurrentView('auth')}
          autoScrollToUserReview={autoScrollToReview}
        />
      ) : null}

      {/* Vista de Perfil de Usuario */}
      {currentView === 'profile' && user ? (
        <ProfileScreen
          onBackToTelemetry={() => setCurrentView('catalog')}
          onSelectModel={(model) => {
            setSelectedModel(model);
            setAutoScrollToReview(true);
            setCurrentView('detail');
          }}
          onRequestLogin={() => setCurrentView('auth')}
        />
      ) : null}
    </View>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <MainApp />
    </AuthProvider>
  );
}
