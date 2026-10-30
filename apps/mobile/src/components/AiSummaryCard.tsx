import React from 'react';
import { View, Text, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AISummary } from '../types/vehicle';
import { ShinyText } from './ShinyText';

interface AiSummaryCardProps {
  summary: AISummary | null;
  loading: boolean;
}

export const AiSummaryCard: React.FC<AiSummaryCardProps> = ({ summary, loading }) => {
  return (
    <View className="bg-[#141414] border border-[#2B2B2B] rounded-2xl px-5 py-4 mb-4 shadow-lg">
      {/* Header Con Ícono Vectorial Ionicons sparkles (18px) Alineado al Centro y Con Barrido Plata */}
      <View className="flex-row justify-between items-center mb-3 pb-2.5 border-b border-[#262626]">
        <ShinyText
          withVectorIcon={true}
          iconName="sparkles"
          text={summary?.source === 'gemini' ? 'Resumen de opiniones' : 'Ficha del vehículo'}
          speed={2.2}
          className="text-sm font-bold font-sans tracking-tight"
          baseColor="#9A9A9A"
          shineColor="#FFFFFF"
        />

        <View className="bg-[#E6192E]/15 border border-[#E6192E]/30 px-2 py-0.5 rounded-full">
          <Text className="text-[10px] font-sans font-bold text-[#E6192E] uppercase">
            {summary?.source === 'gemini' ? 'IA OPICAR' : 'DATOS SII'}
          </Text>
        </View>
      </View>

      {loading ? (
        <View className="py-3 items-center">
          <ActivityIndicator size="small" color="#E6192E" />
          <Text className="text-xs font-sans text-[#A7A7A7] mt-2">
            Sintetizando opiniones...
          </Text>
        </View>
      ) : !summary ? (
        <Text className="text-xs font-sans text-[#737373] italic py-1 px-1">
          Aún no hay suficientes opiniones recopiladas para generar el resumen.
        </Text>
      ) : (
        <View className="px-0.5">
          <Text className="text-xs font-sans text-[#A7A7A7] mb-3">{summary.verdict}</Text>
          {/* Puntos Fuertes (Pros) */}
          {summary.pros && summary.pros.length > 0 ? (
            <View className="mb-2.5">
              <Text className="text-[10px] font-sans font-bold text-[#38B000] uppercase tracking-wider mb-1.5 px-0.5">
                {summary.source === 'gemini' ? 'Puntos fuertes' : 'Datos disponibles'}
              </Text>
              {summary.pros.slice(0, 3).map((pro, idx) => (
                <View key={`pro-${idx}`} className="flex-row items-start mb-1.5 pl-0.5 pr-1">
                  <Ionicons name="checkmark-circle" size={15} color="#38B000" style={{ marginTop: 2, marginRight: 8 }} />
                  <Text className="text-xs font-sans font-medium text-[#E0E0E0] flex-1 leading-relaxed">
                    {pro}
                  </Text>
                </View>
              ))}
            </View>
          ) : null}

          {/* Puntos a Considerar (Cons) */}
          {summary.cons && summary.cons.length > 0 ? (
            <View className="mb-2">
              <Text className="text-[10px] font-sans font-bold text-[#FF4500] uppercase tracking-wider mb-1.5 px-0.5">
                Puntos a Considerar
              </Text>
              {summary.cons.slice(0, 3).map((con, idx) => (
                <View key={`con-${idx}`} className="flex-row items-start mb-1.5 pl-0.5 pr-1">
                  <Ionicons name="alert-circle" size={15} color="#FF4500" style={{ marginTop: 2, marginRight: 8 }} />
                  <Text className="text-xs font-sans font-medium text-[#E0E0E0] flex-1 leading-relaxed">
                    {con}
                  </Text>
                </View>
              ))}
            </View>
          ) : null}

        </View>
      )}
    </View>
  );
};
