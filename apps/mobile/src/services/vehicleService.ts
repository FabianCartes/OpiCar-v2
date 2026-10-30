import { supabase } from '../lib/supabase';
import { fetchAllRows } from '../lib/pagination';
import { requireSuccess, ServiceError } from '../lib/serviceErrors';
import { onDataChange } from '../lib/dataEvents';
import type { Vehicle, VehicleFilterParams, GroupedVehicleModel } from '../types/vehicle';

export interface GroupedVehiclesResult {
  groupedModels: GroupedVehicleModel[];
  totalModels: number;
  hasMore: boolean;
}
const cache = new Map<string, { at: number; value: GroupedVehiclesResult }>();
const inflight = new Map<string, Promise<GroupedVehiclesResult>>();
let generation = 0;
const normalizeList = (values: string[] | undefined, single?: string) =>
  [...new Set((values?.length ? values : single ? [single] : [])
    .map(value => value.trim()).filter(value => value && !/^tod[oa]s?$/i.test(value)))].sort();

function filters(params: VehicleFilterParams) {
  return {
    search: params.search?.trim() || '',
    model: params.model?.trim() || undefined,
    brands: normalizeList(params.brands, params.brand),
    fuelTypes: normalizeList(params.fuelTypes, params.fuelType),
    transmissions: normalizeList(params.transmissions, params.transmission),
    drivetrains: normalizeList(params.drivetrains, params.drivetrain),
    vehicleTypes: normalizeList(params.vehicleTypes, params.vehicleType),
    year: params.year, minCc: params.minCc, maxCc: params.maxCc,
    minPermit: params.minPermit, maxPermit: params.maxPermit,
  };
}

async function queryModels(params: VehicleFilterParams, sort = 'catalog'): Promise<GroupedVehiclesResult> {
  const page = Math.max(1, params.page || 1);
  const limit = Math.min(100, Math.max(1, params.limit || 20));
  const normalized = filters(params);
  const key = JSON.stringify([normalized, page, limit, sort]);
  const entry = cache.get(key);
  if (entry && Date.now() - entry.at < 30000) return entry.value;
  const pending = inflight.get(key);
  if (pending) return pending;
  const revision = generation;
  const request = (async () => {
    const { data, error } = await supabase.rpc('get_grouped_vehicles', {
      p_filters: normalized, p_page: page, p_limit: limit, p_sort: sort,
    });
    requireSuccess(error, 'No se pudo cargar el catálogo. Comprueba que Supabase esté iniciado.');
    if (!data || !Array.isArray(data.groupedModels) || typeof data.totalModels !== 'number') {
      throw new ServiceError('El servidor devolvió un catálogo no válido. Revisa las migraciones.');
    }
    const result = data as GroupedVehiclesResult;
    if (generation === revision) {
      if (cache.size >= 100) cache.delete(cache.keys().next().value!);
      cache.set(key, { at: Date.now(), value: result });
    }
    return result;
  })();
  inflight.set(key, request);
  try { return await request; } finally { if (inflight.get(key) === request) inflight.delete(key); }
}

export const vehicleService = {
  invalidateCache(): void { generation++; cache.clear(); inflight.clear(); },

  getGroupedVehicles(params: VehicleFilterParams = {}): Promise<GroupedVehiclesResult> {
    return queryModels(params);
  },

  async getTop10Vehicles(): Promise<GroupedVehicleModel[]> {
    return (await queryModels({ limit: 10 }, 'rating')).groupedModels;
  },

  async getAllBrands(): Promise<string[]> {
    const rows = await fetchAllRows<{ brand: string }>((from, to) =>
      supabase.rpc('get_vehicle_brands').range(from, to), 'No se pudieron cargar las marcas.');
    return rows.map(row => row.brand).sort((a, b) => a.localeCompare(b));
  },

  async getPopularBrands(): Promise<string[]> {
    const { data, error } = await supabase.rpc('get_vehicle_brands').range(0, 14);
    requireSuccess(error, 'No se pudieron cargar las marcas.');
    return (data || []).map((row: { brand: string }) => row.brand);
  },

  async getModelVariants(brand: string, model: string, modelId?: string): Promise<Vehicle[]> {
    return fetchAllRows<Vehicle>((from, to) => supabase.rpc('get_model_variants', {
      p_model_id: modelId || null, p_brand: brand.trim(), p_model: model.trim(),
    }).range(from, to), 'No se pudieron cargar los años y versiones.');
  },

  async getModelByName(brand: string, model: string): Promise<GroupedVehicleModel | null> {
    const result = await queryModels({ brand, model, limit: 1 });
    return result.groupedModels[0] || null;
  },
};

onDataChange(change => { if (change.entity === 'reviews') vehicleService.invalidateCache(); });
