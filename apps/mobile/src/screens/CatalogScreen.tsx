import { ServiceErrorNotice } from '../components/ServiceErrorNotice';
import { errorMessage } from '../lib/serviceErrors';
import { onDataChange } from '../lib/dataEvents';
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
  Animated,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useAuth } from '../contexts/AuthContext';
import { vehicleService } from '../services/vehicleService';
import { favoriteService } from '../services/favoriteService';
import { GroupedVehicleModel } from '../types/vehicle';
import { toTitleCase } from '../utils/formatters';
import { VehicleCard } from '../components/VehicleCard';
import { AdvancedFilterModal, AdvancedFilterState } from '../components/AdvancedFilterModal';
import { OpiCarLoader } from '../components/OpiCarLoader';

interface CatalogScreenProps {
  onSelectModel: (groupedModel: GroupedVehicleModel) => void;
  onOpenProfile: () => void;
  displayName?: string | null;
  onRequestLogin?: () => void;
  categoryFilter?: string;
  onClearCategoryFilter?: () => void;
}

const DEFAULT_FILTERS: AdvancedFilterState = {
  brands: [],
  fuelTypes: [],
  transmissions: [],
  drivetrains: [],
  vehicleTypes: [],
  minCc: '',
  maxCc: '',
  minPermit: '',
  maxPermit: '',
};

interface AnimatedCardWrapperProps {
  index: number;
  children: React.ReactNode;
}

const AnimatedCardWrapper: React.FC<AnimatedCardWrapperProps> = ({ index, children }) => {
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(18)).current;

  useEffect(() => {
    const delay = Math.min(index * 45, 250);

    const timer = setTimeout(() => {
      Animated.parallel([
        Animated.timing(fadeAnim, {
          toValue: 1,
          duration: 280,
          useNativeDriver: true,
        }),
        Animated.timing(slideAnim, {
          toValue: 0,
          duration: 280,
          useNativeDriver: true,
        }),
      ]).start();
    }, delay);

    return () => clearTimeout(timer);
  }, [fadeAnim, slideAnim, index]);

  return (
    <Animated.View
      style={{
        opacity: fadeAnim,
        transform: [{ translateY: slideAnim }],
      }}
    >
      {children}
    </Animated.View>
  );
};

