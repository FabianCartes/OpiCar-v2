import React from 'react';
import { View, Text, ActivityIndicator } from 'react-native';
import { AISummary } from '../types/vehicle';

interface AiSummaryCardProps {
  summary: AISummary | null;
  loading: boolean;
}

export const AiSummaryCard: React.FC<AiSummaryCardProps> = ({ summary, loading }) => {
  return (
    <View className="bg-[#333333]/90 border border-[#E85002]/40 rounded-2xl p-5 mb-5 shadow-xl">
      {/* Header Badge */}
      <View className="flex-row items-center justify-between mb-4 pb-3 border-b border-[#333333]">
        <View className="flex-row items-center space-x-2">
          <View className="w-6 h-6 rounded-full bg-[#E85002]/20 items-center justify-center border border-[#E85002]">
            <Text className="text-xs">✨</Text>
          </View>
          <Text className="text-xs font-mono font-bold text-[#E85002] tracking-wider uppercase">
            RESUMEN IA GEMINI
          </Text>
        </View>
        <View className="bg-[#000000]/60 px-2 py-0.5 rounded-full border border-[#E85002]/30">
          <Text className="text-[10px] font-mono text-[#A7A7A7]">
            {summary?.based_on_review_count
              ? `${summary.based_on_review_count} OPINIONES`
              : 'ANÁLISIS TÉCNICO'}
          </Text>
        </View>
      </View>

      {loading ? (
        <View className="py-6 items-center">
          <ActivityIndicator size="small" color="#E85002" />
          <Text className="text-xs font-mono text-[#A7A7A7] mt-3">
            Analizando con IA Gemini...
          </Text>
        </View>
      ) : !summary ? (
        <Text className="text-xs font-mono text-[#646464] italic">
          No hay suficiente información para generar el resumen con IA.
        </Text>
      ) : (
        <View className="space-y-4">
          {/* Pros */}
          {summary.pros && summary.pros.length > 0 ? (
            <View>
              <Text className="text-xs font-mono font-bold text-emerald-400 mb-1.5 uppercase tracking-wide">
                ✅ PUNTOS FUERTES (PROS)
              </Text>
              {summary.pros.map((pro, idx) => (
                <View key={idx} className="flex-row items-start space-x-2 mb-1">
                  <Text className="text-emerald-400 font-bold text-xs">•</Text>
                  <Text className="text-xs text-[#F9F9F9] flex-1 leading-relaxed">
                    {pro}
                  </Text>
                </View>
              ))}
            </View>
          ) : null}

          {/* Cons */}
          {summary.cons && summary.cons.length > 0 ? (
            <View className="mt-3">
              <Text className="text-xs font-mono font-bold text-[#C1121F] mb-1.5 uppercase tracking-wide">
                ⚠️ A TENER EN CUENTA (CONTRAS)
              </Text>
              {summary.cons.map((con, idx) => (
                <View key={idx} className="flex-row items-start space-x-2 mb-1">
                  <Text className="text-[#C1121F] font-bold text-xs">•</Text>
                  <Text className="text-xs text-[#A7A7A7] flex-1 leading-relaxed">
                    {con}
                  </Text>
                </View>
              ))}
            </View>
          ) : null}

          {/* Verdict */}
          {summary.verdict ? (
            <View className="mt-3 bg-[#000000]/70 p-3 rounded-xl border border-[#333333]">
              <Text className="text-[10px] font-mono text-[#E85002] font-bold uppercase mb-1">
                📌 VEREDICTO DE LA IA
              </Text>
              <Text className="text-xs text-[#F9F9F9] leading-relaxed italic">
                "{summary.verdict}"
              </Text>
            </View>
          ) : null}
        </View>
      )}
    </View>
  );
};
