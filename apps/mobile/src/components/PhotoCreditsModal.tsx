import { fetchAllRows } from '../lib/pagination';
import { ServiceErrorNotice } from './ServiceErrorNotice';
import { errorMessage } from '../lib/serviceErrors';
import React, { useEffect, useState } from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  Image,
  ActivityIndicator,
  Linking,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { supabase } from '../lib/supabase';
import { toTitleCase } from '../utils/formatters';

interface PhotoCreditItem {
  id: string;
  brand: string;
  model: string;
  image_url: string;
  image_credit?: string | null;
  image_source_url?: string | null;
  image_license?: string | null;
  image_license_url?: string | null;
  image_changes?: string | null;
}

interface PhotoCreditsModalProps {
  visible: boolean;
  onClose: () => void;
}

export const PhotoCreditsModal: React.FC<PhotoCreditsModalProps> = ({
  visible,
  onClose,
}) => {
  const [serviceError,setServiceError] = useState('');
  const [credits, setCredits] = useState<PhotoCreditItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    if (visible) {
      fetchPhotoCredits();
    }
  }, [visible]);

  const fetchPhotoCredits = async () => {
    setLoading(true);
    try {
      setServiceError('');
      const data = await fetchAllRows<PhotoCreditItem>((from,to) => supabase.rpc('get_photo_credits').range(from,to), 'No se pudieron cargar las atribuciones.');
      setCredits(data);

    } catch (err) {
      setServiceError(errorMessage(err,'No se pudieron cargar las atribuciones.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent={false}
      statusBarTranslucent={true}
      presentationStyle="fullScreen"
      onRequestClose={onClose}
    >
      <View style={{ flex: 1, backgroundColor: '#000000' }}>
        {/* Top Header */}
        <View className="bg-[#000000] pt-12 pb-3 px-5 border-b border-[#262626] flex-row items-center justify-between z-10">
          <View className="flex-row items-center space-x-2">
            <Ionicons name="camera-outline" size={20} color="#E6192E" style={{ marginRight: 6 }} />
            <Text className="text-base font-bold font-sans text-[#F9F9F9]">
              CRÉDITOS Y LICENCIAS DE FOTOS
            </Text>
          </View>

          <TouchableOpacity accessibilityRole="button"
            accessibilityLabel="Cerrar" onPress={onClose}
            className="w-8 h-8 rounded-full bg-[#141414] border border-[#262626] items-center justify-center"
          >
            <Ionicons name="close" size={18} color="#A7A7A7" />
          </TouchableOpacity>
        </View>

        <LinearGradient
          colors={['#121212', '#080808', '#000000']}
          start={{ x: 0, y: 0 }}
          end={{ x: 0, y: 1 }}
          style={{ flex: 1 }}
        >
          <ScrollView
            className="flex-1 px-4 pt-4"
            contentContainerStyle={{ paddingBottom: 60 }}
            showsVerticalScrollIndicator={false}
          >
            {/* Nota de Licencia Creative Commons / Wikimedia */}
            <View className="bg-[#141414] border border-[#262626] p-4 rounded-2xl mb-5">
              <View className="flex-row items-center mb-2">
                <Ionicons name="information-circle-outline" size={18} color="#E6192E" style={{ marginRight: 6 }} />
                <Text className="text-xs font-bold font-sans text-[#F9F9F9] uppercase tracking-wide">
                  Atribución Wikimedia Commons
                </Text>
              </View>
              <Text className="text-xs font-sans text-[#A7A7A7] leading-relaxed">
                Cada fotografía conserva la atribución y licencia registradas. Consulta su fuente original para conocer las condiciones de uso. Las atribuciones incompletas requieren revisión.
              </Text>
            </View>

            <ServiceErrorNotice message={serviceError} onRetry={fetchPhotoCredits} />
            {loading ? (
              <View className="py-20 items-center justify-center">
                <ActivityIndicator size="large" color="#E6192E" />
                <Text className="text-xs font-sans text-[#A7A7A7] mt-3">Cargando atribuciones de imágenes...</Text>
              </View>
            ) : credits.length === 0 ? (
              <View className="bg-[#141414] border border-[#262626] p-8 rounded-2xl items-center my-6">
                <Ionicons name="images-outline" size={40} color="#646464" style={{ marginBottom: 12 }} />
                <Text className="text-sm font-sans font-bold text-[#F9F9F9] text-center mb-1">
                  No hay fotos asignadas aún
                </Text>
                <Text className="text-xs font-sans text-[#A7A7A7] text-center">
                  Las imágenes de referencia aprobadas aparecerán aquí junto a sus autores correspondientes.
                </Text>
              </View>
            ) : (
              <View className="space-y-3">
                {credits.map((item) => (
                  <View
                    key={item.id}
                    className="bg-[#141414] border border-[#262626] p-3.5 rounded-2xl mb-3 flex-row items-center space-x-3.5"
                  >
                    {/* Miniatura de la imagen */}
                    <View className="w-16 h-16 rounded-xl bg-[#000000] border border-[#262626] overflow-hidden justify-center items-center mr-3">
                      <Image
                        source={{ uri: item.image_url.split('?')[0] }}
                        style={{ width: '100%', height: '100%' }}
                        resizeMode="cover"
                      />
                    </View>

                    {/* Texto de Información y Atribución */}
                    <View className="flex-1">
                      <Text className="text-sm font-bold font-sans text-[#F9F9F9] mb-1">
                        {toTitleCase(item.brand)} {item.model}
                      </Text>

                      <View className="flex-row items-start">
                        <Ionicons name="person-outline" size={12} color="#E6192E" style={{ marginTop: 2, marginRight: 4 }} />
                        <Text className="text-xs font-sans text-[#A7A7A7] flex-1 leading-snug">
                          {item.image_credit || 'Autor pendiente de verificar'}
                        </Text>
                      </View>
                      <Text className="text-xs text-[#A7A7A7] mt-1">{item.image_license || 'Licencia pendiente de verificar'}</Text>
                      {!!item.image_changes && <Text className="text-xs text-[#A7A7A7]">{item.image_changes}</Text>}
                      {[
                        {url:item.image_source_url,label:'Ver fuente original'},
                        {url:item.image_license_url,label:'Ver licencia'},
                      ].filter(link=>link.url && /^https?:\/\//i.test(link.url)).map(link=>(
                        <TouchableOpacity key={link.label} accessibilityRole="link" accessibilityLabel={link.label}
                          onPress={()=>{ void Linking.openURL(link.url!).catch(()=>setServiceError('No se pudo abrir el enlace.')); }} className="mt-2">
                          <Text className="text-xs text-[#FF8794]">{link.label}</Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </View>
                ))}
              </View>
            )}
          </ScrollView>
        </LinearGradient>
      </View>
    </Modal>
  );
};
