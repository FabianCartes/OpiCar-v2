import { supabase } from '../lib/supabase';
import { fetchAllRows } from '../lib/pagination';
import { requireSuccess, ServiceError } from '../lib/serviceErrors';
import { emitDataChange } from '../lib/dataEvents';
import { vehicleService } from './vehicleService';
import type { GroupedVehicleModel } from '../types/vehicle';

export interface FavoriteItem { brand: string; model: string; created_at?: string }
const pending = new Map<string, Promise<{ isFavorite: boolean }>>();

export const favoriteService = {
  async getFavoriteKeys(userId: string): Promise<Set<string>> {
    if (!userId) return new Set();
    const rows = await fetchAllRows<{ vehicle_brand: string; vehicle_model: string }>((from, to) =>
      supabase.from('user_favorites').select('vehicle_brand,vehicle_model')
        .eq('user_id', userId).order('id').range(from, to), 'No se pudieron cargar tus favoritos.');
    return new Set(rows.map(row => [row.vehicle_brand.trim().toUpperCase(), row.vehicle_model.trim().toUpperCase()].join('::')));
  },

  async toggleFavorite(userId: string, brand: string, model: string): Promise<{ isFavorite: boolean }> {
    if (!userId || !brand.trim() || !model.trim()) throw new ServiceError('Inicia sesión para guardar favoritos.');
    const key = [userId, brand.trim().toUpperCase(), model.trim().toUpperCase()].join('::');
    const existing = pending.get(key);
    if (existing) return existing;
    const request = (async () => {
      const { data, error } = await supabase.rpc('toggle_favorite', { p_brand: brand.trim(), p_model: model.trim() });
      requireSuccess(error, 'No se pudo guardar el favorito.');
      if (typeof data !== 'boolean') throw new ServiceError('El servidor no confirmó el favorito.');
      emitDataChange({ entity: 'favorites', userId });
      return { isFavorite: data };
    })();
    pending.set(key, request);
    try { return await request; } finally { pending.delete(key); }
  },

  async getFavoriteGroupedModels(userId: string): Promise<GroupedVehicleModel[]> {
    const keys = await this.getFavoriteKeys(userId);
    const models: GroupedVehicleModel[] = [];
    // Bounded requests; never substitute an unrelated first search result.
    const entries = [...keys];
    for (let i = 0; i < entries.length; i += 4) {
      const result = await Promise.all(entries.slice(i, i + 4).map(key => {
        const [brand, model] = key.split('::');
        return vehicleService.getModelByName(brand, model);
      }));
      models.push(...result.filter((model): model is GroupedVehicleModel => model !== null));
    }
    return models;
  },
};
