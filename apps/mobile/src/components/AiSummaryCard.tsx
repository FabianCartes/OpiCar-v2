import React from 'react';
import { View, Text, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AISummary } from '../types/vehicle';

interface AiSummaryCardProps {
  summary: AISummary | null;
  loading: boolean;
}

export const AiSummaryCard: React.FC<AiSummaryCardProps> = ({ summary, loading }) => {
  return (
    <View className="bg-[#141414] border border-[#C1121F] rounded-2xl p-4 mb-5">
      {/* Título de la Tarjeta */}
      <Text className="text-sm font-sans font-bold text-[#F9F9F9] mb-3">
        Resumen inteligente
      </Text>

      {loading ? (
        <View className="py-4 items-center">
          <ActivityIndicator size="small" color="#C1121F" />
          <Text className="text-xs font-sans text-[#A7A7A7] mt-2">
            Generando resumen inteligente...
          </Text>
        </View>
      ) : !summary ? (
        <Text className="text-xs font-sans text-[#646464] italic">
          No hay suficiente información para generar el resumen inteligente.
        </Text>
      ) : (
        <View className="space-y-2.5">
          {/* Pros (Máximo 3) */}
          {summary.pros && summary.pros.length > 0 ? (
            summary.pros.slice(0, 3).map((pro, idx) => (
              <View key={`pro-${idx}`} className="flex-row items-start space-x-2">
                <Ionicons name="checkmark-sharp" size={16} color="#38B000" style={{ marginTop: 1, marginRight: 6 }} />
                <Text className="text-xs font-sans text-[#F9F9F9] flex-1 leading-relaxed font-medium">
                  {pro}
                </Text>
              </View>
            ))
          ) : null}

          {/* Cons (Máximo 3) */}
          {summary.cons && summary.cons.length > 0 ? (
            summary.cons.slice(0, 3).map((con, idx) => (
              <View key={`con-${idx}`} className="flex-row items-start space-x-2 mt-1">
                <Ionicons name="warning-outline" size={15} color="#C1121F" style={{ marginTop: 1, marginRight: 6 }} />
                <Text className="text-xs font-sans text-[#F9F9F9] flex-1 leading-relaxed font-medium">
                  {con}
                </Text>
              </View>
            ))
          ) : null}

          {/* Veredicto en blanco si existe */}
          {summary.verdict ? (
            <View className="mt-2 pt-2 border-t border-[#262626]">
              <Text className="text-xs font-sans text-[#A7A7A7] italic">
                "{summary.verdict}"
              </Text>
            </View>
          ) : null}
        </View>
      )}
    </View>
  );
};
