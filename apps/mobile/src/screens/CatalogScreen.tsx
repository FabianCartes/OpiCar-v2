import React, { useEffect, useState, useCallback, useRef } from 'react';
import {
  View,
  Text,
  TextInput,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  ScrollView,
  RefreshControl,
  Image,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useAuth } from '../contexts/AuthContext';
import { vehicleService } from '../services/vehicleService';
import { favoriteService } from '../services/favoriteService';
import { GroupedVehicleModel } from '../types/vehicle';
import { VehicleCard } from '../components/VehicleCard';
import { PackagesExplorerModal } from '../components/PackagesExplorerModal';

interface CatalogScreenProps {
  onSelectModel: (groupedModel: GroupedVehicleModel) => void;
  onOpenProfile: () => void;
  displayName?: string | null;
  onRequestLogin?: () => void;
}

export const CatalogScreen: React.FC<CatalogScreenProps> = ({
  onSelectModel,
  onOpenProfile,
  displayName,
  onRequestLogin,
}) => {
  const { user, profile } = useAuth();
  const [favoriteKeys, setFavoriteKeys] = useState<Set<string>>(new Set());
  const [showPackagesModal, setShowPackagesModal] = useState<boolean>(false);
  const [models, setModels] = useState<GroupedVehicleModel[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadingMore, setLoadingMore] = useState<boolean>(false);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [page, setPage] = useState<number>(1);
  const [hasMore, setHasMore] = useState<boolean>(true);
  const [totalCount, setTotalCount] = useState<number>(0);

  // Filtros
  const [search, setSearch] = useState<string>('');
  const [selectedBrand, setSelectedBrand] = useState<string>('Todas');
  const [selectedFuel, setSelectedFuel] = useState<string>('Todos');
  const [brandsList, setBrandsList] = useState<string[]>([]);

  const isFetchingRef = useRef<boolean>(false);

  // Cargar marcas populares y favoritos
  useEffect(() => {
    vehicleService.getPopularBrands().then(setBrandsList);
    if (user?.id) {
      favoriteService.getFavoriteKeys(user.id).then(setFavoriteKeys);
    }
  }, [user?.id]);

  const handleToggleFavorite = async (gm: GroupedVehicleModel) => {
    if (!user) {
      if (onRequestLogin) onRequestLogin();
      return;
    }

    const key = `${gm.brand.trim().toUpperCase()}::${gm.model.trim().toUpperCase()}`;
    const currentlyFav = favoriteKeys.has(key);

    // Optimista
    setFavoriteKeys((prev) => {
      const next = new Set(prev);
      if (currentlyFav) next.delete(key);
      else next.add(key);
      return next;
    });

    await favoriteService.toggleFavorite(user.id, gm.brand, gm.model);
  };

  // Función principal para cargar modelos agrupados
  const fetchGroupedModels = useCallback(
    async (
      currentPage: number,
      currentSearch: string,
      currentBrand: string,
      currentFuel: string,
      isRefresh: boolean = false
    ) => {
      if (isFetchingRef.current && !isRefresh) return;
      isFetchingRef.current = true;

      if (isRefresh) {
        setRefreshing(true);
      } else if (currentPage === 1) {
        setLoading(true);
      } else {
        setLoadingMore(true);
      }

      const res = await vehicleService.getGroupedVehicles({
        search: currentSearch,
        brand: currentBrand,
        fuelType: currentFuel,
        page: currentPage,
        limit: 20,
      });

      if (isRefresh || currentPage === 1) {
        setModels(res.groupedModels);
      } else {
        setModels((prev) => {
          const map = new Map<string, GroupedVehicleModel>();
          prev.forEach((m) => map.set(`${m.brand}::${m.model}`, m));
          res.groupedModels.forEach((m) => map.set(`${m.brand}::${m.model}`, m));
          return Array.from(map.values());
        });
      }

      setTotalCount(res.totalModels);
      setHasMore(res.hasMore);
      setLoading(false);
      setLoadingMore(false);
      setRefreshing(false);
      isFetchingRef.current = false;
    },
    []
  );

  // Trigger de búsqueda al cambiar filtros
  useEffect(() => {
    setPage(1);
    const timeoutId = setTimeout(() => {
      fetchGroupedModels(1, search, selectedBrand, selectedFuel);
    }, 400);

    return () => clearTimeout(timeoutId);
  }, [search, selectedBrand, selectedFuel, fetchGroupedModels]);

  // Cargar siguiente página
  const handleLoadMore = () => {
    if (!loadingMore && hasMore && !loading && !isFetchingRef.current) {
      const nextPage = page + 1;
      setPage(nextPage);
      fetchGroupedModels(nextPage, search, selectedBrand, selectedFuel);
    }
  };

  const handleRefresh = () => {
    setPage(1);
    fetchGroupedModels(1, search, selectedBrand, selectedFuel, true);
  };

  return (
    <View className="flex-1 bg-[#000000]">
      {/* Top Header Barra Superior Negra Sólida */}
      <View className="bg-[#000000] pt-12 pb-3 px-4 border-b border-[#262626] flex-row justify-between items-center z-10">
        <TouchableOpacity
          onPress={() => {
            setSelectedBrand('Todas');
            setSelectedFuel('Todos');
            setSearch('');
          }}
          className="flex-row items-center space-x-2 active:opacity-70"
        >
          <Image
            source={require('../../assets/logo1.png')}
            style={{ width: 26, height: 26 }}
            resizeMode="contain"
            className="mr-2"
          />
          <View className="flex-row items-center">
            <Text className="text-xl font-bold font-sans text-[#F9F9F9] tracking-tight">Opi</Text>
            <Text className="text-xl font-bold font-sans text-[#C1121F] tracking-tight">Car</Text>
          </View>
        </TouchableOpacity>

        <View className="flex-row items-center space-x-2">
          <TouchableOpacity
            onPress={() => setShowPackagesModal(true)}
            className="bg-[#141414] border border-[#262626] active:border-[#C1121F] px-2.5 py-1.5 rounded-xl flex-row items-center space-x-1"
          >
            <Ionicons name="cube-outline" size={14} color="#C1121F" style={{ marginRight: 3 }} />
            <Text className="text-xs font-sans font-bold text-[#F9F9F9]">Paquetes</Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={onOpenProfile}
            className="bg-[#141414] border border-[#262626] active:border-[#C1121F] w-9 h-9 rounded-xl items-center justify-center ml-1"
          >
            <Text className="text-sm font-sans font-bold text-[#F9F9F9]">
              {displayName ? displayName.trim().charAt(0).toUpperCase() : 'T'}
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      <LinearGradient
        colors={['#2A2A2A', '#121212', '#050505']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{ flex: 1 }}
      >
        <View className="flex-1 pt-4 px-4">

        {/* Buscador Input */}
        <View className="mb-3">
          <View className="bg-[#141414] border border-[#262626] focus:border-[#C1121F] rounded-2xl px-4 py-2.5 flex-row items-center">
            <Ionicons name="search-outline" size={18} color="#646464" style={{ marginRight: 10 }} />
            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder="Buscar por marca o modelo"
              placeholderTextColor="#525252"
              className="flex-1 text-[#F9F9F9] font-sans text-sm p-0"
            />
            {search ? (
              <TouchableOpacity onPress={() => setSearch('')}>
                <Ionicons name="close-circle" size={16} color="#646464" />
              </TouchableOpacity>
            ) : null}
          </View>
        </View>

        {/* Selector de Marcas */}
        <View className="mb-2">
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            className="flex-row space-x-2 py-1"
          >
            {['Todas', ...brandsList].map((brand) => {
              const isSelected = selectedBrand === brand;
              return (
                <TouchableOpacity
                  key={brand}
                  onPress={() => {
                    setSearch('');
                    setSelectedBrand(brand);
                  }}
                  className={`px-4 py-1.5 rounded-full border mr-2 ${
                    isSelected
                      ? 'bg-[#C1121F] border-[#C1121F]'
                      : 'bg-[#141414] border-[#262626]'
                  }`}
                >
                  <Text
                    className={`text-xs font-sans font-medium ${
                      isSelected ? 'text-white font-bold' : 'text-[#A7A7A7]'
                    }`}
                  >
                    {brand}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>

        {/* Subtítulo de Contador de modelos */}
        <View className="flex-row justify-between items-center mb-3">
          <Text className="text-xs font-sans text-[#A7A7A7] font-medium">
            {totalCount ? `${totalCount} modelos únicos` : 'Cargando modelos...'}
          </Text>
          {selectedFuel !== 'Todos' || selectedBrand !== 'Todas' ? (
            <TouchableOpacity
              onPress={() => {
                setSelectedBrand('Todas');
                setSelectedFuel('Todos');
                setSearch('');
              }}
            >
              <Text className="text-xs font-mono text-[#C1121F] underline">
                Limpiar filtros
              </Text>
            </TouchableOpacity>
          ) : null}
        </View>

        {/* Lista de Modelos */}
        {loading && page === 1 ? (
          <View className="flex-1 items-center justify-center py-20">
            <ActivityIndicator size="large" color="#C1121F" />
            <Text className="text-xs font-mono text-[#A7A7A7] mt-3">
              Cargando modelos...
            </Text>
          </View>
        ) : models.length === 0 ? (
          <View className="flex-1 items-center justify-center py-16 bg-[#141414]/60 rounded-2xl border border-[#262626] p-6">
            <Ionicons name="car-outline" size={48} color="#C1121F" style={{ marginBottom: 12 }} />
            <Text className="text-base font-bold text-[#F9F9F9] font-mono mb-2 text-center">
              {search.trim() || selectedBrand !== 'Todas' || selectedFuel !== 'Todos'
                ? 'NO SE ENCONTRARON MODELOS'
                : 'CARGANDO CATÁLOGO'}
            </Text>
            <Text className="text-xs text-[#A7A7A7] font-mono text-center mb-5">
              {search.trim() || selectedBrand !== 'Todas' || selectedFuel !== 'Todos'
                ? 'Intenta cambiar los términos de búsqueda o selecciona otra marca.'
                : 'Presiona el botón para actualizar la conexión con Supabase.'}
            </Text>

            <TouchableOpacity
              onPress={() => {
                setSelectedBrand('Todas');
                setSelectedFuel('Todos');
                setSearch('');
                setPage(1);
                fetchGroupedModels(1, '', 'Todas', 'Todos', true);
              }}
              className="bg-[#C1121F] active:bg-[#9E0D1B] px-5 py-2.5 rounded-xl border border-[#C1121F] flex-row items-center space-x-2"
            >
              <Ionicons name="refresh-outline" size={14} color="#FFFFFF" />
              <Text className="text-white font-mono text-xs font-bold uppercase">
                REINTENTAR / VER MODELOS ÚNICOS
              </Text>
            </TouchableOpacity>
          </View>
        ) : (
          <FlatList
            data={models}
            keyExtractor={(item, index) => `${item.brand}-${item.model}-${index}`}
            renderItem={({ item }) => {
              const key = `${item.brand.trim().toUpperCase()}::${item.model.trim().toUpperCase()}`;
              return (
                <VehicleCard
                  groupedModel={item}
                  onPress={onSelectModel}
                  isFavorite={favoriteKeys.has(key)}
                  onToggleFavorite={handleToggleFavorite}
                />
              );
            }}
            onEndReached={handleLoadMore}
            onEndReachedThreshold={0.4}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={handleRefresh}
                tintColor="#C1121F"
                colors={['#C1121F']}
              />
            }
            ListFooterComponent={
              loadingMore ? (
                <View className="py-4 items-center">
                  <ActivityIndicator size="small" color="#C1121F" />
                </View>
              ) : null
            }
            contentContainerStyle={{ paddingBottom: 40 }}
          />
        )}
      </View>
    </LinearGradient>

    {/* Modal Explorador de Paquetes de Autos */}
    <PackagesExplorerModal
      visible={showPackagesModal}
      userId={user?.id}
      authorName={profile?.display_name || user?.email?.split('@')[0]}
      onClose={() => setShowPackagesModal(false)}
      onSelectModel={onSelectModel}
      onRequestLogin={onRequestLogin}
    />
  </View>
);
};
