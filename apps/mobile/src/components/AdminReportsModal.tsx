import { appAlert as Alert } from '../components/AlertProvider';
import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  Modal,
  TouchableOpacity,
  ActivityIndicator,
  ScrollView,
  RefreshControl,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ReviewReport } from '../types/vehicle';
import { reviewService } from '../services/reviewService';
import { formatModelName, toTitleCase } from '../utils/formatters';

interface AdminReportsModalProps {
  visible: boolean;
  onClose: () => void;
}

export const AdminReportsModal: React.FC<AdminReportsModalProps> = ({ visible, onClose }) => {
  const [reports, setReports] = useState<ReviewReport[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [processingId, setProcessingId] = useState<string | null>(null);

  const fetchReports = useCallback(async () => {
    setLoading(true);
    try { setReports(await reviewService.getPendingReports()); }
    catch { Alert.alert('No se pudieron cargar los reportes','Revisa la conexión e inténtalo nuevamente.'); }
    finally { setLoading(false); }
  }, []);

  const handleRefresh = async () => {
    setRefreshing(true);
    await fetchReports();
    setRefreshing(false);
  };

  useEffect(() => {
    if (visible) {
      fetchReports();
    }
  }, [visible, fetchReports]);

  // Desestimar el reporte (marcar como ignorado)
  const handleDismiss = async (reportId: string) => {
    setProcessingId(reportId);
    const success = await reviewService.dismissReport(reportId);
    setProcessingId(null);

    if (success) {
      setReports((prev) => prev.filter((r) => r.id !== reportId));
    } else {
      Alert.alert('Error', 'No se pudo desestimar el reporte.');
    }
  };

  // Borrar la reseña reportada
  const handleDeleteReview = async (report: ReviewReport) => {
    const reviewId = report.review_id || report.reviews?.id;
    if (!reviewId) {
      Alert.alert('Error', 'No se encontró la reseña asociada a este reporte.');
      return;
    }

    Alert.alert(
      'Eliminar Reseña Reportada',
      '¿Estás seguro de que deseas eliminar permanentemente esta reseña de la plataforma?',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Eliminar Reseña',
          style: 'destructive',
          onPress: async () => {
            setProcessingId(report.id);
            const success = await reviewService.deleteReview(reviewId);
            setProcessingId(null);

            if (success) {
              // Remover todos los reportes referentes a esa misma reseña
              setReports((prev) => prev.filter((r) => r.review_id !== reviewId));
              Alert.alert('Reseña Eliminada', 'La reseña reportada ha sido eliminada con éxito.');
            } else {
              Alert.alert('Error', 'No se pudo eliminar la reseña.');
            }
          },
        },
      ]
    );
  };

  return (
    <Modal animationType="slide" transparent={true} visible={visible} onRequestClose={onClose}>
      <View className="flex-1 justify-end bg-black/80">
        <View className="bg-[#1C1C1E] border-t border-[#333333] rounded-t-3xl p-5 max-h-[90%] flex-1 mt-14">
          {/* Header */}
          <View className="flex-row justify-between items-center pb-4 border-b border-[#333333] mb-4">
            <View className="flex-row items-center space-x-2">
              <Ionicons name="shield-checkmark" size={20} color="#E6192E" />
              <View>
                <Text className="text-base font-bold font-sans text-[#F9F9F9]">
                  Panel de Moderación
                </Text>
                <Text className="text-xs font-mono text-[#A7A7A7]">
                  {reports.length} {reports.length === 1 ? 'reporte pendiente' : 'reportes pendientes'}
                </Text>
              </View>
            </View>

            <TouchableOpacity accessibilityRole="button"
              accessibilityLabel="Cerrar" onPress={onClose}
              className="w-8 h-8 rounded-full bg-[#333333] items-center justify-center"
            >
              <Ionicons name="close" size={18} color="#F9F9F9" />
            </TouchableOpacity>
          </View>

          {/* Contenido principal */}
          {loading ? (
            <View className="flex-1 justify-center items-center py-12">
              <ActivityIndicator size="large" color="#E6192E" />
              <Text className="text-xs font-mono text-[#A7A7A7] mt-3">
                Cargando reportes pendientes...
              </Text>
            </View>
          ) : reports.length === 0 ? (
            <View className="flex-1 justify-center items-center py-12 px-4">
              <Ionicons name="checkmark-circle-outline" size={48} color="#2A9D8F" />
              <Text className="text-sm font-mono font-bold text-[#F9F9F9] mt-3 text-center">
                ¡Sin Reportes Pendientes!
              </Text>
              <Text className="text-xs font-mono text-[#A7A7A7] text-center mt-1">
                Todas las reseñas publicadas se encuentran limpias y sin incidencias reportadas.
              </Text>
            </View>
          ) : (
            <ScrollView
              showsVerticalScrollIndicator={false}
              refreshControl={
                <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor="#E6192E" />
              }
              className="space-y-4"
            >
              {reports.map((rep) => {
                const reviewObj = rep.reviews;
                const vehicleObj = reviewObj?.vehicles;
                const reviewAuthor = reviewObj?.profiles?.display_name || 'Conductor';
                const reporterName = rep.profiles?.display_name || 'Usuario';
                const isProcessing = processingId === rep.id;

                const vehicleTitle = vehicleObj
                  ? `${toTitleCase(vehicleObj.brand || '')} ${formatModelName(vehicleObj.brand || '', vehicleObj.model || '', vehicleObj.version)} (${vehicleObj.year || 'N/A'})`
                  : 'Vehículo N/A';

                return (
                  <View
                    key={rep.id}
                    className="bg-[#333333]/50 border border-[#333333] p-4 rounded-2xl mb-4"
                  >
                    {/* Header del Reporte */}
                    <View className="flex-row items-center justify-between mb-2">
                      <View className="bg-[#C1121F]/20 border border-[#C1121F]/40 px-2.5 py-1 rounded-lg self-start">
                        <Text className="text-[10px] font-mono font-bold text-[#C1121F] uppercase">
                          MOTIVO: {rep.reason}
                        </Text>
                      </View>

                      <Text className="text-[10px] font-mono text-[#646464]">
                        {new Date(rep.created_at).toLocaleDateString('es-CL')}
                      </Text>
                    </View>

                    {/* Detalle del reporte */}
                    {rep.details ? (
                      <View className="bg-[#000000]/40 p-2.5 rounded-lg border border-[#333333] mb-3">
                        <Text className="text-[10px] font-mono text-[#C1121F] font-bold">
                          Comentario del reportero ({reporterName}):
                        </Text>
                        <Text className="text-xs text-[#F9F9F9] mt-0.5 font-sans">
                          "{rep.details}"
                        </Text>
                      </View>
                    ) : (
                      <Text className="text-[10px] font-mono text-[#A7A7A7] mb-3">
                        Reportado por: {reporterName} (Sin comentarios adicionales)
                      </Text>
                    )}

                    {/* Caja de la Reseña Afectada */}
                    <View className="bg-[#1C1C1E] p-3 rounded-xl border border-[#333333] mb-3">
                      <Text className="text-[10px] font-mono text-[#C1121F] font-bold uppercase mb-1">
                        RESEÑA AFECTADA — {vehicleTitle}
                      </Text>

                      <View className="flex-row justify-between items-center mb-1">
                        <Text className="text-xs font-mono font-bold text-[#F9F9F9]">
                          Autor: {reviewAuthor}
                        </Text>
                        <View className="flex-row space-x-0.5">
                          {[1, 2, 3, 4, 5].map((st) => (
                            <Ionicons
                              key={st}
                              name={st <= (reviewObj?.rating || 5) ? 'star' : 'star-outline'}
                              size={10}
                              color="#FFB703"
                            />
                          ))}
                        </View>
                      </View>

                      <Text className="text-xs text-[#A7A7A7] leading-relaxed italic">
                        "{reviewObj?.body ? reviewObj.body.replace(/^\[GENERAL\]\s*/i, '') : 'Reseña no disponible'}"
                      </Text>
                    </View>

                    {/* Botones de Acción Admin */}
                    {isProcessing ? (
                      <ActivityIndicator size="small" color="#C1121F" className="py-2" />
                    ) : (
                      <View className="flex-row space-x-2">
                        <TouchableOpacity accessibilityRole="button"
                          onPress={() => handleDismiss(rep.id)}
                          className="flex-1 bg-[#333333] border border-[#646464] py-2.5 rounded-xl items-center flex-row justify-center space-x-1"
                        >
                          <Ionicons name="checkmark-circle-outline" size={14} color="#A7A7A7" />
                          <Text className="text-xs font-mono font-bold text-[#A7A7A7]">
                            DESESTIMAR
                          </Text>
                        </TouchableOpacity>

                        <TouchableOpacity accessibilityRole="button"
                          onPress={() => handleDeleteReview(rep)}
                          className="flex-1 bg-[#C1121F] py-2.5 rounded-xl items-center flex-row justify-center space-x-1"
                        >
                          <Ionicons name="trash-outline" size={14} color="#FFFFFF" />
                          <Text className="text-xs font-mono font-bold text-white">
                            BORRAR RESEÑA
                          </Text>
                        </TouchableOpacity>
                      </View>
                    )}
                  </View>
                );
              })}
            </ScrollView>
          )}
        </View>
      </View>
    </Modal>
  );
};
