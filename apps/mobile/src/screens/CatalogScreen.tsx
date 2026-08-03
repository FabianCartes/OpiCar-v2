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
} from 'react-native';
import { vehicleService } from '../services/vehicleService';
import { GroupedVehicleModel } from '../types/vehicle';
import { VehicleCard } from '../components/VehicleCard';

interface CatalogScreenProps {
  onSelectModel: (groupedModel: GroupedVehicleModel) => void;
  onOpenProfile: () => void;
  displayName?: string | null;
}

export const CatalogScreen: React.FC<CatalogScreenProps> = ({
  onSelectModel,
  onOpenProfile,
  displayName,
}) => {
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

  // Cargar marcas populares
  useEffect(() => {
    vehicleService.getPopularBrands().then(setBrandsList);
  }, []);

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
    <View className="flex-1 bg-[#000000] pt-12 px-4">
      {/* Top Header */}
      <View className="flex-row justify-between items-center mb-4">
        <View>
          <Text className="text-2xl font-black font-mono text-[#E85002] tracking-widest uppercase">
            OPICAR
          </Text>
          <Text className="text-[10px] font-mono text-[#A7A7A7] uppercase tracking-wider">
            CATÁLOGO MODELO POR MODELO
          </Text>
        </View>

        <TouchableOpacity
          onPress={onOpenProfile}
          className="bg-[#333333] border border-[#333333] active:border-[#E85002] px-3 py-1.5 rounded-full flex-row items-center space-x-2"
        >
          <View className="w-2 h-2 rounded-full bg-[#E85002]" />
          <Text className="text-xs font-mono text-[#F9F9F9] font-bold">
            {displayName ? displayName.split(' ')[0] : 'PERFIL'}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Buscador Input */}
      <View className="mb-3">
        <View className="bg-[#333333]/80 border border-[#333333] focus:border-[#E85002] rounded-2xl px-4 py-2.5 flex-row items-center space-x-2">
          <Text className="text-[#A7A7A7]">🔍</Text>
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Buscar por marca o modelo (ej: Yaris, RAV4, Impreza)..."
            placeholderTextColor="#646464"
            className="flex-1 text-[#F9F9F9] font-sans text-sm p-0"
          />
          {search ? (
            <TouchableOpacity onPress={() => setSearch('')}>
              <Text className="text-[#A7A7A7] font-bold text-xs">✕</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      </View>

      {/* Selector de Marcas */}
      <View className="mb-4">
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
                onPress={() => setSelectedBrand(brand)}
                className={`px-3.5 py-1.5 rounded-xl border mr-1.5 ${
                  isSelected
                    ? 'bg-[#E85002] border-[#E85002]'
                    : 'bg-[#333333]/60 border-[#333333]'
                }`}
              >
                <Text
                  className={`text-xs font-mono font-bold uppercase ${
                    isSelected ? 'text-white' : 'text-[#A7A7A7]'
                  }`}
                >
                  {brand}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {/* Indicador de Total de Resultados */}
      <View className="flex-row justify-between items-center mb-3 px-1">
        <Text className="text-xs font-mono text-[#A7A7A7] uppercase">
          {loading ? 'BUSCANDO...' : `${totalCount.toLocaleString()} MODELOS ÚNICOS`}
        </Text>
        {selectedFuel !== 'Todos' || selectedBrand !== 'Todas' ? (
          <TouchableOpacity
            onPress={() => {
              setSelectedBrand('Todas');
              setSelectedFuel('Todos');
              setSearch('');
            }}
          >
            <Text className="text-xs font-mono text-[#E85002] underline">
              Limpiar filtros
            </Text>
          </TouchableOpacity>
        ) : null}
      </View>

      {/* Lista de Modelos */}
      {loading && page === 1 ? (
        <View className="flex-1 items-center justify-center py-20">
          <ActivityIndicator size="large" color="#E85002" />
          <Text className="text-xs font-mono text-[#A7A7A7] mt-3">
            Cargando modelos...
          </Text>
        </View>
      ) : models.length === 0 ? (
        <View className="flex-1 items-center justify-center py-16 bg-[#333333]/30 rounded-2xl border border-[#333333] p-6">
          <Text className="text-4xl mb-3">🚗</Text>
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
            className="bg-[#E85002] active:bg-[#C1121F] px-5 py-2.5 rounded-xl border border-[#E85002]"
          >
            <Text className="text-white font-mono text-xs font-bold uppercase">
              🔄 REINTENTAR / VER MODELOS ÚNICOS
            </Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          data={models}
          keyExtractor={(item, index) => `${item.brand}-${item.model}-${index}`}
          renderItem={({ item }) => (
            <VehicleCard groupedModel={item} onPress={onSelectModel} />
          )}
          onEndReached={handleLoadMore}
          onEndReachedThreshold={0.4}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={handleRefresh}
              tintColor="#E85002"
              colors={['#E85002']}
            />
          }
          ListFooterComponent={
            loadingMore ? (
              <View className="py-4 items-center">
                <ActivityIndicator size="small" color="#E85002" />
              </View>
            ) : null
          }
          contentContainerStyle={{ paddingBottom: 40 }}
        />
      )}
    </View>
  );
};
