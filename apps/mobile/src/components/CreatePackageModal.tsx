import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Modal,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  FlatList,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { packageService, PackageVehicleItem, VehiclePackage } from '../services/packageService';
import { vehicleService } from '../services/vehicleService';
import { GroupedVehicleModel } from '../types/vehicle';
import { VehicleCard } from './VehicleCard';
import { AdvancedFilterModal, AdvancedFilterState } from './AdvancedFilterModal';
import { OpiCarLoader } from './OpiCarLoader';
import { OpiCarAlertModal, OpiCarAlertConfig } from './OpiCarAlertModal';
import { useAuth } from '../contexts/AuthContext';
import { toTitleCase } from '../utils/formatters';

interface CreatePackageModalProps {
  visible: boolean;
  userId?: string;
  authorName?: string;
  editingPackage?: VehiclePackage | null;
  onClose: () => void;
  onPackageCreated: () => void;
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

export const CreatePackageModal: React.FC<CreatePackageModalProps> = ({
  visible,
  userId,
  authorName = 'Conductor',
  editingPackage = null,
  onClose,
  onPackageCreated,
}) => {
  const { user: authUser } = useAuth();
  const effectiveUserId = userId || authUser?.id;
  const [title, setTitle] = useState<string>('');
  const [description, setDescription] = useState<string>('');
  const [selectedItems, setSelectedItems] = useState<PackageVehicleItem[]>([]);
  const [isPublic, setIsPublic] = useState<boolean>(true);
  const [submitting, setSubmitting] = useState<boolean>(false);

  // Estado para la ventana emergente personalizada
  const [alertConfig, setAlertConfig] = useState<OpiCarAlertConfig>({
    visible: false,
    title: '',
    message: '',
  });

  // Control para abrir la vista completa del Catálogo de Selección
  const [showCatalogPicker, setShowCatalogPicker] = useState<boolean>(false);

  // Estados del Catálogo de Selección (Buscador, Marcas, Filtros Avanzados)
  const [pickerSearch, setPickerSearch] = useState<string>('');
  const [pickerSelectedBrand, setPickerSelectedBrand] = useState<string>('Todas');
  const [advancedFilters, setAdvancedFilters] = useState<AdvancedFilterState>(DEFAULT_FILTERS);
  const [showAdvancedFilterModal, setShowAdvancedFilterModal] = useState<boolean>(false);

  const [catalogModels, setCatalogModels] = useState<GroupedVehicleModel[]>([]);
  const [loadingCatalog, setLoadingCatalog] = useState<boolean>(false);
  const [catalogPage, setCatalogPage] = useState<number>(1);
  const [hasMoreCatalog, setHasMoreCatalog] = useState<boolean>(true);

  // Cargar datos al abrir el modal principal
  useEffect(() => {
    if (visible) {
      if (editingPackage) {
        setTitle(editingPackage.title || '');
        setDescription(editingPackage.description || '');
        setSelectedItems(editingPackage.items || []);
        setIsPublic(editingPackage.is_public !== false);
      } else {
        setTitle('');
        setDescription('');
        setSelectedItems([]);
        setIsPublic(true);
      }
      setShowCatalogPicker(false);
    }
  }, [visible, editingPackage]);

  // Usar las marcas reales del catálogo evita filtros que no coinciden, como Kia/Kia Motors.
  const [pickerBrands, setPickerBrands] = useState<string[]>([]);
  useEffect(() => {
    if (!visible) return;
    let active = true;
    vehicleService.getPopularBrands().then(brands => { if (active) setPickerBrands(brands); })
      .catch(() => { if(active) setAlertConfig({visible:true,type:'info',title:'No se pudieron cargar las marcas',message:'Puedes buscar por texto o reintentar la conexión.',onConfirm:()=>setAlertConfig(previous=>({...previous,visible:false}))}); });
    return () => { active = false; };
  }, [visible]);
  const BRANDS_LIST = ['Todas', ...pickerBrands];

  // Cargar vehículos del catálogo para la selección
  const fetchCatalogVehicles = useCallback(
    async (
      pageNum: number = 1,
      searchQuery: string = '',
      brand: string = 'Todas',
      filters: AdvancedFilterState = DEFAULT_FILTERS
    ) => {
      setLoadingCatalog(true);
      try {
        const safeFilters = filters || DEFAULT_FILTERS;
        const safeBrands = safeFilters.brands || [];
        const effectiveBrand = brand !== 'Todas' ? brand : safeBrands.length > 0 ? safeBrands[0] : undefined;

        const res = await vehicleService.getGroupedVehicles({
          brands: brand !== 'Todas' ? [brand] : safeBrands,
          search: searchQuery.trim() || undefined,
          page: pageNum,
          limit: 16,
          fuelTypes: safeFilters.fuelTypes || [],
          transmissions: safeFilters.transmissions || [],
          drivetrains: safeFilters.drivetrains || [],
          vehicleTypes: safeFilters.vehicleTypes || [],
          minCc: safeFilters.minCc ? Number(safeFilters.minCc) : undefined,
          maxCc: safeFilters.maxCc ? Number(safeFilters.maxCc) : undefined,
          minPermit: safeFilters.minPermit ? Number(safeFilters.minPermit) : undefined,
          maxPermit: safeFilters.maxPermit ? Number(safeFilters.maxPermit) : undefined,
        });

        if (pageNum === 1) {
          setCatalogModels(res.groupedModels);
        } else {
          setCatalogModels((prev) => [...prev, ...res.groupedModels]);
        }
        setHasMoreCatalog(res.hasMore);
      } catch (err) {
        setAlertConfig({visible:true,type:'info',title:'No se pudo cargar el catálogo',message:'Revisa la conexión e inténtalo nuevamente.'});
      } finally {
        setLoadingCatalog(false);
      }
    },
    []
  );

  // Efecto al abrir la vista de catálogo o cambiar búsqueda/filtros
  useEffect(() => {
    if (showCatalogPicker) {
      setCatalogPage(1);
      fetchCatalogVehicles(1, pickerSearch, pickerSelectedBrand, advancedFilters || DEFAULT_FILTERS);
    }
  }, [showCatalogPicker, pickerSearch, pickerSelectedBrand, advancedFilters, fetchCatalogVehicles]);

  const handleToggleItemSelection = (gm: GroupedVehicleModel) => {
    const existsIndex = selectedItems.findIndex(
      (item) =>
        item.brand.toUpperCase() === gm.brand.toUpperCase() &&
        item.model.toUpperCase() === gm.model.toUpperCase()
    );

    if (existsIndex >= 0) {
      setSelectedItems((prev) => prev.filter((_, idx) => idx !== existsIndex));
    } else {
      setSelectedItems((prev) => [
        ...prev,
        {
          brand: gm.brand.trim(),
          model: gm.model.trim(),
          rating: gm.averageRating ?? undefined,
          reviews_count: gm.reviewCount,
          year: gm.representativeVehicle.year,
          vehicle_type: gm.representativeVehicle?.vehicle_type ?? undefined,
          fuel_type: gm.representativeVehicle?.fuel_type ?? undefined,
          groupedModel: gm,
        },
      ]);
    }
  };

  const handleRemoveItem = (index: number) => {
    setSelectedItems((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleSubmit = async () => {
    if (!effectiveUserId) {
      setAlertConfig({
        visible: true,
        type: 'info',
        title: 'AUTENTICACIÓN REQUERIDA',
        message: 'Debes iniciar sesión para publicar un paquete.',
        onConfirm: () => setAlertConfig((prev) => ({ ...prev, visible: false })),
      });
      return;
    }

    if (!title.trim()) {
      setAlertConfig({
        visible: true,
        type: 'info',
        title: 'NOMBRE REQUERIDO',
        message: 'Por favor ingresa un nombre para el paquete (ej. "Baratos y Económicos").',
        onConfirm: () => setAlertConfig((prev) => ({ ...prev, visible: false })),
      });
      return;
    }

    if (selectedItems.length < 2) {
      setAlertConfig({
        visible: true,
        type: 'info',
        title: 'MÍNIMO 2 VEHÍCULOS',
        message: 'Busca y selecciona al menos 2 autos del catálogo para crear tu paquete comparativo.',
        onConfirm: () => setAlertConfig((prev) => ({ ...prev, visible: false })),
      });
      return;
    }

    if (!editingPackage) {
      let currentCount: number;
      try { currentCount = await packageService.getUserPackagesCount(effectiveUserId); }
      catch {
        setAlertConfig({visible:true,type:'info',title:'No se pudo comprobar tu cuenta',message:'Revisa la conexión e inténtalo nuevamente.',onConfirm:()=>setAlertConfig(prev=>({...prev,visible:false}))});
        return;
      }
      if (currentCount >= 2) {
        setAlertConfig({
          visible: true,
          type: 'info',
          title: 'LÍMITE ALCANZADO',
          message: 'Solamente pueden crearse 2 paquetes por persona.',
          onConfirm: () => setAlertConfig((prev) => ({ ...prev, visible: false })),
        });
        return;
      }
    }

    setSubmitting(true);

    let errorResult: string | null = null;

    if (editingPackage) {
      const res = await packageService.updatePackage(
        editingPackage.id,
        effectiveUserId,
        title.trim(),
        description.trim(),
        selectedItems,
        isPublic
      );
      errorResult = res.error;
    } else {
      const res = await packageService.createPackage(
        effectiveUserId,
        authorName,
        title.trim(),
        description.trim(),
        selectedItems,
        isPublic
      );
      errorResult = res.error;
    }

    setSubmitting(false);

    if (errorResult) {
      setAlertConfig({
        visible: true,
        type: 'danger',
        title: 'ERROR',
        message: errorResult,
        onConfirm: () => setAlertConfig((prev) => ({ ...prev, visible: false })),
      });
    } else {
      setAlertConfig({
        visible: true,
        type: 'success',
        title: editingPackage || !isPublic ? '¡PAQUETE GUARDADO!' : '¡PAQUETE PUBLICADO!',
        message: editingPackage
          ? 'Los cambios en tu paquete han sido guardados exitosamente.'
          : isPublic ? 'Tu paquete ha sido publicado para la comunidad de OpiCar.' : 'Tu paquete privado quedó guardado en Mis Paquetes.',
        confirmText: 'ENTENDIDO',
        onConfirm: () => {
          setAlertConfig((prev) => ({ ...prev, visible: false }));
          setTitle('');
          setDescription('');
          setSelectedItems([]);
          onPackageCreated();
          onClose();
        },
      });
    }
  };

  const countActiveFilters = () => {
    const f = advancedFilters || DEFAULT_FILTERS;
    let count = 0;
    if (f.brands && f.brands.length > 0) count += f.brands.length;
    if (f.fuelTypes && f.fuelTypes.length > 0) count += f.fuelTypes.length;
    if (f.transmissions && f.transmissions.length > 0) count += f.transmissions.length;
    if (f.drivetrains && f.drivetrains.length > 0) count += f.drivetrains.length;
    if (f.vehicleTypes && f.vehicleTypes.length > 0) count += f.vehicleTypes.length;
    if (f.minCc || f.maxCc) count += 1;
    if (f.minPermit || f.maxPermit) count += 1;
    return count;
  };

  return (
    <Modal visible={visible} animationType="slide" transparent={false} onRequestClose={onClose}>
      <View className="flex-1 bg-[#000000]">
        {/* VISTA 1: MODAL PRINCIPAL DE FORMULARIO DE PAQUETE */}
        {!showCatalogPicker ? (
          <LinearGradient
            colors={['#121212', '#080808', '#000000']}
            start={{ x: 0, y: 0 }}
            end={{ x: 0, y: 1 }}
            style={{ flex: 1 }}
          >
            {/* Encabezado Superior Aprovechando Todo el Espacio Superior (pt-6) */}
            <View className="pt-6 pb-3 px-5 border-b border-[#262626] flex-row items-center justify-between z-10">
              {/* Botón X grande arriba a la izquierda */}
              <TouchableOpacity accessibilityRole="button"
                accessibilityLabel="Cerrar" onPress={onClose}
                disabled={submitting}
                className="w-10 h-10 rounded-full bg-[#1A1A1A] border border-[#2B2B2B] items-center justify-center active:bg-[#2A2A2A]"
              >
                <Ionicons name="close" size={24} color="#F9F9F9" />
              </TouchableOpacity>

              <Text className="text-lg font-extrabold font-sans text-[#F9F9F9] tracking-tight">
                {editingPackage ? 'EDITAR PAQUETE' : 'CREAR PAQUETE'}
              </Text>

              <TouchableOpacity accessibilityRole="button"
                onPress={handleSubmit}
                disabled={submitting}
                className={`px-4 py-2 rounded-xl flex-row items-center space-x-1 ${
                  selectedItems.length >= 2
                    ? 'bg-[#E6192E] active:bg-[#B80F1E]'
                    : 'bg-[#262626]'
                }`}
              >
                <Text
                  className={`text-xs font-sans font-extrabold uppercase ${
                    selectedItems.length >= 2 ? 'text-white' : 'text-[#6A6A6A]'
                  }`}
                >
                  {submitting ? 'Guardando...' : editingPackage ? 'Guardar' : 'Publicar'}
                </Text>
              </TouchableOpacity>
            </View>

            <ScrollView className="flex-1 px-5 pt-4" showsVerticalScrollIndicator={false}>
              {/* CAMPO 1: Nombre del Paquete (EN BLANCO en lugar de rojo) */}
              <View className="mb-4">
                <Text className="text-xs font-sans text-[#F9F9F9] font-bold uppercase tracking-wider mb-2">
                  1. Nombre del Paquete *
                </Text>
                <TextInput
                  value={title}
                  onChangeText={setTitle}
                  placeholder="ej. SUVs Familiares Económicas, Deportivos Japoneses..."
                  placeholderTextColor="#646464"
                  className="bg-[#141414] text-[#F9F9F9] font-sans font-bold text-base px-4 py-3.5 rounded-2xl border border-[#2B2B2B] focus:border-[#E6192E]"
                />
              </View>

              {/* CAMPO 2: Descripción (Opcional) */}
              <View className="mb-6">
                <Text className="text-xs font-sans text-[#A7A7A7] font-bold uppercase tracking-wider mb-2">
                  2. Descripción (Opcional)
                </Text>
                <TextInput
                  value={description}
                  onChangeText={setDescription}
                  placeholder="Escribe brevemente qué caracteriza a este grupo de autos..."
                  placeholderTextColor="#646464"
                  multiline
                  numberOfLines={3}
                  className="bg-[#141414] text-[#F9F9F9] font-sans text-sm px-4 py-3.5 rounded-2xl border border-[#2B2B2B] focus:border-[#E6192E] min-h-[90px]"
                />
              </View>

              {/* CAMPO 3: Visibilidad del Paquete (Público vs Privado) */}
              <View className="mb-6">
                <Text className="text-xs font-sans text-[#F9F9F9] font-bold uppercase tracking-wider mb-2">
                  3. Visibilidad del Paquete *
                </Text>

                <View className="flex-row items-center space-x-3">
                  <TouchableOpacity accessibilityRole="button"
                    activeOpacity={0.8}
                    onPress={() => setIsPublic(true)}
                    className={`flex-1 py-3 px-4 rounded-2xl border flex-row items-center justify-center space-x-2.5 mr-2 ${
                      isPublic
                        ? 'bg-[#E6192E]/15 border-[#E6192E]'
                        : 'bg-[#141414] border-[#2B2B2B]'
                    }`}
                  >
                    <Ionicons
                      name="globe-outline"
                      size={18}
                      color={isPublic ? '#E6192E' : '#646464'}
                    />
                    <View>
                      <Text
                        className={`text-xs font-sans font-extrabold uppercase ${
                          isPublic ? 'text-[#F9F9F9]' : 'text-[#646464]'
                        }`}
                      >
                        Público
                      </Text>
                      <Text className="text-[10px] font-sans text-[#A7A7A7]">
                        En Comunidad
                      </Text>
                    </View>
                  </TouchableOpacity>

                  <TouchableOpacity accessibilityRole="button"
                    activeOpacity={0.8}
                    onPress={() => setIsPublic(false)}
                    className={`flex-1 py-3 px-4 rounded-2xl border flex-row items-center justify-center space-x-2.5 ${
                      !isPublic
                        ? 'bg-[#E6192E]/15 border-[#E6192E]'
                        : 'bg-[#141414] border-[#2B2B2B]'
                    }`}
                  >
                    <Ionicons
                      name="lock-closed-outline"
                      size={18}
                      color={!isPublic ? '#E6192E' : '#646464'}
                    />
                    <View>
                      <Text
                        className={`text-xs font-sans font-extrabold uppercase ${
                          !isPublic ? 'text-[#F9F9F9]' : 'text-[#646464]'
                        }`}
                      >
                        Privado
                      </Text>
                      <Text className="text-[10px] font-sans text-[#A7A7A7]">
                        Solo Mis Paquetes
                      </Text>
                    </View>
                  </TouchableOpacity>
                </View>
              </View>

              {/* CAMPO 4: Autos Seleccionados y Botón Principal para Buscar desde el Catálogo */}
              <View className="mb-12">
                <View className="flex-row justify-between items-center mb-3">
                  <Text className="text-xs font-sans text-[#F9F9F9] font-bold uppercase tracking-wider">
                    4. Vehículos Incluidos ({selectedItems.length}) *
                  </Text>
                  {selectedItems.length > 0 ? (
                    <Text className="text-xs font-sans text-[#E6192E] font-bold">
                      {selectedItems.length >= 2 ? '✓ Mínimo alcanzado' : 'Falta 1 auto'}
                    </Text>
                  ) : null}
                </View>

                {/* BOTÓN MUCHO MÁS GRANDE QUE LLEVA DIRECTAMENTE AL CATÁLOGO */}
                <TouchableOpacity accessibilityRole="button"
                  onPress={() => setShowCatalogPicker(true)}
                  activeOpacity={0.85}
                  className="bg-[#E6192E] active:bg-[#B80F1E] py-5 px-6 rounded-2xl flex-row items-center justify-center space-x-3 shadow-2xl border border-[#E6192E] mb-5"
                >
                  <Ionicons name="search" size={24} color="#FFFFFF" />
                  <Text className="text-white font-sans text-base font-extrabold uppercase tracking-wider">
                    BUSCAR AUTOS DESDE EL CATÁLOGO
                  </Text>
                </TouchableOpacity>

                {/* LISTA DE AUTOS AGREGADOS CON TARJETAS IDÉNTICAS AL CATÁLOGO */}
                {selectedItems.length === 0 ? (
                  <View className="bg-[#141414]/60 border border-[#262626] p-6 rounded-2xl items-center justify-center py-8">
                    <Ionicons name="car-sport-outline" size={36} color="#646464" style={{ marginBottom: 8 }} />
                    <Text className="text-xs font-sans text-[#A7A7A7] text-center leading-relaxed">
                      Presiona el botón rojo grande de arriba para explorar el catálogo con filtros y agregar vehículos.
                    </Text>
                  </View>
                ) : (
                  <View className="space-y-4">
                    <Text className="text-[11px] font-sans font-bold text-[#A7A7A7] uppercase tracking-wider mb-2">
                      Autos Agregados al Paquete ({selectedItems.length}):
                    </Text>
                    {selectedItems.map((item, idx) => {
                      const constructedGm: GroupedVehicleModel = item.groupedModel || {
                        id: `${item.brand}-${item.model}`,
                        brand: item.brand,
                        model: item.model,
                        minYear: item.year || 0,
                        maxYear: item.year || 0,
                        totalVariants: item.total_variants || 0,
                        averageRating: item.rating || 0,
                        reviewCount: item.reviews_count || 0,
                        representativeVehicle: {
                          id: `${item.brand}-${item.model}-rep`,
                          sii_code: '0',
                          year: item.year || 0,
                          brand: item.brand,
                          model: item.model,
                          valuation_year: 0,
                          vehicle_type: item.vehicle_type || null,
                          fuel_type: item.fuel_type || null,
                          image_url: (item as any).image_url,
                          image_credit: (item as any).image_credit,
                        },
                      };

                      return (
                        <View key={`${item.brand}-${item.model}-${idx}`} className="relative mb-3">
                          <VehicleCard groupedModel={constructedGm} onPress={() => {}} />

                          {/* Botón de Quitar flotante sobre la tarjeta del auto */}
                          <TouchableOpacity accessibilityRole="button"
                            onPress={() => handleRemoveItem(idx)}
                            activeOpacity={0.8}
                            className="absolute top-3 right-3 bg-[#E6192E] active:bg-[#B80F1E] px-3.5 py-1.5 rounded-full flex-row items-center space-x-1 shadow-lg z-30 border border-[#E6192E]"
                          >
                            <Ionicons name="trash-outline" size={14} color="#FFFFFF" />
                            <Text className="text-xs font-sans font-extrabold text-white uppercase">Quitar</Text>
                          </TouchableOpacity>
                        </View>
                      );
                    })}
                  </View>
                )}
              </View>
            </ScrollView>
          </LinearGradient>
        ) : (
          /* VISTA 2: NAVEGACIÓN COMPLETA DEL CATÁLOGO CON TODOS SUS FILTROS Y TARJETAS */
          <LinearGradient
            colors={['#121212', '#080808', '#000000']}
            start={{ x: 0, y: 0 }}
            end={{ x: 0, y: 1 }}
            style={{ flex: 1 }}
          >
            {/* Header del Catálogo de Selección */}
            <View className="pt-6 pb-3 px-4 border-b border-[#262626] flex-row items-center justify-between bg-[#000000]">
              <TouchableOpacity accessibilityRole="button"
                onPress={() => setShowCatalogPicker(false)}
                className="flex-row items-center space-x-1 py-1"
              >
                <Ionicons name="chevron-back" size={24} color="#E6192E" />
                <Text className="text-[#E6192E] font-sans font-bold text-base">Volver</Text>
              </TouchableOpacity>
            </View>

            <View className="flex-1 px-4 pt-3">
              {/* Buscador Grande con Botón de Filtros al lado con Separación */}
              <View className="flex-row items-center justify-between space-x-3 mb-3">
                {/* Input de Búsqueda Grande con margen */}
                <View className="flex-1 bg-[#141414] border border-[#2B2B2B] rounded-2xl px-4 py-3.5 flex-row items-center shadow-md mr-2">
                  <Ionicons name="search" size={20} color="#E6192E" style={{ marginRight: 8 }} />
                  <TextInput
                    value={pickerSearch}
                    onChangeText={(val) => {
                      setPickerSearch(val);
                      setLoadingCatalog(true);
                    }}
                    placeholder="Buscar por marca o modelo..."
                    placeholderTextColor="#646464"
                    className="flex-1 text-base font-sans text-[#F9F9F9] p-0"
                  />
                  {pickerSearch ? (
                    <TouchableOpacity accessibilityLabel="Limpiar búsqueda" accessibilityRole="button" onPress={() => setPickerSearch('')}>
                      <Ionicons name="close-circle" size={18} color="#A7A7A7" />
                    </TouchableOpacity>
                  ) : null}
                </View>

                {/* Botón Filtros al lado con separación limpia */}
                <TouchableOpacity accessibilityRole="button"
                  onPress={() => setShowAdvancedFilterModal(true)}
                  className={`py-3.5 px-4 rounded-2xl border flex-row items-center space-x-1.5 shadow-md ${
                    countActiveFilters() > 0 ? 'bg-[#E6192E] border-[#E6192E]' : 'bg-[#141414] border-[#2B2B2B]'
                  }`}
                >
                  <Ionicons name="options-outline" size={18} color={countActiveFilters() > 0 ? '#FFFFFF' : '#A7A7A7'} />
                  <Text className={`text-xs font-sans font-extrabold ${countActiveFilters() > 0 ? 'text-white' : 'text-[#A7A7A7]'}`}>
                    Filtros {countActiveFilters() > 0 ? `(${countActiveFilters()})` : ''}
                  </Text>
                </TouchableOpacity>
              </View>

              {/* Carrusel de Marcas MUCHO MÁS GRANDE Y CÓMODO */}
              <View className="mb-4">
                <ScrollView horizontal showsHorizontalScrollIndicator={false} className="flex-row space-x-2">
                  {BRANDS_LIST.map((b) => {
                    const isSelected = pickerSelectedBrand === b;
                    return (
                      <TouchableOpacity accessibilityRole="button"
                        key={b}
                        onPress={() => {
                          setPickerSelectedBrand(b);
                          setLoadingCatalog(true);
                        }}
                        className={`px-6 py-3.5 rounded-2xl border mr-3 shadow-md ${
                          isSelected ? 'bg-[#E6192E] border-[#E6192E]' : 'bg-[#141414] border-[#2B2B2B]'
                        }`}
                      >
                        <Text className={`text-base font-sans ${isSelected ? 'text-white font-extrabold' : 'text-[#A7A7A7] font-semibold'}`}>
                          {b}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              </View>

              {/* Lista Principal de Vehículos del Catálogo con OpiCarLoader idéntico al catálogo */}
              {loadingCatalog && catalogPage === 1 ? (
                <OpiCarLoader message="Cargando vehículos del catálogo..." type="skeleton" />
              ) : (
                <FlatList
                  data={catalogModels}
                  keyExtractor={(gm) => `${gm.brand}-${gm.model}`}
                  showsVerticalScrollIndicator={false}
                  contentContainerStyle={{ paddingBottom: 110 }}
                  renderItem={({ item: gm }) => {
                    const isSelected = selectedItems.some(
                      (item) =>
                        item.brand.toUpperCase() === gm.brand.toUpperCase() &&
                        item.model.toUpperCase() === gm.model.toUpperCase()
                    );

                    return (
                      <View className="relative mb-1">
                        <VehicleCard
                          groupedModel={gm}
                          onPress={() => handleToggleItemSelection(gm)}
                        />

                        {/* Overlay Badge de Selección por encima de la tarjeta del catálogo */}
                        <TouchableOpacity accessibilityRole="button"
                          onPress={() => handleToggleItemSelection(gm)}
                          activeOpacity={0.8}
                          className={`absolute top-3 right-3 px-3 py-1.5 rounded-full border flex-row items-center space-x-1 shadow-lg z-30 ${
                            isSelected
                              ? 'bg-[#E6192E] border-[#E6192E]'
                              : 'bg-[#141414]/90 border-[#383838]'
                          }`}
                        >
                          <Ionicons
                            name={isSelected ? 'checkmark-circle' : 'add-circle-outline'}
                            size={14}
                            color="#FFFFFF"
                          />
                          <Text className="text-xs font-sans font-extrabold text-white uppercase">
                            {isSelected ? '✓ Añadido' : '+ Agregar'}
                          </Text>
                        </TouchableOpacity>
                      </View>
                    );
                  }}
                  onEndReached={() => {
                    if (hasMoreCatalog && !loadingCatalog) {
                      const nextPage = catalogPage + 1;
                      setCatalogPage(nextPage);
                      fetchCatalogVehicles(nextPage, pickerSearch, pickerSelectedBrand, advancedFilters);
                    }
                  }}
                  onEndReachedThreshold={0.4}
                />
              )}
            </View>

            {/* BARRA ADHESIVA INFERIOR CON SEPARACIÓN Y CHECKMARK SIMPLE */}
            <View className="absolute bottom-0 left-0 right-0 bg-[#141414]/95 border-t border-[#2B2B2B] p-4 flex-row items-center justify-between shadow-2xl z-50">
              <View className="flex-row items-center space-x-4">
                <View className="w-10 h-10 rounded-full bg-[#E6192E] items-center justify-center shadow-lg mr-3">
                  <Text className="text-white font-sans font-extrabold text-base">
                    {selectedItems.length}
                  </Text>
                </View>
                <Text className="text-sm font-sans font-extrabold text-[#F9F9F9] uppercase tracking-wider">
                  Seleccionados: {selectedItems.length} {selectedItems.length === 1 ? 'auto' : 'autos'}
                </Text>
              </View>

              <TouchableOpacity accessibilityRole="button"
                onPress={() => setShowCatalogPicker(false)}
                className="bg-[#E6192E] active:bg-[#B80F1E] px-6 py-3 rounded-2xl flex-row items-center space-x-2 shadow-xl"
              >
                <Ionicons name="checkmark-sharp" size={18} color="#FFFFFF" />
                <Text className="text-white font-sans text-xs font-extrabold uppercase tracking-wider">
                  LISTO ({selectedItems.length})
                </Text>
              </TouchableOpacity>
            </View>
          </LinearGradient>
        )}

        {/* Modal de Filtros Avanzados para el Selector del Catálogo */}
        <AdvancedFilterModal
          visible={showAdvancedFilterModal}
          filters={advancedFilters || DEFAULT_FILTERS}
          onClose={() => setShowAdvancedFilterModal(false)}
          onApplyFilters={(filters) => {
            setAdvancedFilters(filters);
            setShowAdvancedFilterModal(false);
          }}
          onResetFilters={() => setAdvancedFilters(DEFAULT_FILTERS)}
        />

        {/* Ventana Emergente Estilizada OpiCar */}
        <OpiCarAlertModal
          {...alertConfig}
          onClose={() => setAlertConfig((prev) => ({ ...prev, visible: false }))}
        />
      </View>
    </Modal>
  );
};
