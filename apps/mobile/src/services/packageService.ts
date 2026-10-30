import { supabase } from '../lib/supabase';
import { fetchAllRows } from '../lib/pagination';
import { errorMessage, requireSuccess, ServiceError } from '../lib/serviceErrors';
import { emitDataChange } from '../lib/dataEvents';
import type { GroupedVehicleModel } from '../types/vehicle';

export interface PackageVehicleItem {
  brand: string;
  model: string;
  year?: number;
  version?: string;
  vehicle_type?: string;
  fuel_type?: string;
  transmission?: string;
  engine_cc?: number;
  drivetrain?: string;
  vehicle_id?: string;
  total_variants?: number;
  rating?: number;
  reviews_count?: number;
  image_url?: string;
  image_credit?: string;
  groupedModel?: GroupedVehicleModel;
}

export interface VehiclePackage {
  id: string;
  user_id: string;
  title: string;
  description?: string;
  items: PackageVehicleItem[];
  likes_count: number;
  created_at: string;
  author_name?: string;
  user_has_liked?: boolean;
  is_public?: boolean;
}

type PackageRow = VehiclePackage & { profiles?: { display_name: string | null } };

function validate(title: string, items: PackageVehicleItem[]): void {
  const keys = new Set(items.filter(item => item.brand?.trim() && item.model?.trim())
    .map(item => [item.brand.trim().toUpperCase(), item.model.trim().toUpperCase()].join('::')));
  if (!title.trim() || keys.size < 2 || keys.size !== items.length) {
    throw new ServiceError('Ingresa un título y al menos 2 vehículos distintos.');
  }
}

function persistedItems(items: PackageVehicleItem[]) {
  return items.map(({ groupedModel: _group, ...item }) => item);
}

export const packageService = {
  async getPublicPackages(currentUserId?: string): Promise<VehiclePackage[]> {
    const rows = await fetchAllRows<PackageRow>((from, to) => supabase.from('vehicle_packages')
      .select('id,user_id,title,description,items,likes_count,created_at,is_public,profiles(display_name)')
      .order('likes_count', { ascending: false }).order('id').range(from, to), 'No se pudieron cargar los paquetes.');
    const visible = rows.filter(row => row.is_public !== false || row.user_id === currentUserId);
    const liked = new Set<string>();
    if (currentUserId) {
      const likes = await fetchAllRows<{ package_id: string }>((from, to) => supabase.from('package_likes')
        .select('package_id').eq('user_id', currentUserId).order('id').range(from, to));
      likes.forEach(like => liked.add(like.package_id));
    }
    return visible.map(row => ({ ...row, author_name: row.profiles?.display_name || 'Conductor OpiCar',
      items: Array.isArray(row.items) ? row.items : [], user_has_liked: liked.has(row.id) }));
  },

  async createPackage(userId: string, authorName: string, title: string, description: string,
    items: PackageVehicleItem[], isPublic = true): Promise<{ packageItem: VehiclePackage | null; error: string | null }> {
    try {
      if (!userId) throw new ServiceError('Inicia sesión para crear un paquete.');
      validate(title, items);
      const { data, error } = await supabase.from('vehicle_packages').insert({ user_id: userId,
        title: title.trim(), description: description.trim(), items: persistedItems(items), is_public: isPublic })
        .select().single();
      requireSuccess(error, 'No se pudo publicar el paquete.');
      if (!data?.id) throw new ServiceError('El servidor no confirmó la creación del paquete.');
      emitDataChange({ entity: 'packages', userId });
      return { packageItem: { ...data, author_name: authorName } as VehiclePackage, error: null };
    } catch (error) { return { packageItem: null, error: errorMessage(error) }; }
  },

  async toggleLikePackage(packageId: string, userId: string): Promise<{ liked: boolean; newCount: number; error: string | null }> {
    try {
      if (!userId || !packageId) throw new ServiceError('Inicia sesión para dar me gusta.');
      const { data, error } = await supabase.rpc('toggle_package_like', { target_package_id: packageId });
      requireSuccess(error, 'No se pudo actualizar el me gusta.');
      const result = Array.isArray(data) ? data[0] : data;
      if (!result || typeof result.liked !== 'boolean') throw new ServiceError('El servidor no confirmó el me gusta.');
      emitDataChange({ entity: 'packages', userId });
      return { liked: result.liked, newCount: Number(result.likes_count), error: null };
    } catch (error) { return { liked: false, newCount: 0, error: errorMessage(error) }; }
  },

  async deletePackage(packageId: string, userId: string): Promise<boolean> {
    try {
      const { data, error } = await supabase.from('vehicle_packages').delete()
        .eq('id', packageId).eq('user_id', userId).select('id');
      if (error || !data?.length) return false;
      emitDataChange({ entity: 'packages', userId });
      return true;
    } catch { return false; }
  },

  async updatePackage(packageId: string, userId: string, title: string, description: string,
    items: PackageVehicleItem[], isPublic = true): Promise<{ success: boolean; error: string | null }> {
    try {
      validate(title, items);
      const { data, error } = await supabase.from('vehicle_packages').update({ title: title.trim(),
        description: description.trim(), items: persistedItems(items), is_public: isPublic })
        .eq('id', packageId).eq('user_id', userId).select('id').maybeSingle();
      requireSuccess(error, 'No se pudo guardar el paquete.');
      if (!data) throw new ServiceError('El paquete no existe o no tienes permiso para editarlo.');
      emitDataChange({ entity: 'packages', userId });
      return { success: true, error: null };
    } catch (error) { return { success: false, error: errorMessage(error) }; }
  },

  async getUserPackagesCount(userId: string): Promise<number> {
    if (!userId) return 0;
    const { count, error } = await supabase.from('vehicle_packages').select('id', { head: true, count: 'exact' }).eq('user_id', userId);
    requireSuccess(error, 'No se pudo comprobar el número de paquetes.');
    return count || 0;
  },
};