export const CatalogScreen: React.FC<CatalogScreenProps> = ({
  onSelectModel,
  onOpenProfile,
  displayName,
  onRequestLogin,
  categoryFilter,
  onClearCategoryFilter,
}) => {
  const { user, profile } = useAuth();
  const [favoriteKeys, setFavoriteKeys] = useState<Set<string>>(new Set());
  const [showAdvancedFilterModal, setShowAdvancedFilterModal] = useState<boolean>(false);
  const [serviceError, setServiceError] = useState('');
  const [models, setModels] = useState<GroupedVehicleModel[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadingMore, setLoadingMore] = useState<boolean>(false);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [page, setPage] = useState<number>(1);
  const [hasMore, setHasMore] = useState<boolean>(true);
  const [totalCount, setTotalCount] = useState<number>(0);

  // Valor animado nativo para la posición del scroll
  const scrollY = useRef(new Animated.Value(0)).current;

  // Búsqueda por texto y Filtros Avanzados (Persistidos en estado local para no perderlos al volver de un detalle)
  const [search, setSearch] = useState<string>('');
  const [debouncedSearch, setDebouncedSearch] = useState<string>('');
  const [advancedFilters, setAdvancedFilters] = useState<AdvancedFilterState>(DEFAULT_FILTERS);
  const [brandsList, setBrandsList] = useState<string[]>([]);

  const isFetchingRef = useRef<boolean>(false);
  const currentRequestIdRef = useRef<number>(0);
  const categoryFilterHandledRef = useRef<string | undefined>(undefined);

  // Debounce de 300ms para evitar ráfaga de peticiones y bloqueos al escribir en la búsqueda
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  // Cargar lista de marcas populares (15) para las píldoras de filtro rápido
  useEffect(() => {
    vehicleService.getPopularBrands().then((list) => {
      setBrandsList(list);
    }).catch(err => setServiceError(errorMessage(err, 'No se pudieron cargar las marcas.')));
  }, []);

  // Cargar llaves de favoritos del usuario
  const loadFavorites = useCallback(async () => {
    if (user) {
      try {
        const keys = await favoriteService.getFavoriteKeys(user.id);
        setFavoriteKeys(keys);
      } catch (err) { setServiceError(errorMessage(err, 'No se pudieron cargar tus favoritos.')); }
    } else {
      setFavoriteKeys(new Set());
    }
  }, [user]);

  useEffect(() => {
    loadFavorites();
  }, [loadFavorites]);

  // Sincronizar filtro de categoría proveniente del Home solo cuando cambia explícitamente desde fuera
  useEffect(() => {
    if (categoryFilter && categoryFilter !== 'Todas' && categoryFilter !== 'Todos') {
      if (categoryFilterHandledRef.current !== categoryFilter) {
        categoryFilterHandledRef.current = categoryFilter;
        setAdvancedFilters((prev) => ({ ...prev, vehicleTypes: [categoryFilter] }));
      }
    } else {
      categoryFilterHandledRef.current = undefined;
    }
  }, [categoryFilter]);

  // Función principal para cargar modelos agrupados con múltiples filtros en conjunto
  const fetchGroupedModels = useCallback(
    async (
      pageNum: number,
      searchQuery: string,
      filterState: AdvancedFilterState,
      isRefresh = false
    ) => {
      if (isFetchingRef.current && !isRefresh) return;
      const thisRequestId = ++currentRequestIdRef.current;
      isFetchingRef.current = true;

      if (pageNum === 1) {
        setLoading(true);
      } else {
        setLoadingMore(true);
      }

      try {
        setServiceError('');
        const res = await vehicleService.getGroupedVehicles({
          search: searchQuery,
          brands: filterState.brands,
          fuelTypes: filterState.fuelTypes,
          transmissions: filterState.transmissions,
          drivetrains: filterState.drivetrains,
          vehicleTypes: filterState.vehicleTypes,
          minCc: filterState.minCc ? parseInt(filterState.minCc, 10) : undefined,
          maxCc: filterState.maxCc ? parseInt(filterState.maxCc, 10) : undefined,
          minPermit: filterState.minPermit ? parseInt(filterState.minPermit, 10) : undefined,
          maxPermit: filterState.maxPermit ? parseInt(filterState.maxPermit, 10) : undefined,
          page: pageNum,
          limit: 12,
        });

        // Prevenir condición de carrera: Descartar si una búsqueda más reciente fue iniciada mientras se ejecutaba esta
        if (thisRequestId !== currentRequestIdRef.current) {
          return;
        }

        let filteredList = res.groupedModels;

        if (isRefresh || pageNum === 1) {
          setModels(filteredList);
        } else {
          setModels((prev) => [...prev, ...filteredList]);
        }

        setHasMore(res.hasMore);
        setTotalCount(res.totalModels);
      } catch (err) {
        if (thisRequestId === currentRequestIdRef.current) {
          setServiceError(errorMessage(err, 'No se pudo cargar el catálogo.'));
          setPage(previous => pageNum > 1 ? pageNum - 1 : previous);
        }
      } finally {
        if (thisRequestId === currentRequestIdRef.current) {
          setLoading(false);
          setLoadingMore(false);
          setRefreshing(false);
          isFetchingRef.current = false;
        }
      }
    },
    []
  );

  // Efecto cuando cambia la búsqueda (debounced) o cualquiera de los filtros avanzados
  useEffect(() => {
    setLoading(true);
    setPage(1);
    fetchGroupedModels(1, debouncedSearch, advancedFilters, true);
  }, [debouncedSearch, advancedFilters, fetchGroupedModels]);

  useEffect(() => onDataChange(event => {
    if (event.entity === 'reviews') { setPage(1); void fetchGroupedModels(1, debouncedSearch, advancedFilters, true); }
    if (event.entity === 'favorites') void loadFavorites();
  }), [fetchGroupedModels, debouncedSearch, advancedFilters, loadFavorites]);

  // Cargar siguiente página
  const handleLoadMore = () => {
    if (!loadingMore && hasMore && !isFetchingRef.current && !loading) {
      const nextPage = page + 1;
      setPage(nextPage);
      fetchGroupedModels(nextPage, debouncedSearch, advancedFilters, false);
    }
  };

  const handleRefresh = () => {
    setRefreshing(true);
    setPage(1);
    fetchGroupedModels(1, debouncedSearch, advancedFilters, true);
    loadFavorites();
  };

  const handleToggleFavorite = async (model: GroupedVehicleModel) => {
    if (!user) {
      if (onRequestLogin) onRequestLogin();
      return;
    }

    const key = `${model.brand.trim().toUpperCase()}::${model.model.trim().toUpperCase()}`;
    const currentlyFav = favoriteKeys.has(key);

    setFavoriteKeys((prev) => {
      const next = new Set(prev);
      if (currentlyFav) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });

    try {
      const result = await favoriteService.toggleFavorite(user.id, model.brand, model.model);
      setFavoriteKeys(previous => { const next = new Set(previous); if (result.isFavorite) next.add(key); else next.delete(key); return next; });
    } catch (err) {
      setServiceError(errorMessage(err, 'No se pudo guardar el favorito.'));
      setFavoriteKeys((prev) => {
        const next = new Set(prev);
        if (currentlyFav) {
          next.add(key);
        } else {
          next.delete(key);
        }
        return next;
      });
    }
  };

  const countActiveFilters = () => {
    let count = 0;
    count += advancedFilters.brands.length;
    count += advancedFilters.fuelTypes.length;
    count += advancedFilters.transmissions.length;
    count += advancedFilters.drivetrains.length;
    count += advancedFilters.vehicleTypes.length;
    if (advancedFilters.minCc || advancedFilters.maxCc) count++;
    if (advancedFilters.minPermit || advancedFilters.maxPermit) count++;
    return count;
  };

  const activeFilterCount = countActiveFilters();

  const toggleBrandFilter = (brandName: string) => {
    if (brandName === 'Todas') {
      setAdvancedFilters((prev) => ({ ...prev, brands: [] }));
      return;
    }
    const upper = brandName.toUpperCase();
    const exists = advancedFilters.brands.some((b) => b.toUpperCase() === upper);
    if (exists) {
      setAdvancedFilters((prev) => ({
        ...prev,
        brands: prev.brands.filter((b) => b.toUpperCase() !== upper),
      }));
    } else {
      setAdvancedFilters((prev) => ({
        ...prev,
        brands: [...prev.brands, brandName],
      }));
    }
  };

  return (
    <View className="flex-1 bg-[#000000]">
      <ServiceErrorNotice message={serviceError} onRetry={handleRefresh} />
      <LinearGradient
        colors={['#121212', '#080808', '#000000']}
        start={{ x: 0, y: 0 }}
        end={{ x: 0, y: 1 }}
        style={{ flex: 1 }}
      >
        <View className="flex-1 pt-12 px-4">

          {/* Buscador Input y Botón Filtros Avanzados */}
          <View className="mb-4 flex-row items-center space-x-3.5">
            <View className="flex-1 bg-[#141414] border border-[#2B2B2B] focus:border-[#E6192E] rounded-2xl px-4.5 py-3.5 flex-row items-center shadow-lg">
              <Ionicons name="search-outline" size={22} color="#8A8A8A" style={{ marginLeft: 6, marginRight: 12 }} />
              <TextInput
                value={search}
                onChangeText={setSearch}
                placeholder="Buscar por marca o modelo..."
                placeholderTextColor="#646464"
                className="flex-1 text-[#F9F9F9] font-sans text-base p-0 font-medium"
              />
              {search ? (
                <TouchableOpacity accessibilityLabel="Limpiar búsqueda" accessibilityRole="button" onPress={() => setSearch('')}>
                  <Ionicons name="close-circle" size={18} color="#8A8A8A" />
                </TouchableOpacity>
              ) : null}
            </View>

            <TouchableOpacity accessibilityRole="button"
              onPress={() => setShowAdvancedFilterModal(true)}
              className="bg-[#141414] border border-[#2B2B2B] rounded-2xl items-center justify-center shadow-lg relative"
              style={{ width: 52, height: 52, marginLeft: 6 }}
            >
              <Ionicons name="options-outline" size={22} color="#F9F9F9" />
              {activeFilterCount > 0 ? (
                <View className="absolute -top-1 -right-1 bg-[#E6192E] w-5 h-5 rounded-full items-center justify-center border border-[#141414]">
                  <Text className="text-[10px] font-bold text-white">
                    {activeFilterCount}
                  </Text>
                </View>
              ) : null}
            </TouchableOpacity>
          </View>

          {/* Chips de Filtros Activos con eliminación rápida (Formato Píldora Amplia de 36px) */}
          {activeFilterCount > 0 ? (
            <View className="mb-3.5 min-h-[42px] justify-center">
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ alignItems: 'center' }}
                style={{ flexGrow: 0 }}
              >
                {/* Marcas seleccionadas */}
                {advancedFilters.brands.map((b) => (
                  <View
                    key={`chip-b-${b}`}
                    style={{ height: 36 }}
                    className="bg-[#E6192E]/25 border border-[#E6192E] px-4 py-1 rounded-full flex-row items-center justify-center mr-2.5 shadow-sm"
                  >
                    <Text className="text-sm font-sans-bold text-[#F9F9F9] mr-2">
                      {`Marca: ${toTitleCase(b)}`}
                    </Text>
                    <TouchableOpacity accessibilityLabel="Quitar filtro" accessibilityRole="button" onPress={() => setAdvancedFilters(prev => ({ ...prev, brands: prev.brands.filter(i => i.toUpperCase() !== b.toUpperCase()) }))}>
                      <Ionicons name="close-circle" size={17} color="#E6192E" />
                    </TouchableOpacity>
                  </View>
                ))}

                {/* Tipos de vehículo seleccionados */}
                {advancedFilters.vehicleTypes.map((vt) => {
                  const val = (typeof vt === 'string' && vt.trim()) ? vt.trim() : (categoryFilter && categoryFilter.trim() ? categoryFilter.trim() : 'Hatchback');
                  const formatted = toTitleCase(val);
                  return (
                    <View
                      key={`chip-vt-${val}`}
                      style={{ height: 36 }}
                      className="bg-[#E6192E]/25 border border-[#E6192E] px-4 py-1 rounded-full flex-row items-center justify-center mr-2.5 shadow-sm"
                    >
                      <Text className="text-sm font-sans-bold text-[#F9F9F9] mr-2">
                        {`Tipo: ${formatted}`}
                      </Text>
                      <TouchableOpacity accessibilityLabel="Quitar filtro" accessibilityRole="button" onPress={() => {
                        setAdvancedFilters(prev => ({ ...prev, vehicleTypes: prev.vehicleTypes.filter(i => String(i).toUpperCase() !== String(val).toUpperCase()) }));
                        if (onClearCategoryFilter) onClearCategoryFilter();
                      }}>
                        <Ionicons name="close-circle" size={17} color="#E6192E" />
                      </TouchableOpacity>
                    </View>
                  );
                })}

                {/* Transmisiones seleccionadas */}
                {advancedFilters.transmissions.map((t) => (
                  <View
                    key={`chip-t-${t}`}
                    style={{ height: 36 }}
                    className="bg-[#E6192E]/25 border border-[#E6192E] px-4 py-1 rounded-full flex-row items-center justify-center mr-2.5 shadow-sm"
                  >
                    <Text className="text-sm font-sans-bold text-[#F9F9F9] mr-2">
                      {`Transmisión: ${t}`}
                    </Text>
                    <TouchableOpacity accessibilityLabel="Quitar filtro" accessibilityRole="button" onPress={() => setAdvancedFilters(prev => ({ ...prev, transmissions: prev.transmissions.filter(i => i.toUpperCase() !== t.toUpperCase()) }))}>
                      <Ionicons name="close-circle" size={17} color="#E6192E" />
                    </TouchableOpacity>
                  </View>
                ))}

                {/* Tracciones seleccionadas */}
                {advancedFilters.drivetrains.map((d) => (
                  <View
                    key={`chip-d-${d}`}
                    style={{ height: 36 }}
                    className="bg-[#E6192E]/25 border border-[#E6192E] px-4 py-1 rounded-full flex-row items-center justify-center mr-2.5 shadow-sm"
                  >
                    <Text className="text-sm font-sans-bold text-[#F9F9F9] mr-2">
                      {`Tracción: ${d}`}
                    </Text>
                    <TouchableOpacity accessibilityLabel="Quitar filtro" accessibilityRole="button" onPress={() => setAdvancedFilters(prev => ({ ...prev, drivetrains: prev.drivetrains.filter(i => i.toUpperCase() !== d.toUpperCase()) }))}>
                      <Ionicons name="close-circle" size={17} color="#E6192E" />
                    </TouchableOpacity>
                  </View>
                ))}

                {/* Combustibles seleccionados */}
                {advancedFilters.fuelTypes.map((f) => (
                  <View
                    key={`chip-f-${f}`}
                    style={{ height: 36 }}
                    className="bg-[#E6192E]/25 border border-[#E6192E] px-4 py-1 rounded-full flex-row items-center justify-center mr-2.5 shadow-sm"
                  >
                    <Text className="text-sm font-sans-bold text-[#F9F9F9] mr-2">
                      {`Combustible: ${f}`}
                    </Text>
                    <TouchableOpacity accessibilityLabel="Quitar filtro" accessibilityRole="button" onPress={() => setAdvancedFilters(prev => ({ ...prev, fuelTypes: prev.fuelTypes.filter(i => i.toUpperCase() !== f.toUpperCase()) }))}>
                      <Ionicons name="close-circle" size={17} color="#E6192E" />
                    </TouchableOpacity>
                  </View>
                ))}

                {/* Motor cc */}
                {(advancedFilters.minCc || advancedFilters.maxCc) ? (
                  <View
                    style={{ height: 36 }}
                    className="bg-[#E6192E]/25 border border-[#E6192E] px-4 py-1 rounded-full flex-row items-center justify-center mr-2.5 shadow-sm"
                  >
                    <Text className="text-sm font-sans-bold text-[#F9F9F9] mr-2">
                      {`Motor: ${advancedFilters.minCc || '0'}–${advancedFilters.maxCc || '∞'} cc`}
                    </Text>
                    <TouchableOpacity accessibilityLabel="Quitar filtro" accessibilityRole="button" onPress={() => setAdvancedFilters(prev => ({ ...prev, minCc: '', maxCc: '' }))}>
                      <Ionicons name="close-circle" size={17} color="#E6192E" />
                    </TouchableOpacity>
                  </View>
                ) : null}

                {/* Permiso CLP */}
                {(advancedFilters.minPermit || advancedFilters.maxPermit) ? (
                  <View
                    style={{ height: 36 }}
                    className="bg-[#E6192E]/25 border border-[#E6192E] px-4 py-1 rounded-full flex-row items-center justify-center mr-2.5 shadow-sm"
                  >
                    <Text className="text-sm font-sans font-extrabold text-white mr-2">
                      Permiso: ${advancedFilters.minPermit || '0'}–${advancedFilters.maxPermit || '∞'}
                    </Text>
                    <TouchableOpacity accessibilityLabel="Quitar filtro" accessibilityRole="button" onPress={() => setAdvancedFilters(prev => ({ ...prev, minPermit: '', maxPermit: '' }))}>
                      <Ionicons name="close-circle" size={17} color="#E6192E" />
                    </TouchableOpacity>
                  </View>
                ) : null}
              </ScrollView>
            </View>
          ) : null}

          {/* Selector de 15 Marcas Populares con Multiselección y Rojo Transparente */}
          <View className="mb-3 relative overflow-hidden rounded-2xl">
            {/* Máscara Izquierda */}
            <View pointerEvents="none" className="absolute top-0 bottom-0 left-0 w-6 z-20">
              <LinearGradient
                colors={['#121212', 'rgba(18, 18, 18, 0)']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={{ flex: 1 }}
              />
            </View>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              className="flex-row space-x-2 py-1 px-1"
            >
              {/* Opción "Todas" */}
              <TouchableOpacity accessibilityRole="button"
                onPress={() => toggleBrandFilter('Todas')}
                className={`px-5 py-2.5 rounded-2xl border mr-2.5 shadow-sm ${
                  advancedFilters.brands.length === 0
                    ? 'bg-[#E6192E]/30 border-[#E6192E]'
                    : 'bg-[#141414] border-[#2B2B2B]'
                }`}
              >
                <Text
                  className={`text-sm font-sans ${
                    advancedFilters.brands.length === 0 ? 'text-white font-extrabold' : 'text-[#A7A7A7]'
                  }`}
                >
                  Todas
                </Text>
              </TouchableOpacity>

              {/* 15 Marcas Populares */}
              {brandsList.map((brand) => {
                const isSelected = advancedFilters.brands.some((b) => b.toUpperCase() === brand.toUpperCase());
                const displayName = toTitleCase(brand);
                return (
                  <TouchableOpacity accessibilityRole="button"
                    key={brand}
                    onPress={() => toggleBrandFilter(brand)}
                    className={`px-5 py-2.5 rounded-2xl border mr-2.5 shadow-sm ${
                      isSelected
                        ? 'bg-[#E6192E]/30 border-[#E6192E]'
                        : 'bg-[#141414] border-[#2B2B2B]'
                    }`}
                  >
                    <Text
                      className={`text-sm font-sans ${
                        isSelected ? 'text-white font-extrabold' : 'text-[#A7A7A7]'
                      }`}
                    >
                      {displayName}
                    </Text>
                  </TouchableOpacity>
                );
              })}

              {/* Botón Ver Más Marcas (261 total) */}
              <TouchableOpacity accessibilityRole="button"
                onPress={() => setShowAdvancedFilterModal(true)}
                className="px-5 py-2.5 rounded-2xl border border-[#333333] bg-[#141414] mr-6 flex-row items-center"
              >
                <Text className="text-sm font-sans font-extrabold text-[#B0B0B0] mr-1.5">
                  Ver más (261)
                </Text>
                <Ionicons name="arrow-forward" size={14} color="#B0B0B0" />
              </TouchableOpacity>
            </ScrollView>

            {/* Máscara Derecha */}
            <View pointerEvents="none" className="absolute top-0 bottom-0 right-0 w-8 z-20">
              <LinearGradient
                colors={['rgba(18, 18, 18, 0)', '#080808']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={{ flex: 1 }}
              />
            </View>
          </View>

          {/* Botón de Limpiar Filtros cuando hay filtros activos */}
          {activeFilterCount > 0 || search.trim() !== '' ? (
            <View className="flex-row justify-end items-center mb-2">
              <TouchableOpacity accessibilityRole="button"
                onPress={() => {
                  setAdvancedFilters(DEFAULT_FILTERS);
                  setSearch('');
                  if (onClearCategoryFilter) onClearCategoryFilter();
                }}
              >
                <Text className="text-xs font-mono text-[#E6192E] underline font-bold">
                  Limpiar todos los filtros
                </Text>
              </TouchableOpacity>
            </View>
          ) : null}

          {/* Contenedor de Lista de Modelos */}
          <View className="flex-1">
            {loading && page === 1 ? (
              <OpiCarLoader message="Buscando y actualizando catálogo de vehículos..." />
            ) : models.length === 0 ? (
              <View className="flex-1 items-center justify-center py-16 bg-[#141414]/60 rounded-2xl border border-[#262626] p-6">
                <Ionicons name="car-outline" size={48} color="#E6192E" style={{ marginBottom: 12 }} />
                <Text className="text-base font-bold text-[#F9F9F9] font-mono mb-2 text-center">
                  NO SE ENCONTRARON MODELOS
                </Text>
                <Text className="text-xs text-[#A7A7A7] font-mono text-center mb-5">
                  Intenta cambiar o suavizar los filtros avanzados seleccionados.
                </Text>

                <TouchableOpacity accessibilityRole="button"
                  onPress={() => {
                    setAdvancedFilters(DEFAULT_FILTERS);
                    setSearch('');
                    if (onClearCategoryFilter) onClearCategoryFilter();
                    setPage(1);
                    fetchGroupedModels(1, '', DEFAULT_FILTERS, true);
                  }}
                  className="bg-[#E6192E] active:bg-[#B80F1E] px-5 py-2.5 rounded-xl border border-[#E6192E] flex-row items-center space-x-2"
                >
                  <Ionicons name="refresh-outline" size={14} color="#FFFFFF" />
                  <Text className="text-white font-mono text-xs font-bold uppercase">
                    LIMPIAR FILTROS Y REINTENTAR
                  </Text>
                </TouchableOpacity>
              </View>
            ) : (
              <Animated.FlatList
                data={models}
                keyExtractor={(item, index) => `${item.brand}-${item.model}-${index}`}
                showsVerticalScrollIndicator={false}
                getItemLayout={(_data, index) => ({
                  length: 126,
                  offset: 126 * index,
                  index,
                })}
                onScroll={Animated.event(
                  [{ nativeEvent: { contentOffset: { y: scrollY } } }],
                  { useNativeDriver: true }
                )}
                scrollEventThrottle={16}
                renderItem={({ item, index }) => {
                  const key = `${item.brand.trim().toUpperCase()}::${item.model.trim().toUpperCase()}`;

                  const ITEM_SIZE = 126;
                  const VIEWPORT_HEIGHT = 480;
                  const itemY = index * ITEM_SIZE;

                  const scale = scrollY.interpolate({
                    inputRange: [
                      itemY - VIEWPORT_HEIGHT - 20,
                      itemY - VIEWPORT_HEIGHT + 60,
                      itemY - 20,
                      itemY + 60,
                    ],
                    outputRange: [0.92, 1.0, 1.0, 0.92],
                    extrapolate: 'clamp',
                  });

                  return (
                    <AnimatedCardWrapper key={`${item.brand}-${item.model}-${index}`} index={index}>
                      <Animated.View style={{ transform: [{ scale }] }}>
                        <VehicleCard
                          groupedModel={item}
                          onPress={onSelectModel}
                          isFavorite={favoriteKeys.has(key)}
                          onToggleFavorite={handleToggleFavorite}
                        />
                      </Animated.View>
                    </AnimatedCardWrapper>
                  );
                }}
                onEndReached={handleLoadMore}
                onEndReachedThreshold={0.4}
                refreshControl={
                  <RefreshControl
                    refreshing={refreshing}
                    onRefresh={handleRefresh}
                    tintColor="#E6192E"
                    colors={['#E6192E']}
                  />
                }
                ListFooterComponent={
                  loadingMore ? (
                    <View className="py-4 items-center">
                      <ActivityIndicator size="small" color="#E6192E" />
                    </View>
                  ) : null
                }
                contentContainerStyle={{ paddingTop: 6, paddingBottom: 100 }}
              />
            )}
          </View>
        </View>
      </LinearGradient>

      {/* Modal Catálogo de Marcas y Filtros Avanzados Integrados */}
      <AdvancedFilterModal
        visible={showAdvancedFilterModal}
        filters={advancedFilters}
        onClose={() => setShowAdvancedFilterModal(false)}
        onApplyFilters={(newFilters) => {
          setAdvancedFilters(newFilters);
        }}
        onResetFilters={() => {
          setAdvancedFilters(DEFAULT_FILTERS);
          setSearch('');
          if (onClearCategoryFilter) onClearCategoryFilter();
        }}
      />
    </View>
  );
};
