import React, { useState, useEffect } from 'react';
import {
  Modal,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { packageService, PackageVehicleItem, VehiclePackage } from '../services/packageService';
import { vehicleService } from '../services/vehicleService';
import { GroupedVehicleModel } from '../types/vehicle';
import { toTitleCase } from '../utils/formatters';

interface CreatePackageModalProps {
  visible: boolean;
  userId?: string;
  authorName?: string;
  editingPackage?: VehiclePackage | null;
  onClose: () => void;
  onPackageCreated: () => void;
}

export const CreatePackageModal: React.FC<CreatePackageModalProps> = ({
  visible,
  userId,
  authorName = 'Conductor',
  editingPackage = null,
  onClose,
  onPackageCreated,
}) => {
  const [title, setTitle] = useState<string>('');
  const [description, setDescription] = useState<string>('');
  const [selectedItems, setSelectedItems] = useState<PackageVehicleItem[]>([]);
  const [submitting, setSubmitting] = useState<boolean>(false);

  useEffect(() => {
    if (visible) {
      if (editingPackage) {
        setTitle(editingPackage.title || '');
        setDescription(editingPackage.description || '');
        setSelectedItems(editingPackage.items || []);
      } else {
        setTitle('');
        setDescription('');
        setSelectedItems([]);
      }
    }
  }, [visible, editingPackage]);

  // Búsqueda y Selección FÁCIL de vehículos para agregar al paquete
  const [search, setSearch] = useState<string>('');
  const [pickerBrand, setPickerBrand] = useState<string>('Todas');
  const [searchResults, setSearchResults] = useState<GroupedVehicleModel[]>([]);
  const [searching, setSearching] = useState<boolean>(false);

  const POPULAR_BRANDS_PICKER = [
    'Todas',
    'Toyota',
    'Hyundai',
    'Suzuki',
    'Chevrolet',
    'Kia',
    'Nissan',
    'Ford',
    'Peugeot',
    'Volkswagen',
    'Honda',
  ];

  // Cargar automáticamente sugerencias de modelos según marca seleccionada o búsqueda
  useEffect(() => {
    let isMounted = true;
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await vehicleService.getGroupedVehicles({
          brand: pickerBrand !== 'Todas' ? pickerBrand : undefined,
          search: search.trim() || undefined,
          page: 1,
          limit: 16,
        });
        if (isMounted) {
          setSearchResults(res.groupedModels);
        }
      } catch (e) {
        console.error('Error searching models for package:', e);
      } finally {
        if (isMounted) setSearching(false);
      }
    }, 250);

    return () => {
      isMounted = false;
      clearTimeout(timer);
    };
  }, [search, pickerBrand, visible]);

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
        { brand: gm.brand.trim(), model: gm.model.trim() },
      ]);
    }
  };

  const handleRemoveItem = (index: number) => {
    setSelectedItems((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleSubmit = async () => {
    if (!userId) {
      Alert.alert('Error', 'Debes estar autenticado para publicar un paquete.');
      return;
    }

    if (!title.trim()) {
      Alert.alert('Título Requerido', 'Por favor ingresa un nombre para el paquete (ej. "Baratos y Económicos").');
      return;
    }

    if (selectedItems.length < 2) {
      Alert.alert(
        'Insuficientes Vehículos',
        'Un paquete debe contener al menos 2 autos para ser publicado en la comunidad.'
      );
      return;
    }

    setSubmitting(true);

    let errorResult: string | null = null;

    if (editingPackage) {
      const res = await packageService.updatePackage(
        editingPackage.id,
        userId,
        title.trim(),
        description.trim(),
        selectedItems
      );
      errorResult = res.error;
    } else {
      const res = await packageService.createPackage(
        userId,
        authorName,
        title.trim(),
        description.trim(),
        selectedItems
      );
      errorResult = res.error;
    }

    setSubmitting(false);

    if (errorResult) {
      Alert.alert('Error', errorResult);
    } else {
      Alert.alert(
        editingPackage ? '¡Paquete Actualizado!' : '¡Paquete Publicado!',
        editingPackage
          ? 'Los cambios en tu paquete han sido guardados correctamente.'
          : 'Tu paquete ha sido publicado exitosamente para la comunidad de OpiCar.'
      );
      setTitle('');
      setDescription('');
      setSelectedItems([]);
      onPackageCreated();
      onClose();
    }
  };

  return (
    <Modal visible={visible} animationType="slide" transparent={true} onRequestClose={onClose}>
      <View className="flex-1 bg-black/80 justify-end">
        <View className="bg-[#141414] border-t border-[#262626] rounded-t-3xl p-6 max-h-[90%] flex-1 mt-12">
          {/* Header */}
          <View className="flex-row justify-between items-center pb-4 border-b border-[#262626] mb-4">
            <View className="flex-row items-center space-x-2">
              <Ionicons name="cube-outline" size={20} color="#C1121F" style={{ marginRight: 6 }} />
              <Text className="text-base font-bold font-sans text-[#F9F9F9]">
                {editingPackage ? 'EDITAR PAQUETE DE AUTOS' : 'CREAR PAQUETE DE AUTOS'}
              </Text>
            </View>

            <TouchableOpacity
              onPress={onClose}
              disabled={submitting}
              className="w-8 h-8 rounded-full bg-[#262626] items-center justify-center"
            >
              <Ionicons name="close" size={16} color="#A7A7A7" />
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} className="flex-1 space-y-4">
            {/* Título */}
            <View>
              <Text className="text-xs font-sans text-[#A7A7A7] font-medium mb-1.5">
                Nombre del Paquete *
              </Text>
              <TextInput
                value={title}
                onChangeText={setTitle}
                placeholder="ej. Baratos y económicos, SUVs Familiares..."
                placeholderTextColor="#646464"
                className="bg-[#0A0A0A] text-[#F9F9F9] font-sans text-sm px-4 py-3 rounded-xl border border-[#262626] focus:border-[#C1121F]"
              />
            </View>

            {/* Descripción */}
            <View className="mt-3">
              <Text className="text-xs font-sans text-[#A7A7A7] font-medium mb-1.5">
                Descripción (Opcional)
              </Text>
              <TextInput
                value={description}
                onChangeText={setDescription}
                placeholder="Explica qué necesidad o gusto satisface este grupo de autos..."
                placeholderTextColor="#646464"
                multiline
                numberOfLines={2}
                className="bg-[#0A0A0A] text-[#F9F9F9] font-sans text-sm px-4 py-3 rounded-xl border border-[#262626] focus:border-[#C1121F] min-h-[60px]"
              />
            </View>

            {/* Vehículos Seleccionados */}
            <View className="mt-3">
              <Text className="text-xs font-sans text-[#A7A7A7] font-medium mb-1.5">
                Vehículos Incluidos ({selectedItems.length}) *
              </Text>

              {selectedItems.length === 0 ? (
                <Text className="text-xs font-sans text-[#646464] italic mb-2">
                  Busca y agrega al menos 2 modelos abajo para armar tu paquete.
                </Text>
              ) : (
                <View className="flex-row flex-wrap gap-2 mb-3">
                  {selectedItems.map((item, idx) => (
                    <View
                      key={`${item.brand}-${item.model}-${idx}`}
                      className="bg-[#C1121F]/20 border border-[#C1121F]/60 px-3 py-1.5 rounded-xl flex-row items-center space-x-1.5 mr-1 mb-1"
                    >
                      <Text className="text-xs font-sans font-bold text-[#F9F9F9]">
                        {toTitleCase(item.brand)} {item.model}
                      </Text>
                      <TouchableOpacity onPress={() => handleRemoveItem(idx)}>
                        <Ionicons name="close-circle" size={16} color="#C1121F" style={{ marginLeft: 4 }} />
                      </TouchableOpacity>
                    </View>
                  ))}
                </View>
              )}

              {/* Buscador y Selector por Marcas */}
              <View className="bg-[#0A0A0A] border border-[#262626] rounded-xl p-3 mb-3">
                <Text className="text-[11px] font-sans text-[#A7A7A7] font-medium mb-2">
                  Seleccionar por Marca o Buscar:
                </Text>

                {/* Chips de Marcas */}
                <ScrollView horizontal showsHorizontalScrollIndicator={false} className="flex-row space-x-1.5 mb-2.5">
                  {POPULAR_BRANDS_PICKER.map((b) => {
                    const isSelected = pickerBrand === b;
                    return (
                      <TouchableOpacity
                        key={b}
                        onPress={() => setPickerBrand(b)}
                        className={`px-3 py-1 rounded-full border mr-1.5 ${
                          isSelected ? 'bg-[#C1121F] border-[#C1121F]' : 'bg-[#141414] border-[#262626]'
                        }`}
                      >
                        <Text
                          className={`text-xs font-sans ${
                            isSelected ? 'text-white font-bold' : 'text-[#A7A7A7]'
                          }`}
                        >
                          {b}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>

                {/* Input de Búsqueda */}
                <View className="bg-[#141414] border border-[#262626] rounded-xl px-3 py-2 flex-row items-center mb-3">
                  <Ionicons name="search" size={16} color="#646464" style={{ marginRight: 8 }} />
                  <TextInput
                    value={search}
                    onChangeText={setSearch}
                    placeholder="Filtrar modelo (ej. Hilux, Accent, Yaris...)"
                    placeholderTextColor="#646464"
                    className="flex-1 text-[#F9F9F9] font-sans text-xs p-0"
                  />
                  {search ? (
                    <TouchableOpacity onPress={() => setSearch('')}>
                      <Ionicons name="close-circle" size={16} color="#646464" />
                    </TouchableOpacity>
                  ) : null}
                </View>

                {/* Lista interactiva de modelos sugeridos (1-tap add/remove) */}
                {searching ? (
                  <ActivityIndicator size="small" color="#C1121F" className="py-4" />
                ) : searchResults.length > 0 ? (
                  <View className="max-h-48">
                    <ScrollView nestedScrollEnabled className="space-y-1">
                      {searchResults.map((gm) => {
                        const isAdded = selectedItems.some(
                          (item) =>
                            item.brand.toUpperCase() === gm.brand.toUpperCase() &&
                            item.model.toUpperCase() === gm.model.toUpperCase()
                        );

                        return (
                          <TouchableOpacity
                            key={`${gm.brand}-${gm.model}`}
                            onPress={() => handleToggleItemSelection(gm)}
                            className={`p-2.5 rounded-xl flex-row justify-between items-center mb-1.5 border ${
                              isAdded
                                ? 'bg-[#C1121F]/15 border-[#C1121F]'
                                : 'bg-[#141414] border-[#262626] active:bg-[#262626]'
                            }`}
                          >
                            <View className="flex-row items-center space-x-2">
                              <Ionicons
                                name={isAdded ? 'checkmark-circle' : 'add-circle-outline'}
                                size={18}
                                color={isAdded ? '#C1121F' : '#A7A7A7'}
                                style={{ marginRight: 6 }}
                              />
                              <Text className={`text-xs font-sans ${isAdded ? 'font-bold text-[#F9F9F9]' : 'text-[#A7A7A7]'}`}>
                                {toTitleCase(gm.brand)} {gm.model}
                              </Text>
                            </View>
                            <Text className={`text-[10px] font-sans font-bold uppercase ${isAdded ? 'text-[#C1121F]' : 'text-[#646464]'}`}>
                              {isAdded ? 'AÑADIDO ✓' : 'AGREGAR +'}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </ScrollView>
                  </View>
                ) : (
                  <Text className="text-xs font-sans text-[#646464] italic text-center py-2">
                    No se encontraron modelos para esta búsqueda.
                  </Text>
                )}
              </View>
            </View>
          </ScrollView>

          {/* Botones */}
          <View className="flex-row space-x-3 pt-4 border-t border-[#262626] mt-2">
            <TouchableOpacity
              onPress={onClose}
              disabled={submitting}
              className="flex-1 bg-[#262626] py-3.5 rounded-xl items-center mr-2"
            >
              <Text className="text-[#A7A7A7] font-sans text-xs font-bold uppercase">
                CANCELAR
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={handleSubmit}
              disabled={submitting}
              className="flex-1 bg-[#C1121F] active:bg-[#9E0D1B] py-3.5 rounded-xl items-center flex-row justify-center space-x-1.5"
            >
              {submitting ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <>
                  <Ionicons name="checkmark-sharp" size={16} color="#FFFFFF" />
                  <Text className="text-white font-sans text-xs font-bold uppercase">
                    PUBLICAR PAQUETE
                  </Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
};
