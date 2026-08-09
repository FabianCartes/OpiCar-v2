import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../lib/supabase';

export interface PackageVehicleItem {
  brand: string;
  model: string;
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
}

const PACKAGES_STORAGE_KEY = '@opicar_custom_packages_v1';
const PACKAGE_LIKES_STORAGE_KEY_PREFIX = '@opicar_package_likes_';

export const packageService = {
  /**
   * Obtener paquetes públicos creados por la comunidad, ordenados por POPULARIDAD (likes_count DESC)
   */
  async getPublicPackages(currentUserId?: string): Promise<VehiclePackage[]> {
    let packagesList: VehiclePackage[] = [];

    try {
      const { data, error } = await supabase
        .from('vehicle_packages')
        .select(`
          id,
          user_id,
          title,
          description,
          items,
          likes_count,
          created_at,
          profiles (
            display_name
          )
        `)
        .order('likes_count', { ascending: false })
        .order('created_at', { ascending: false });

      if (!error && data && data.length > 0) {
        packagesList = data.map((pkg: any) => ({
          id: pkg.id,
          user_id: pkg.user_id,
          title: pkg.title,
          description: pkg.description || '',
          items: Array.isArray(pkg.items) ? pkg.items : [],
          likes_count: pkg.likes_count || 0,
          created_at: pkg.created_at,
          author_name: pkg.profiles?.display_name || 'Conductor OpiCar',
        }));
      }
    } catch (e) {
      console.warn('Error fetching packages from Supabase, attempting local fallback:', e);
    }

    // Si Supabase no devolvió paquetes o fallo de conexión, cargar de AsyncStorage
    if (packagesList.length === 0) {
      try {
        const localRaw = await AsyncStorage.getItem(PACKAGES_STORAGE_KEY);
        if (localRaw) {
          packagesList = JSON.parse(localRaw);
        } else {
          // Cargar paquetes semilla de demostración inicial
          packagesList = [
            {
              id: 'pkg-demo-1',
              user_id: 'system',
              title: 'Baratos y Económicos ⛽',
              description: 'Modelos de bajo consumo de combustible y repuestos accesibles ideales para ciudad.',
              items: [
                { brand: 'Suzuki', model: 'Alto' },
                { brand: 'Hyundai', model: 'Accent' },
                { brand: 'Chevrolet', model: 'Spark' },
                { brand: 'Kia', model: 'Morning' },
              ],
              likes_count: 14,
              created_at: new Date(Date.now() - 86400000 * 3).toISOString(),
              author_name: 'Comunidad OpiCar',
            },
            {
              id: 'pkg-demo-2',
              user_id: 'system',
              title: 'SUVs Familiares 7 Asientos 👨‍👩‍👧‍👦',
              description: 'Vehículos espaciosos, cómodos y seguros para viajar en familia con toda la carga.',
              items: [
                { brand: 'Hyundai', model: 'Santa Fe' },
                { brand: 'Toyota', model: 'RAV4' },
                { brand: 'Nissan', model: 'X-Trail' },
                { brand: 'Kia', model: 'Sorento' },
              ],
              likes_count: 22,
              created_at: new Date(Date.now() - 86400000 * 5).toISOString(),
              author_name: 'Equipo OpiCar',
            },
            {
              id: 'pkg-demo-3',
              user_id: 'system',
              title: 'Trabajo Duro & Pickups 🛻',
              description: 'Camionetas resistentes con excelente capacidad de carga para faenas y terreno exigente.',
              items: [
                { brand: 'Toyota', model: 'Hilux' },
                { brand: 'Mitsubishi', model: 'L200' },
                { brand: 'Nissan', model: 'NP300' },
                { brand: 'Ford', model: 'Ranger' },
              ],
              likes_count: 31,
              created_at: new Date(Date.now() - 86400000 * 7).toISOString(),
              author_name: 'Comunidad OpiCar',
            },
          ];

          await AsyncStorage.setItem(PACKAGES_STORAGE_KEY, JSON.stringify(packagesList));
        }
      } catch (err) {
        console.error('Error reading local packages:', err);
      }
    }

    // Verificar si el usuario actual le ha dado me gusta a cada paquete
    if (currentUserId && packagesList.length > 0) {
      let likedPackageIds = new Set<string>();

      try {
        const { data: userLikes } = await supabase
          .from('package_likes')
          .select('package_id')
          .eq('user_id', currentUserId);

        if (userLikes) {
          userLikes.forEach((l: any) => likedPackageIds.add(l.package_id));
        }
      } catch (e) {
        // Fallback local para likes del usuario
        try {
          const localLikesRaw = await AsyncStorage.getItem(
            `${PACKAGE_LIKES_STORAGE_KEY_PREFIX}${currentUserId}`
          );
          if (localLikesRaw) {
            const arr: string[] = JSON.parse(localLikesRaw);
            arr.forEach((id) => likedPackageIds.add(id));
          }
        } catch (err) {
          console.error('Error reading local package likes:', err);
        }
      }

      packagesList = packagesList.map((pkg) => ({
        ...pkg,
        user_has_liked: likedPackageIds.has(pkg.id),
      }));
    }

    // ORDENAR SIEMPRE POR POPULARIDAD (likes_count DESC)
    packagesList.sort((a, b) => {
      const diff = b.likes_count - a.likes_count;
      if (diff !== 0) return diff;
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    });

    return packagesList;
  },

  /**
   * Crear un nuevo paquete de vehículos
   */
  async createPackage(
    userId: string,
    authorName: string,
    title: string,
    description: string,
    items: PackageVehicleItem[]
  ): Promise<{ packageItem: VehiclePackage | null; error: string | null }> {
    if (!title.trim() || items.length === 0) {
      return { packageItem: null, error: 'Debe ingresar un título y al menos 1 vehículo.' };
    }

    const newPkg: VehiclePackage = {
      id: `pkg-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      user_id: userId,
      title: title.trim(),
      description: description.trim(),
      items,
      likes_count: 0,
      created_at: new Date().toISOString(),
      author_name: authorName || 'Conductor OpiCar',
      user_has_liked: false,
    };

    // Intentar insertar en Supabase
    try {
      const { data, error } = await supabase
        .from('vehicle_packages')
        .insert({
          user_id: userId,
          title: newPkg.title,
          description: newPkg.description,
          items: newPkg.items,
          likes_count: 0,
        })
        .select()
        .single();

      if (!error && data) {
        newPkg.id = data.id;
      }
    } catch (e) {
      console.warn('Error saving package to Supabase, fallback to local:', e);
    }

    // Respaldar localmente en AsyncStorage
    try {
      const existing = await this.getPublicPackages();
      const updated = [newPkg, ...existing];
      await AsyncStorage.setItem(PACKAGES_STORAGE_KEY, JSON.stringify(updated));
    } catch (e) {
      console.error('Error writing local package:', e);
    }

    return { packageItem: newPkg, error: null };
  },

  /**
   * Dar o quitar Me Gusta (Like) a un paquete
   */
  async toggleLikePackage(
    packageId: string,
    userId: string
  ): Promise<{ liked: boolean; newCount: number; error: string | null }> {
    if (!userId || !packageId) {
      return { liked: false, newCount: 0, error: 'Usuario no autenticado.' };
    }

    // Actualización local rápida en AsyncStorage
    let newIsLiked = false;
    let newCount = 0;

    try {
      const localLikesKey = `${PACKAGE_LIKES_STORAGE_KEY_PREFIX}${userId}`;
      const localLikesRaw = await AsyncStorage.getItem(localLikesKey);
      const likesSet = new Set<string>(localLikesRaw ? JSON.parse(localLikesRaw) : []);

      newIsLiked = !likesSet.has(packageId);
      if (newIsLiked) {
        likesSet.add(packageId);
      } else {
        likesSet.delete(packageId);
      }

      await AsyncStorage.setItem(localLikesKey, JSON.stringify(Array.from(likesSet)));

      // Actualizar contador en la lista de paquetes local
      const allPkgs = await this.getPublicPackages();
      const target = allPkgs.find((p) => p.id === packageId);
      if (target) {
        target.likes_count = newIsLiked
          ? target.likes_count + 1
          : Math.max(0, target.likes_count - 1);
        newCount = target.likes_count;
        await AsyncStorage.setItem(PACKAGES_STORAGE_KEY, JSON.stringify(allPkgs));
      }
    } catch (e) {
      console.error('Error updating local package like:', e);
    }

    // Sincronizar con Supabase en segundo plano
    (async () => {
      try {
        if (newIsLiked) {
          await supabase.from('package_likes').insert({
            package_id: packageId,
            user_id: userId,
          });
          // Incrementar likes_count en tabla
          await supabase.rpc('increment_package_likes', { target_package_id: packageId });
        } else {
          await supabase
            .from('package_likes')
            .delete()
            .eq('package_id', packageId)
            .eq('user_id', userId);
        }
      } catch (err) {
        console.warn('Error syncing package like to Supabase:', err);
      }
    })();

    return { liked: newIsLiked, newCount, error: null };
  },

  /**
   * Eliminar un paquete creado por el propio usuario
   */
  async deletePackage(packageId: string, userId: string): Promise<boolean> {
    try {
      await supabase
        .from('vehicle_packages')
        .delete()
        .eq('id', packageId)
        .eq('user_id', userId);

      const allPkgs = await this.getPublicPackages();
      const filtered = allPkgs.filter((p) => !(p.id === packageId && p.user_id === userId));
      await AsyncStorage.setItem(PACKAGES_STORAGE_KEY, JSON.stringify(filtered));

      return true;
    } catch (e) {
      console.error('Error deleting package:', e);
      return false;
    }
  },

  /**
   * Actualizar un paquete existente creado por el propio usuario
   */
  async updatePackage(
    packageId: string,
    userId: string,
    title: string,
    description: string,
    items: PackageVehicleItem[]
  ): Promise<{ success: boolean; error: string | null }> {
    if (!title.trim() || items.length < 2) {
      return { success: false, error: 'Debe ingresar un título y al menos 2 vehículos.' };
    }

    try {
      await supabase
        .from('vehicle_packages')
        .update({
          title: title.trim(),
          description: description.trim(),
          items,
        })
        .eq('id', packageId)
        .eq('user_id', userId);
    } catch (e) {
      console.warn('Error updating package in Supabase, updating local fallback:', e);
    }

    try {
      const allPkgs = await this.getPublicPackages();
      const updated = allPkgs.map((pkg) => {
        if (pkg.id === packageId && pkg.user_id === userId) {
          return {
            ...pkg,
            title: title.trim(),
            description: description.trim(),
            items,
          };
        }
        return pkg;
      });

      await AsyncStorage.setItem(PACKAGES_STORAGE_KEY, JSON.stringify(updated));
      return { success: true, error: null };
    } catch (e: any) {
      console.error('Error updating local package:', e);
      return { success: false, error: e?.message || 'Error al guardar cambios del paquete.' };
    }
  },
};
