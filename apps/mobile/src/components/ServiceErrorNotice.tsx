import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
export function ServiceErrorNotice({message,onRetry}: {message:string;onRetry?:()=>void}) {
  if (!message) return null;
  return <View accessibilityRole="alert" className="mx-4 my-3 p-4 rounded-xl bg-[#251619] border border-[#7A2633]">
    <Text className="text-white text-sm">{message}</Text>
    {onRetry && <TouchableOpacity accessibilityRole="button" accessibilityLabel="Reintentar conexión" onPress={onRetry} className="mt-3">
      <Text className="text-[#FF8794] font-bold">Reintentar</Text>
    </TouchableOpacity>}
  </View>;
}
