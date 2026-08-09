import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../lib/supabase';
import { GroupedVehicleModel } from '../types/vehicle';
import { vehicleService } from './vehicleService';

const FAVORITES_STORAGE_KEY_PREFIX = '@opicar_favorites_';

export interface FavoriteItem {
  brand: string;
  model: string;
  created_at?: string;
}

export const favoriteService = {
  /**
   * Obtener conjunto de claves de favoritos ("BRAND::MODEL") para un usuario
   */
  async getFavoriteKeys(userId: string): Promise<Set<string>> {
    if (!userId) return new Set();

    const keysSet = new Set<string>();

    try {
      // 1. Intentar cargar desde Supabase
      const { data, error } = await supabase
        .from('user_favorites')
        .select('vehicle_brand, vehicle_model')
        .eq('user_id', userId);

      if (!error && data) {
        data.forEach((fav: any) => {
          const key = `${fav.vehicle_brand.trim().toUpperCase()}::${fav.vehicle_model.trim().toUpperCase()}`;
          keysSet.add(key);
        });

        // Guardar respaldo local
        await AsyncStorage.setItem(
          `${FAVORITES_STORAGE_KEY_PREFIX}${userId}`,
          JSON.stringify(Array.from(keysSet))
        );
        return keysSet;
      }
    } catch (e) {
      console.warn('Error fetching favorites from Supabase, using local fallback:', e);
    }

    // 2. Respaldo local en AsyncStorage
    try {
      const localData = await AsyncStorage.getItem(`${FAVORITES_STORAGE_KEY_PREFIX}${userId}`);
      if (localData) {
        const parsedArr: string[] = JSON.parse(localData);
        parsedArr.forEach((k) => keysSet.add(k));
      }
    } catch (e) {
      console.error('Error reading local favorites:', e);
    }

    return keysSet;
  },

  /**
   * Alternar estado de favorito (Agregar o Quitar)
   */
  async toggleFavorite(
    userId: string,
    brand: string,
    model: string
  ): Promise<{ isFavorite: boolean }> {
    if (!userId || !brand || !model) return { isFavorite: false };

    const cleanBrand = brand.trim();
    const cleanModel = model.trim();
    const key = `${cleanBrand.toUpperCase()}::${cleanModel.toUpperCase()}`;

    const currentKeys = await this.getFavoriteKeys(userId);
    const currentlyFavorite = currentKeys.has(key);
    const newIsFavorite = !currentlyFavorite;

    if (newIsFavorite) {
      currentKeys.add(key);
    } else {
      currentKeys.delete(key);
    }

    // Actualizar almacenamiento local al instante
    try {
      await AsyncStorage.setItem(
        `${FAVORITES_STORAGE_KEY_PREFIX}${userId}`,
        JSON.stringify(Array.from(currentKeys))
      );
    } catch (e) {
      console.error('Error saving local favorites:', e);
    }

    // Sincronizar asíncronamente con Supabase
    (async () => {
      try {
        if (newIsFavorite) {
          await supabase.from('user_favorites').insert({
            user_id: userId,
            vehicle_brand: cleanBrand,
            vehicle_model: cleanModel,
          });
        } else {
          await supabase
            .from('user_favorites')
            .delete()
            .eq('user_id', userId)
            .ilike('vehicle_brand', cleanBrand)
            .ilike('vehicle_model', cleanModel);
        }
      } catch (err) {
        console.warn('Error syncing favorite to Supabase:', err);
      }
    })();

    return { isFavorite: newIsFavorite };
  },

  /**
   * Obtener los GroupedVehicleModel completos para los favoritos del usuario
   */
  async getFavoriteGroupedModels(userId: string): Promise<GroupedVehicleModel[]> {
    if (!userId) return [];

    const keys = await this.getFavoriteKeys(userId);
    if (keys.size === 0) return [];

    try {
      const modelsList: GroupedVehicleModel[] = [];
      const keysArray = Array.from(keys);

      for (const k of keysArray) {
        const [b, m] = k.split('::');
        if (!b || !m) continue;

        // Obtener variantes agrupadas para este modelo
        const res = await vehicleService.getGroupedVehicles({
          brand: b,
          search: m,
          page: 1,
          limit: 5,
        });

        const matched = res.groupedModels.find(
          (gm) => gm.brand.toUpperCase() === b && gm.model.toUpperCase() === m
        ) || res.groupedModels[0];

        if (matched) {
          modelsList.push(matched);
        }
      }

      return modelsList;
    } catch (e) {
      console.error('Error fetching favorite grouped models:', e);
      return [];
    }
  },
};
