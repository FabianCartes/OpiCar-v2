import { appAlert as Alert } from './AlertProvider';
import React, { useState, useEffect } from 'react';
import {
  Modal,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  FlatList,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { vehicleService } from '../services/vehicleService';
import { toTitleCase } from '../utils/formatters';

interface AllBrandsModalProps {
  visible: boolean;
  selectedBrand: string;
  onClose: () => void;
  onSelectBrand: (brand: string) => void;
}

export const AllBrandsModal: React.FC<AllBrandsModalProps> = ({
  visible,
  selectedBrand,
  onClose,
  onSelectBrand,
}) => {
  const [brands, setBrands] = useState<string[]>([]);
  const [search, setSearch] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    if (visible) {
      setLoading(true);
      vehicleService.getAllBrands().then((list) => {
        setBrands(list);
      }).catch(()=>Alert.alert('No se pudieron cargar las marcas','Revisa la conexión e inténtalo nuevamente.'))
        .finally(()=>setLoading(false));
    }
  }, [visible]);

  const filteredBrands = brands.filter((b) =>
    b.toLowerCase().includes(search.trim().toLowerCase())
  );

  const handleSelect = (brandName: string) => {
    onSelectBrand(brandName);
    onClose();
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent={true}
      onRequestClose={onClose}
    >
      <View className="flex-1 bg-black/80 justify-end">
        <View className="bg-[#121212] border-t border-[#262626] rounded-t-3xl h-[85%] px-5 pt-4 pb-6">
          {/* Header del Modal */}
          <View className="flex-row justify-between items-center pb-3 border-b border-[#262626] mb-4">
            <View className="flex-row items-center space-x-2">
              <View className="w-8 h-8 rounded-xl bg-[#E6192E]/15 border border-[#E6192E]/40 items-center justify-center mr-2">
                <Ionicons name="grid-outline" size={16} color="#E6192E" />
              </View>
              <View>
                <Text className="text-base font-bold font-sans text-[#F9F9F9]">
                  Catálogo de Marcas
                </Text>
                <Text className="text-xs font-sans text-[#A7A7A7]">
                  {brands.length ? `${brands.length} marcas disponibles` : 'Cargando...'}
                </Text>
              </View>
            </View>

            <TouchableOpacity accessibilityRole="button"
              accessibilityLabel="Cerrar" onPress={onClose}
              className="bg-[#262626] w-8 h-8 rounded-full items-center justify-center"
            >
              <Ionicons name="close" size={18} color="#A7A7A7" />
            </TouchableOpacity>
          </View>

          {/* Buscador de Marcas */}
          <View className="mb-4">
            <View className="bg-[#141414] border border-[#262626] focus:border-[#E6192E] rounded-2xl px-4 py-2.5 flex-row items-center">
              <Ionicons name="search-outline" size={16} color="#646464" style={{ marginRight: 8 }} />
              <TextInput
                value={search}
                onChangeText={setSearch}
                placeholder="Buscar marca (ej. Toyota, Audi, BYD)..."
                placeholderTextColor="#525252"
                className="flex-1 text-[#F9F9F9] font-sans text-sm p-0"
                autoCapitalize="words"
              />
              {search ? (
                <TouchableOpacity accessibilityLabel="Limpiar búsqueda" accessibilityRole="button" onPress={() => setSearch('')}>
                  <Ionicons name="close-circle" size={16} color="#646464" />
                </TouchableOpacity>
              ) : null}
            </View>
          </View>

          {/* Botón Opción "Todas las marcas" */}
          <TouchableOpacity accessibilityRole="button"
            onPress={() => handleSelect('Todas')}
            className={`p-3.5 rounded-2xl border mb-3 flex-row justify-between items-center ${
              selectedBrand === 'Todas'
                ? 'bg-[#E6192E] border-[#E6192E]'
                : 'bg-[#141414] border-[#262626]'
            }`}
          >
            <View className="flex-row items-center space-x-2">
              <Ionicons
                name="car-outline"
                size={18}
                color={selectedBrand === 'Todas' ? '#FFFFFF' : '#E6192E'}
                style={{ marginRight: 8 }}
              />
              <Text
                className={`text-sm font-sans font-bold ${
                  selectedBrand === 'Todas' ? 'text-white' : 'text-[#F9F9F9]'
                }`}
              >
                Todas las marcas
              </Text>
            </View>

            {selectedBrand === 'Todas' ? (
              <Ionicons name="checkmark-circle" size={18} color="#FFFFFF" />
            ) : null}
          </TouchableOpacity>

          {/* Lista Grilla de Marcas */}
          {loading ? (
            <View className="flex-1 justify-center items-center py-12">
              <ActivityIndicator size="large" color="#E6192E" />
              <Text className="text-xs font-sans text-[#A7A7A7] mt-3">
                Cargando 261 marcas...
              </Text>
            </View>
          ) : (
            <FlatList
              data={filteredBrands}
              keyExtractor={(item) => item}
              numColumns={2}
              columnWrapperStyle={{ justifyContent: 'space-between' }}
              showsVerticalScrollIndicator={false}
              renderItem={({ item }) => {
                const isSelected = selectedBrand.toUpperCase() === item.toUpperCase();
                const displayName = toTitleCase(item);

                return (
                  <TouchableOpacity accessibilityRole="button"
                    onPress={() => handleSelect(item)}
                    activeOpacity={0.7}
                    className={`w-[48.5%] p-3 rounded-2xl border mb-2.5 flex-row justify-between items-center ${
                      isSelected
                        ? 'bg-[#E6192E] border-[#E6192E]'
                        : 'bg-[#141414] border-[#262626] active:border-[#E6192E]'
                    }`}
                  >
                    <Text
                      className={`text-xs font-sans flex-1 pr-1 ${
                        isSelected ? 'text-white font-bold' : 'text-[#F9F9F9] font-medium'
                      }`}
                      numberOfLines={1}
                    >
                      {displayName}
                    </Text>

                    {isSelected ? (
                      <Ionicons name="checkmark-circle" size={14} color="#FFFFFF" />
                    ) : null}
                  </TouchableOpacity>
                );
              }}
              ListEmptyComponent={
                <View className="py-12 items-center">
                  <Text className="text-sm font-sans text-[#A7A7A7]">
                    No se encontraron marcas para "{search}"
                  </Text>
                </View>
              }
            />
          )}
        </View>
      </View>
    </Modal>
  );
};
