import { supabase } from '../lib/supabase';
import { Review } from '../types/vehicle';

export const reviewService = {
  /**
   * Obtener las reseñas asociadas a un vehículo o a todas las variantes de un modelo
   */
  async getReviewsByVehicleId(vehicleId: string): Promise<Review[]> {
    return this.getReviewsByVehicleIds([vehicleId]);
  },

  /**
   * Obtener las reseñas asociadas a un conjunto de variantes (Modelo completo)
   */
  async getReviewsByVehicleIds(vehicleIds: string[]): Promise<Review[]> {
    if (!vehicleIds || vehicleIds.length === 0) return [];

    try {
      const { data, error } = await supabase
        .from('reviews')
        .select(`
          id,
          vehicle_id,
          user_id,
          rating,
          body,
          created_at,
          profiles (
            display_name,
            avatar_url
          ),
          vehicles (
            year,
            version,
            model,
            brand
          )
        `)
        .in('vehicle_id', vehicleIds)
        .order('created_at', { ascending: false });

      if (error) {
        console.error('Error fetching reviews:', error.message);
        return [];
      }

      return (data as any[]) || [];
    } catch (err) {
      console.error('Unexpected error fetching reviews:', err);
      return [];
    }
  },

  /**
   * Publicar una nueva reseña
   */
  async createReview(
    vehicleId: string,
    userId: string,
    rating: number,
    body: string
  ): Promise<{ review: Review | null; error: string | null }> {
    try {
      if (rating < 1 || rating > 5) {
        return { review: null, error: 'La calificación debe estar entre 1 y 5 estrellas.' };
      }

      if (!body.trim()) {
        return { review: null, error: 'El comentario de la reseña no puede estar vacío.' };
      }

      // 1. Asegurar que el usuario tenga su fila en la tabla public.profiles para evitar error FK
      const { data: userData } = await supabase.auth.getUser();
      const userObj = userData?.user;
      const fallbackName = userObj?.email ? userObj.email.split('@')[0] : 'Conductor';
      const displayName = userObj?.user_metadata?.display_name || fallbackName;

      await supabase.from('profiles').upsert(
        {
          id: userId,
          display_name: displayName,
          avatar_url: userObj?.user_metadata?.avatar_url || null,
        },
        { onConflict: 'id' }
      );

      // 2. Insertar la reseña en public.reviews
      const { data, error } = await supabase
        .from('reviews')
        .insert({
          vehicle_id: vehicleId,
          user_id: userId,
          rating,
          body: body.trim(),
        })
        .select(`
          id,
          vehicle_id,
          user_id,
          rating,
          body,
          created_at,
          profiles (
            display_name,
            avatar_url
          ),
          vehicles (
            year,
            version,
            model,
            brand
          )
        `)
        .single();

      if (error) {
        return { review: null, error: error.message };
      }

      return { review: data as any, error: null };
    } catch (err: any) {
      return { review: null, error: err?.message || 'Error inesperado al enviar la reseña.' };
    }
  },

  /**
   * Actualizar una reseña existente
   */
  async updateReview(
    reviewId: string,
    rating: number,
    body: string,
    vehicleId?: string
  ): Promise<{ review: Review | null; error: string | null }> {
    try {
      if (rating < 1 || rating > 5) {
        return { review: null, error: 'La calificación debe estar entre 1 y 5 estrellas.' };
      }

      if (!body.trim()) {
        return { review: null, error: 'El comentario de la reseña no puede estar vacío.' };
      }

      const updateData: any = {
        rating,
        body: body.trim(),
        updated_at: new Date().toISOString(),
      };
      if (vehicleId) {
        updateData.vehicle_id = vehicleId;
      }

      const { data, error } = await supabase
        .from('reviews')
        .update(updateData)
        .eq('id', reviewId)
        .select(`
          id,
          vehicle_id,
          user_id,
          rating,
          body,
          created_at,
          profiles (
            display_name,
            avatar_url
          ),
          vehicles (
            year,
            version,
            model,
            brand
          )
        `)
        .single();

      if (error) {
        return { review: null, error: error.message };
      }

      return { review: data as any, error: null };
    } catch (err: any) {
      return { review: null, error: err?.message || 'Error al actualizar la reseña.' };
    }
  },

  /**
   * Eliminar una reseña existente por su ID
   */
  async deleteReview(reviewId: string): Promise<boolean> {
    try {
      const { error } = await supabase
        .from('reviews')
        .delete()
        .eq('id', reviewId);

      if (error) {
        console.error('Error deleting review:', error.message);
        return false;
      }
      return true;
    } catch (err) {
      console.error('Unexpected error deleting review:', err);
      return false;
    }
  },
};
