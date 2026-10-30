import { appAlert as Alert } from './AlertProvider';
import React, { useState, useEffect } from 'react';
import {
  Modal,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  FlatList,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { vehicleService } from '../services/vehicleService';
import { toTitleCase } from '../utils/formatters';

export interface AdvancedFilterState {
  brands: string[];
  fuelTypes: string[];
  transmissions: string[];
  drivetrains: string[];
  vehicleTypes: string[];
  minCc: string;
  maxCc: string;
  minPermit: string;
  maxPermit: string;
}

interface AdvancedFilterModalProps {
  visible: boolean;
  filters: AdvancedFilterState;
  onClose: () => void;
  onApplyFilters: (newFilters: AdvancedFilterState) => void;
  onResetFilters?: () => void;
}

const CC_PRESETS = [
  { label: 'Todos', min: '', max: '' },
  { label: '< 1.2L (1200cc)', min: '', max: '1200' },
  { label: '1.2L – 1.6L', min: '1200', max: '1600' },
  { label: '1.6L – 2.0L', min: '1600', max: '2000' },
  { label: '2.0L – 3.0L', min: '2000', max: '3000' },
  { label: '> 3.0L', min: '3000', max: '' },
];

const PERMIT_PRESETS = [
  { label: 'Todos', min: '', max: '' },
  { label: 'Hasta $50.000', min: '', max: '50000' },
  { label: '$50.000 – $150.000', min: '50000', max: '150000' },
  { label: '$150.000 – $300.000', min: '150000', max: '300000' },
  { label: '> $300.000', min: '300000', max: '' },
];

const TRANSMISSION_OPTIONS = ['Todas', 'Manual', 'Automática'];
const DRIVETRAIN_OPTIONS = ['Todas', 'FWD', 'RWD', 'AWD', '4WD', '4x4', '4x2'];
const VEHICLE_TYPE_OPTIONS = ['Todos', 'SUV', 'Sedán', 'Hatchback', 'Camioneta', 'Coupé', 'Van', 'Descapotable', 'Moto'];
const FUEL_OPTIONS = ['Todos', 'Gasolina', 'Diésel', 'Híbrido', 'Eléctrico'];

const EMPTY_FILTERS: AdvancedFilterState = {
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

export const AdvancedFilterModal: React.FC<AdvancedFilterModalProps> = ({
  visible,
  filters = EMPTY_FILTERS,
  onClose,
  onApplyFilters,
  onResetFilters,
}) => {
  const [activeTab, setActiveTab] = useState<'filtros' | 'marcas'>('filtros');
  const [draftFilters, setDraftFilters] = useState<AdvancedFilterState>(filters || EMPTY_FILTERS);
  const [brands, setBrands] = useState<string[]>([]);
  const [brandSearch, setBrandSearch] = useState<string>('');
  const [loadingBrands, setLoadingBrands] = useState<boolean>(true);

  useEffect(() => {
    if (visible) {
      setDraftFilters(filters || EMPTY_FILTERS);
      setLoadingBrands(true);
      vehicleService.getAllBrands().then((list) => {
        setBrands(list);
      }).catch(()=>Alert.alert('No se pudieron cargar las marcas','Revisa la conexión e inténtalo nuevamente.'))
        .finally(()=>setLoadingBrands(false));
    }
  }, [visible, filters]);

  const filteredBrands = brands.filter((b) =>
    b.toLowerCase().includes(brandSearch.trim().toLowerCase())
  );

  const toggleArrayItem = (list: string[] = [], item: string, isAllOption: boolean): string[] => {
    if (isAllOption) return [];
    const safeList = list || [];
    const upperItem = item.toUpperCase();
    const exists = safeList.some((i) => i.toUpperCase() === upperItem);
    if (exists) {
      return safeList.filter((i) => i.toUpperCase() !== upperItem);
    } else {
      return [...safeList, item];
    }
  };

  const isItemSelected = (list: string[] = [], item: string, isAllOption: boolean): boolean => {
    const safeList = list || [];
    if (isAllOption) return safeList.length === 0;
    return safeList.some((i) => i.toUpperCase() === item.toUpperCase());
  };

  const handleApply = () => {
    onApplyFilters(draftFilters || EMPTY_FILTERS);
    onClose();
  };

  // Limpiar únicamente resetea los estados de los borradores SIN cerrar el modal
  const handleReset = () => {
    setDraftFilters(EMPTY_FILTERS);
    if (onResetFilters) onResetFilters();
  };

  const countActiveFilters = () => {
    const df = draftFilters || EMPTY_FILTERS;
    let count = 0;
    count += (df.brands || []).length;
    count += (df.fuelTypes || []).length;
    count += (df.transmissions || []).length;
    count += (df.drivetrains || []).length;
    count += (df.vehicleTypes || []).length;
    if (df.minCc || df.maxCc) count++;
    if (df.minPermit || df.maxPermit) count++;
    return count;
  };

  const activeCount = countActiveFilters();

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent={true}
      onRequestClose={onClose}
    >
      <View className="flex-1 bg-black/80 justify-end">
        <View className="bg-[#121212] border-t border-[#262626] rounded-t-3xl h-[88%] px-5 pt-4 pb-6">
          {/* Header del Modal */}
          <View className="flex-row justify-between items-center pb-3 border-b border-[#262626] mb-4">
            <View className="flex-row items-center space-x-2">
              <View className="w-10 h-10 rounded-2xl bg-[#E6192E]/15 border border-[#E6192E]/40 items-center justify-center mr-2.5">
                <Ionicons name="options-outline" size={20} color="#E6192E" />
              </View>
              <View>
                <Text className="text-base font-bold font-sans text-[#F9F9F9]">
                  Búsqueda & Filtros Avanzados
                </Text>
                <Text className="text-xs font-sans text-[#A7A7A7]">
                  {activeCount > 0 ? `${activeCount} filtro(s) activo(s)` : 'Selecciona una o más opciones'}
                </Text>
              </View>
            </View>

            <TouchableOpacity accessibilityRole="button"
              accessibilityLabel="Cerrar" onPress={onClose}
              className="bg-[#262626] w-9 h-9 rounded-full items-center justify-center"
            >
              <Ionicons name="close" size={20} color="#A7A7A7" />
            </TouchableOpacity>
          </View>

          {/* Pestañas Superiores SIN ICONOS (Parámetros / Marcas) */}
          <View className="flex-row bg-[#1A1A1A] p-1.5 rounded-2xl mb-4 border border-[#2B2B2B]">
            <TouchableOpacity accessibilityRole="button"
              onPress={() => setActiveTab('filtros')}
              className={`flex-1 py-3 rounded-xl items-center justify-center ${
                activeTab === 'filtros' ? 'bg-[#E6192E]' : 'bg-transparent'
              }`}
            >
              <Text
                className={`text-xs font-sans font-extrabold uppercase ${
                  activeTab === 'filtros' ? 'text-white' : 'text-[#A7A7A7]'
                }`}
              >
                Parámetros ({activeCount})
              </Text>
            </TouchableOpacity>

            <TouchableOpacity accessibilityRole="button"
              onPress={() => setActiveTab('marcas')}
              className={`flex-1 py-3 rounded-xl items-center justify-center ${
                activeTab === 'marcas' ? 'bg-[#E6192E]' : 'bg-transparent'
              }`}
            >
              <Text
                className={`text-xs font-sans font-extrabold uppercase ${
                  activeTab === 'marcas' ? 'text-white' : 'text-[#A7A7A7]'
                }`}
              >
                Marcas ({draftFilters.brands.length ? `${draftFilters.brands.length} sel.` : '261'})
              </Text>
            </TouchableOpacity>
          </View>

          {/* Contenido según la pestaña activa */}
          {activeTab === 'marcas' ? (
            <View className="flex-1">
              {/* Buscador de Marcas */}
              <View className="mb-3">
                <View className="bg-[#141414] border border-[#262626] focus:border-[#E6192E] rounded-2xl px-4 py-3 flex-row items-center">
                  <Ionicons name="search-outline" size={18} color="#646464" style={{ marginRight: 10 }} />
                  <TextInput
                    value={brandSearch}
                    onChangeText={setBrandSearch}
                    placeholder="Escribe para buscar marca (ej. Toyota, Nissan)..."
                    placeholderTextColor="#525252"
                    className="flex-1 text-[#F9F9F9] font-sans text-base p-0"
                    autoCapitalize="words"
                  />
                  {brandSearch ? (
                    <TouchableOpacity accessibilityLabel="Limpiar búsqueda" accessibilityRole="button" onPress={() => setBrandSearch('')} className="p-1">
                      <Ionicons name="close-circle" size={18} color="#8A8A8A" />
                    </TouchableOpacity>
                  ) : null}
                </View>
                {brandSearch.trim() ? (
                  <Text className="text-xs font-sans text-[#8A8A8A] mt-2 ml-1">
                    {filteredBrands.length === 1
                      ? '1 marca encontrada'
                      : `${filteredBrands.length} marcas encontradas para "${brandSearch.trim()}"`}
                  </Text>
                ) : null}
              </View>

              {/* Botón Opción "Todas las marcas" (solo visible cuando no hay filtro de texto activo) */}
              {!brandSearch.trim() && (
                <TouchableOpacity accessibilityRole="button"
                  onPress={() => setDraftFilters({ ...draftFilters, brands: [] })}
                  style={{ paddingHorizontal: 20, paddingVertical: 14 }}
                  className={`rounded-2xl border mb-3 flex-row justify-between items-center ${
                    draftFilters.brands.length === 0
                      ? 'bg-[#E6192E]/30 border-[#E6192E]'
                      : 'bg-[#141414] border-[#262626]'
                  }`}
                >
                  <View className="flex-row items-center space-x-2">
                    <Ionicons
                      name="car-outline"
                      size={20}
                      color={draftFilters.brands.length === 0 ? '#E6192E' : '#8A8A8A'}
                      style={{ marginRight: 10 }}
                    />
                    <Text
                      className={`text-base font-sans font-bold ${
                        draftFilters.brands.length === 0 ? 'text-white font-extrabold' : 'text-[#F9F9F9]'
                      }`}
                    >
                      Todas las marcas
                    </Text>
                  </View>

                  {draftFilters.brands.length === 0 ? (
                    <Ionicons name="checkmark-circle" size={20} color="#E6192E" />
                  ) : null}
                </TouchableOpacity>
              )}

              {/* Lista Grilla de Marcas */}
              {loadingBrands ? (
                <View className="flex-1 justify-center items-center py-12">
                  <ActivityIndicator size="large" color="#E6192E" />
                  <Text className="text-xs text-[#8A8A8A] font-sans mt-3">Cargando catálogo completo de marcas...</Text>
                </View>
              ) : filteredBrands.length === 0 ? (
                <View className="flex-1 justify-center items-center py-10 px-4">
                  <Ionicons name="search-outline" size={40} color="#525252" />
                  <Text className="text-sm text-[#F9F9F9] font-sans font-bold mt-3 text-center">
                    No se encontraron marcas
                  </Text>
                  <Text className="text-xs text-[#8A8A8A] font-sans text-center mt-1 mb-4">
                    No hay marcas que coincidan con "{brandSearch}"
                  </Text>
                  <TouchableOpacity accessibilityRole="button"
                    onPress={() => setBrandSearch('')}
                    className="bg-[#262626] border border-[#3A3A3A] px-4 py-2.5 rounded-xl"
                  >
                    <Text className="text-xs font-sans font-bold text-[#E6192E]">
                      Limpiar Búsqueda
                    </Text>
                  </TouchableOpacity>
                </View>
              ) : (
                <FlatList
                  data={filteredBrands}
                  keyExtractor={(item) => item}
                  numColumns={2}
                  columnWrapperStyle={{ justifyContent: 'space-between' }}
                  showsVerticalScrollIndicator={false}
                  keyboardShouldPersistTaps="handled"
                  contentContainerStyle={{ paddingBottom: 30 }}
                  renderItem={({ item }) => {
                    const selected = draftFilters.brands.some((b) => b.toUpperCase() === item.toUpperCase());
                    const displayName = toTitleCase(item);

                    return (
                      <TouchableOpacity accessibilityRole="button"
                        onPress={() =>
                          setDraftFilters({
                            ...draftFilters,
                            brands: toggleArrayItem(draftFilters.brands, item, false),
                          })
                        }
                        activeOpacity={0.7}
                        style={{ paddingHorizontal: 18, paddingVertical: 13 }}
                        className={`w-[48.5%] rounded-2xl border mb-3 flex-row justify-between items-center ${
                          selected
                            ? 'bg-[#E6192E]/30 border-[#E6192E]'
                            : 'bg-[#141414] border-[#262626]'
                        }`}
                      >
                        <Text
                          className={`text-sm font-sans flex-1 pr-1 ${
                            selected ? 'text-white font-extrabold' : 'text-[#F9F9F9] font-medium'
                          }`}
                          numberOfLines={1}
                        >
                          {displayName}
                        </Text>

                        {selected ? <Ionicons name="checkmark-circle" size={18} color="#E6192E" /> : null}
                      </TouchableOpacity>
                    );
                  }}
                />
              )}
            </View>
          ) : (
            /* Sección de Parámetros Avanzados */
            <ScrollView className="flex-1" showsVerticalScrollIndicator={false}>
              {/* Marcas Seleccionadas Resumen */}
              <View className="mb-5 bg-[#141414] border border-[#2B2B2B] p-4 rounded-2xl flex-row justify-between items-center">
                <View className="flex-1 mr-2">
                  <Text className="text-[11px] font-sans text-[#A7A7A7] uppercase font-bold">
                    Marcas Seleccionadas ({draftFilters.brands.length || 'Todas'})
                  </Text>
                  <Text className="text-base font-sans text-[#F9F9F9] font-extrabold mt-0.5" numberOfLines={1}>
                    {draftFilters.brands.length === 0 ? 'Todas las Marcas' : draftFilters.brands.map(b => toTitleCase(b)).join(', ')}
                  </Text>
                </View>

                <TouchableOpacity accessibilityRole="button"
                  onPress={() => setActiveTab('marcas')}
                  className="bg-[#262626] px-3.5 py-2 rounded-xl border border-[#3A3A3A]"
                >
                  <Text className="text-xs font-sans font-bold text-[#E6192E]">
                    Cambiar
                  </Text>
                </TouchableOpacity>
              </View>

              {/* 1. Cilindrada de Motor (cc) - Con Padding Horizontal Amplio de 22px */}
              <View className="mb-6">
                <Text className="text-xs font-sans font-bold text-[#F9F9F9] uppercase tracking-wider mb-2.5">
                  Cilindrada de Motor (cc)
                </Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} className="flex-row mb-3">
                  {CC_PRESETS.map((preset, idx) => {
                    const selected = draftFilters.minCc === preset.min && draftFilters.maxCc === preset.max;
                    return (
                      <TouchableOpacity accessibilityRole="button"
                        key={`cc-${idx}`}
                        onPress={() => setDraftFilters({ ...draftFilters, minCc: preset.min, maxCc: preset.max })}
                        style={{ paddingHorizontal: 22, paddingVertical: 12 }}
                        className={`rounded-2xl border mr-3 ${
                          selected ? 'bg-[#E6192E]/30 border-[#E6192E]' : 'bg-[#141414] border-[#262626]'
                        }`}
                      >
                        <Text className={`text-sm font-sans ${selected ? 'text-white font-extrabold' : 'text-[#A7A7A7] font-semibold'}`}>
                          {preset.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>

                {/* Min y Max CC Rango Personalizado */}
                <View className="flex-row items-center space-x-3">
                  <View className="flex-1 bg-[#141414] border border-[#2B2B2B] rounded-2xl px-5 py-3.5 flex-row items-center">
                    <Text className="text-xs text-[#8A8A8A] font-bold mr-2">Mín cc:</Text>
                    <TextInput
                      value={draftFilters.minCc}
                      onChangeText={(val) => setDraftFilters({ ...draftFilters, minCc: val })}
                      placeholder="ej. 1000"
                      placeholderTextColor="#525252"
                      keyboardType="number-pad"
                      className="flex-1 text-[#F9F9F9] font-sans text-sm p-0"
                    />
                  </View>
                  <View className="flex-1 bg-[#141414] border border-[#2B2B2B] rounded-2xl px-5 py-3.5 flex-row items-center">
                    <Text className="text-xs text-[#8A8A8A] font-bold mr-2">Máx cc:</Text>
                    <TextInput
                      value={draftFilters.maxCc}
                      onChangeText={(val) => setDraftFilters({ ...draftFilters, maxCc: val })}
                      placeholder="ej. 2500"
                      placeholderTextColor="#525252"
                      keyboardType="number-pad"
                      className="flex-1 text-[#F9F9F9] font-sans text-sm p-0"
                    />
                  </View>
                </View>
              </View>

              {/* 2. Tracción (Drivetrain - Con Padding Horizontal Amplio de 22px) */}
              <View className="mb-6">
                <Text className="text-xs font-sans font-bold text-[#F9F9F9] uppercase tracking-wider mb-2.5">
                  Tracción (Drivetrain)
                </Text>
                <View className="flex-row flex-wrap">
                  {DRIVETRAIN_OPTIONS.map((opt) => {
                    const isAll = opt === 'Todas' || opt === 'Todos';
                    const selected = isItemSelected(draftFilters.drivetrains, opt, isAll);
                    return (
                      <TouchableOpacity accessibilityRole="button"
                        key={`dt-${opt}`}
                        onPress={() => setDraftFilters({ ...draftFilters, drivetrains: toggleArrayItem(draftFilters.drivetrains, opt, isAll) })}
                        style={{ paddingHorizontal: 22, paddingVertical: 12 }}
                        className={`rounded-2xl border mr-3 mb-3 ${
                          selected ? 'bg-[#E6192E]/30 border-[#E6192E]' : 'bg-[#141414] border-[#262626]'
                        }`}
                      >
                        <Text className={`text-sm font-sans ${selected ? 'text-white font-extrabold' : 'text-[#A7A7A7] font-semibold'}`}>
                          {opt}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>

              {/* 3. Transmisión (Con Padding Horizontal Amplio de 22px) */}
              <View className="mb-6">
                <Text className="text-xs font-sans font-bold text-[#F9F9F9] uppercase tracking-wider mb-2.5">
                  Transmisión
                </Text>
                <View className="flex-row flex-wrap">
                  {TRANSMISSION_OPTIONS.map((opt) => {
                    const isAll = opt === 'Todas' || opt === 'Todos';
                    const selected = isItemSelected(draftFilters.transmissions, opt, isAll);
                    return (
                      <TouchableOpacity accessibilityRole="button"
                        key={`trans-${opt}`}
                        onPress={() => setDraftFilters({ ...draftFilters, transmissions: toggleArrayItem(draftFilters.transmissions, opt, isAll) })}
                        style={{ paddingHorizontal: 22, paddingVertical: 12 }}
                        className={`rounded-2xl border mr-3 mb-3 ${
                          selected ? 'bg-[#E6192E]/30 border-[#E6192E]' : 'bg-[#141414] border-[#262626]'
                        }`}
                      >
                        <Text className={`text-sm font-sans ${selected ? 'text-white font-extrabold' : 'text-[#A7A7A7] font-semibold'}`}>
                          {opt}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>

              {/* 4. Tipo de Vehículo (Con Padding Horizontal Amplio de 22px) */}
              <View className="mb-6">
                <Text className="text-xs font-sans font-bold text-[#F9F9F9] uppercase tracking-wider mb-2.5">
                  Tipo de Vehículo
                </Text>
                <View className="flex-row flex-wrap">
                  {VEHICLE_TYPE_OPTIONS.map((opt) => {
                    const isAll = opt === 'Todas' || opt === 'Todos';
                    const selected = isItemSelected(draftFilters.vehicleTypes, opt, isAll);
                    return (
                      <TouchableOpacity accessibilityRole="button"
                        key={`vt-${opt}`}
                        onPress={() => setDraftFilters({ ...draftFilters, vehicleTypes: toggleArrayItem(draftFilters.vehicleTypes, opt, isAll) })}
                        style={{ paddingHorizontal: 22, paddingVertical: 12 }}
                        className={`rounded-2xl border mr-3 mb-3 ${
                          selected ? 'bg-[#E6192E]/30 border-[#E6192E]' : 'bg-[#141414] border-[#262626]'
                        }`}
                      >
                        <Text className={`text-sm font-sans ${selected ? 'text-white font-extrabold' : 'text-[#A7A7A7] font-semibold'}`}>
                          {opt}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>

              {/* 5. Tipo de Combustible (Con Padding Horizontal Amplio de 22px) */}
              <View className="mb-6">
                <Text className="text-xs font-sans font-bold text-[#F9F9F9] uppercase tracking-wider mb-2.5">
                  Tipo de Combustible
                </Text>
                <View className="flex-row flex-wrap">
                  {FUEL_OPTIONS.map((opt) => {
                    const isAll = opt === 'Todas' || opt === 'Todos';
                    const selected = isItemSelected(draftFilters.fuelTypes, opt, isAll);
                    return (
                      <TouchableOpacity accessibilityRole="button"
                        key={`fuel-${opt}`}
                        onPress={() => setDraftFilters({ ...draftFilters, fuelTypes: toggleArrayItem(draftFilters.fuelTypes, opt, isAll) })}
                        style={{ paddingHorizontal: 22, paddingVertical: 12 }}
                        className={`rounded-2xl border mr-3 mb-3 ${
                          selected ? 'bg-[#E6192E]/30 border-[#E6192E]' : 'bg-[#141414] border-[#262626]'
                        }`}
                      >
                        <Text className={`text-sm font-sans ${selected ? 'text-white font-extrabold' : 'text-[#A7A7A7] font-semibold'}`}>
                          {opt}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>

              {/* 6. Intervalo Monto Permiso de Circulación (CLP) - Con Padding Horizontal Amplio de 22px */}
              <View className="mb-6">
                <Text className="text-xs font-sans font-bold text-[#F9F9F9] uppercase tracking-wider mb-2.5">
                  Permiso de Circulación (Monto $ CLP)
                </Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} className="flex-row mb-3">
                  {PERMIT_PRESETS.map((preset, idx) => {
                    const selected = draftFilters.minPermit === preset.min && draftFilters.maxPermit === preset.max;
                    return (
                      <TouchableOpacity accessibilityRole="button"
                        key={`permit-${idx}`}
                        onPress={() => setDraftFilters({ ...draftFilters, minPermit: preset.min, maxPermit: preset.max })}
                        style={{ paddingHorizontal: 22, paddingVertical: 12 }}
                        className={`rounded-2xl border mr-3 ${
                          selected ? 'bg-[#E6192E]/30 border-[#E6192E]' : 'bg-[#141414] border-[#262626]'
                        }`}
                      >
                        <Text className={`text-sm font-sans ${selected ? 'text-white font-extrabold' : 'text-[#A7A7A7] font-semibold'}`}>
                          {preset.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>

                {/* Min y Max Permiso Rango Personalizado */}
                <View className="flex-row items-center space-x-3">
                  <View className="flex-1 bg-[#141414] border border-[#2B2B2B] rounded-2xl px-5 py-3.5 flex-row items-center">
                    <Text className="text-xs text-[#8A8A8A] font-bold mr-2">Mín $:</Text>
                    <TextInput
                      value={draftFilters.minPermit}
                      onChangeText={(val) => setDraftFilters({ ...draftFilters, minPermit: val })}
                      placeholder="ej. 30000"
                      placeholderTextColor="#525252"
                      keyboardType="number-pad"
                      className="flex-1 text-[#F9F9F9] font-sans text-sm p-0"
                    />
                  </View>
                  <View className="flex-1 bg-[#141414] border border-[#2B2B2B] rounded-2xl px-5 py-3.5 flex-row items-center">
                    <Text className="text-xs text-[#8A8A8A] font-bold mr-2">Máx $:</Text>
                    <TextInput
                      value={draftFilters.maxPermit}
                      onChangeText={(val) => setDraftFilters({ ...draftFilters, maxPermit: val })}
                      placeholder="ej. 200000"
                      placeholderTextColor="#525252"
                      keyboardType="number-pad"
                      className="flex-1 text-[#F9F9F9] font-sans text-sm p-0"
                    />
                  </View>
                </View>
              </View>
            </ScrollView>
          )}

          {/* Botones de Acción al pie con Separación Limpia */}
          <View className="pt-4 pb-2 px-2 border-t border-[#262626] flex-row items-center justify-between space-x-4 mt-2">
            <TouchableOpacity accessibilityRole="button"
              onPress={handleReset}
              className="bg-[#262626] active:bg-[#333333] px-6 py-4 rounded-2xl items-center justify-center border border-[#3A3A3A] mr-2"
            >
              <Text className="text-xs font-sans font-extrabold text-[#A7A7A7] uppercase">
                Limpiar
              </Text>
            </TouchableOpacity>

            <TouchableOpacity accessibilityRole="button"
              onPress={handleApply}
              className="flex-1 bg-[#E6192E] active:bg-[#B80F1E] py-4 px-4 rounded-2xl items-center justify-center shadow-lg flex-row space-x-2 ml-2"
            >
              <Ionicons name="checkmark-sharp" size={20} color="#FFFFFF" />
              <Text className="text-white font-sans text-xs font-extrabold uppercase tracking-wider">
                Aplicar Filtros ({activeCount})
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
};
