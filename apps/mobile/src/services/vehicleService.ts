import { supabase } from '../lib/supabase';
import { Vehicle, GroupedVehicleModel, VehicleFilterParams } from '../types/vehicle';
import { getMappedModelName, BRAND_MODEL_MAPPINGS } from '../utils/modelMappings';

// Cache en memoria para acelerar el cambio de marcas (0 ms de respuesta)
const brandCache = new Map<string, { timestamp: number; groupedModels: GroupedVehicleModel[] }>();
let reviewStatsCache: { timestamp: number; statsMap: Map<string, { sum: number; count: number }> } | null = null;

export const vehicleService = {
  /**
   * Obtener vehículos agrupados por (Marca + Modelo) único para el catálogo
   */
  async getGroupedVehicles(params: VehicleFilterParams = {}): Promise<{
    groupedModels: GroupedVehicleModel[];
    totalModels: number;
    hasMore: boolean;
  }> {
    const {
      search = '',
      brand = '',
      fuelType = '',
      page = 1,
      limit = 20,
    } = params;

    try {
      const from = (page - 1) * limit;
      const cleanBrand = brand.trim();
      const cleanSearch = search.trim();
      const cleanFuel = fuelType.trim();

      const cacheKey = `${cleanBrand.toUpperCase()}::${cleanSearch.toUpperCase()}::${cleanFuel.toUpperCase()}`;

      // Si la consulta ya está en caché y tiene menos de 2 minutos, retornar directamente (0 ms latency)
      if (brandCache.has(cacheKey)) {
        const cached = brandCache.get(cacheKey)!;
        if (Date.now() - cached.timestamp < 120000) {
          const allGrouped = cached.groupedModels;
          const paginated = allGrouped.slice(from, from + limit);
          return {
            groupedModels: paginated,
            totalModels: allGrouped.length,
            hasMore: from + limit < allGrouped.length,
          };
        }
      }

      const allRows: Vehicle[] = [];

      // Consulta liviana solicitando SOLO los campos necesarios para las tarjetas (reduce 90% el payload JSON)
      const selectFields = 'id, brand, model, version, year, fuel_type, engine_cc, transmission';

      if (cleanBrand && cleanBrand !== 'Todas' && !cleanSearch && (!cleanFuel || cleanFuel === 'Todos')) {
        // Consulta paginada por marca única para obtener el 100% de los modelos sin corte de PostgREST
        const pageSize = 1000;
        let p = 0;
        while (true) {
          const { data, error } = await supabase
            .from('vehicles')
            .select(selectFields)
            .ilike('brand', `%${cleanBrand}%`)
            .order('model', { ascending: true })
            .order('year', { ascending: false })
            .range(p * pageSize, (p + 1) * pageSize - 1);

          if (error || !data || data.length === 0) break;
          allRows.push(...(data as Vehicle[]));
          if (data.length < pageSize) break;
          p++;
        }
      } else {
        // Para catálogo general o búsquedas con filtros múltiples
        const isFiltering = Boolean(cleanBrand && cleanBrand !== 'Todas') || Boolean(cleanSearch) || Boolean(cleanFuel && cleanFuel !== 'Todos');
        const maxPages = isFiltering ? 5 : 3;
        const pageSize = 1000;

        for (let p = 0; p < maxPages; p++) {
          let query = supabase.from('vehicles').select(selectFields);

          if (cleanSearch) {
            query = query.or(
              `brand.ilike.%${cleanSearch}%,model.ilike.%${cleanSearch}%,version.ilike.%${cleanSearch}%`
            );
          }

          if (cleanBrand && cleanBrand !== 'Todas') {
            query = query.ilike('brand', `%${cleanBrand}%`);
          }

          if (cleanFuel && cleanFuel !== 'Todos') {
            query = query.ilike('fuel_type', `%${cleanFuel}%`);
          }

          query = query
            .order('brand', { ascending: true })
            .order('model', { ascending: true })
            .order('year', { ascending: false })
            .range(p * pageSize, (p + 1) * pageSize - 1);

          const { data, error } = await query;
          if (error || !data || data.length === 0) break;

          allRows.push(...(data as Vehicle[]));
          if (data.length < pageSize) break;
        }
      }

      // Agrupar por Marca + Modelo base limpio y mapeado comercialmente
      const map = new Map<string, GroupedVehicleModel>();
      allRows.forEach((v) => {
        const cleanBaseModel = v.model
          .trim()
          .toUpperCase()
          .replace(/\s+\d{3,5}$/, '')
          .replace(/_/g, ' ')
          .trim();

        // Mapear nombre comercial unificado si existe en el diccionario (ej: J10, J12 -> Justy)
        const mappedName = getMappedModelName(v.brand, cleanBaseModel);
        const displayModelName = mappedName || cleanBaseModel;

        const key = `${v.brand.trim().toUpperCase()}::${displayModelName.toUpperCase()}`;

        if (!map.has(key)) {
          map.set(key, {
            id: v.id,
            brand: v.brand,
            model: displayModelName,
            minYear: v.year,
            maxYear: v.year,
            totalVariants: 1,
            representativeVehicle: v,
          });
        } else {
          const item = map.get(key)!;
          item.totalVariants += 1;
          if (v.year < item.minYear) item.minYear = v.year;
          if (v.year > item.maxYear) item.maxYear = v.year;
        }
      });

      // Cargar calificaciones y promedios de reseñas usando caché de 60 segundos
      try {
        let statsMap: Map<string, { sum: number; count: number }>;

        if (reviewStatsCache && Date.now() - reviewStatsCache.timestamp < 60000) {
          statsMap = reviewStatsCache.statsMap;
        } else {
          const { data: allReviews } = await supabase
            .from('reviews')
            .select('rating, vehicles ( brand, model )');

          statsMap = new Map<string, { sum: number; count: number }>();

          if (allReviews && allReviews.length > 0) {
            allReviews.forEach((r: any) => {
              if (r.vehicles && r.vehicles.brand && r.vehicles.model) {
                const cleanM = r.vehicles.model
                  .trim()
                  .toUpperCase()
                  .replace(/\s+\d{3,5}$/, '')
                  .replace(/_/g, ' ')
                  .trim();
                const mappedN = getMappedModelName(r.vehicles.brand, cleanM);
                const dispN = mappedN || cleanM;
                const k = `${r.vehicles.brand.trim().toUpperCase()}::${dispN.toUpperCase()}`;

                if (!statsMap.has(k)) {
                  statsMap.set(k, { sum: 0, count: 0 });
                }
                const st = statsMap.get(k)!;
                st.sum += r.rating;
                st.count += 1;
              }
            });
          }

          reviewStatsCache = { timestamp: Date.now(), statsMap };
        }

        map.forEach((item, key) => {
          const st = statsMap.get(key);
          if (st && st.count > 0) {
            item.averageRating = Number((st.sum / st.count).toFixed(1));
            item.reviewCount = st.count;
          } else {
            item.averageRating = null;
            item.reviewCount = 0;
          }
        });
      } catch (revErr) {
        console.warn('Error calculando promedios de reseñas:', revErr);
      }

      const allGrouped = Array.from(map.values());

      // Guardar resultado en caché
      brandCache.set(cacheKey, { timestamp: Date.now(), groupedModels: allGrouped });

      const paginated = allGrouped.slice(from, from + limit);
      const hasMore = from + limit < allGrouped.length;

      return {
        groupedModels: paginated,
        totalModels: allGrouped.length,
        hasMore,
      };
    } catch (err) {
      console.error('Unexpected error in getGroupedVehicles:', err);
      return { groupedModels: [], totalModels: 0, hasMore: false };
    }
  },

  /**
   * Obtener todas las variantes (años y versiones) para un modelo específico
   */
  async getModelVariants(brand: string, model: string): Promise<Vehicle[]> {
    try {
      const cleanBaseModel = model.trim().replace(/\s+\d{3,5}$/, '').trim().toUpperCase();
      const brandUpper = brand.trim().toUpperCase();
      const brandMap = BRAND_MODEL_MAPPINGS[brandUpper];

      const rawMatches: string[] = [];

      // Si el modelo contiene barras "/", separar en términos individuales (ej. "GN 125 / EN 125" -> ["GN 125", "EN 125"])
      cleanBaseModel.split(/[\/\\]+/).forEach((part) => {
        const p = part.trim();
        if (p) rawMatches.push(p);
      });

      if (brandMap) {
        for (const [rawK, mappedV] of Object.entries(brandMap)) {
          const cleanMapped = mappedV.trim().toUpperCase();
          if (
            cleanMapped === cleanBaseModel ||
            rawMatches.some((rm) => cleanMapped.includes(rm) || rm.includes(cleanMapped))
          ) {
            rawMatches.push(rawK.toUpperCase());
          }
        }
      }

      // Sanear términos quitando barras y símbolos problemáticos para PostgREST
      const sanitizedMatches = Array.from(new Set(rawMatches))
        .map((m) => m.replace(/[\/\\]+/g, ' ').trim())
        .filter((m) => m.length > 0);

      const orConditions = sanitizedMatches.map((m) => `model.ilike.%${m}%`).join(',');

      const { data, error } = await supabase
        .from('vehicles')
        .select('*')
        .ilike('brand', `%${brand.trim()}%`)
        .or(orConditions)
        .order('year', { ascending: false });

      if (error || !data || data.length === 0) {
        // Fallback: traer vehículos de esa marca para evitar estado de carga infinito
        const { data: fallbackData } = await supabase
          .from('vehicles')
          .select('*')
          .ilike('brand', `%${brand.trim()}%`)
          .order('year', { ascending: false })
          .limit(30);

        return (fallbackData as Vehicle[]) || [];
      }

      return data as Vehicle[];
    } catch (err) {
      console.error('Unexpected error in getModelVariants:', err);
      return [];
    }
  },

  /**
   * Obtener vehículos del catálogo con búsqueda, filtros y paginación directa
   */
  async getVehicles(params: VehicleFilterParams = {}): Promise<{
    vehicles: Vehicle[];
    total: number;
    hasMore: boolean;
  }> {
    const {
      search = '',
      brand = '',
      fuelType = '',
      year,
      page = 1,
      limit = 20,
    } = params;

    try {
      let query = supabase.from('vehicles').select('*', { count: 'exact' });

      if (search.trim()) {
        const cleanSearch = search.trim();
        query = query.or(
          `brand.ilike.%${cleanSearch}%,model.ilike.%${cleanSearch}%,version.ilike.%${cleanSearch}%`
        );
      }

      if (brand.trim() && brand !== 'Todas') {
        const upperB = brand.trim().toUpperCase();
        if (upperB === 'ACURA' || upperB === 'ACUR') {
          query = query.in('brand', ['ACURA', 'ACUR']);
        } else {
          query = query.eq('brand', brand.trim());
        }
      }

      if (fuelType.trim() && fuelType !== 'Todos') {
        query = query.ilike('fuel_type', `%${fuelType.trim()}%`);
      }

      if (year) {
        query = query.eq('year', year);
      }

      const from = (page - 1) * limit;
      const to = from + limit - 1;

      query = query
        .order('brand', { ascending: true })
        .order('model', { ascending: true })
        .order('year', { ascending: false })
        .range(from, to);

      const { data, count, error } = await query;

      if (error) {
        console.error('Error fetching vehicles:', error.message);
        return { vehicles: [], total: 0, hasMore: false };
      }

      const totalCount = count || 0;
      const hasMore = from + (data?.length || 0) < totalCount;

      return {
        vehicles: (data as Vehicle[]) || [],
        total: totalCount,
        hasMore,
      };
    } catch (err) {
      console.error('Unexpected error in getVehicles:', err);
      return { vehicles: [], total: 0, hasMore: false };
    }
  },

  /**
   * Obtener detalle completo de un vehículo por su ID
   */
  async getVehicleById(id: string): Promise<Vehicle | null> {
    try {
      const { data, error } = await supabase
        .from('vehicles')
        .select('*')
        .eq('id', id)
        .single();

      if (error || !data) {
        console.error('Error fetching vehicle by id:', error?.message);
        return null;
      }

      return data as Vehicle;
    } catch (err) {
      console.error('Unexpected error in getVehicleById:', err);
      return null;
    }
  },

  /**
   * Obtener lista de marcas populares para los filtros rápidos
   */
  async getPopularBrands(): Promise<string[]> {
    return [
      'TOYOTA',
      'CHEVROLET',
      'HYUNDAI',
      'NISSAN',
      'SUZUKI',
      'KIA',
      'FORD',
      'VOLKSWAGEN',
      'PEUGEOT',
      'BMW',
      'MERCEDES BENZ',
      'HONDA',
      'MAZDA',
      'SUBARU',
      'AUDI',
    ];
  },
};
