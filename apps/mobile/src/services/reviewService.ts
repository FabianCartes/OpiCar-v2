import { supabase } from '../lib/supabase';
import { Review, ReviewReport } from '../types/vehicle';

export const reviewService = {
  /**
   * Obtener las reseñas asociadas a un vehículo o a todas las variantes de un modelo
   */
  async getReviewsByVehicleId(vehicleId: string, currentUserId?: string): Promise<Review[]> {
    return this.getReviewsByVehicleIds([vehicleId], currentUserId);
  },

  /**
   * Obtener las reseñas asociadas a un conjunto de variantes (Modelo completo)
   * Orden:
   * 1. La reseña del propio usuario (si existe) va en primer lugar.
   * 2. Las demás reseñas se ordenan descendentemente por likes_count y luego por fecha.
   */
  async getReviewsByVehicleIds(vehicleIds: string[], currentUserId?: string): Promise<Review[]> {
    if (!vehicleIds || vehicleIds.length === 0) return [];

    try {
      // Dividir vehicleIds en lotes de máximo 40 para evitar sobrepasar el límite de URL de PostgREST (Error 400 Bad Request)
      const BATCH_SIZE = 40;
      const batches: string[][] = [];
      for (let i = 0; i < vehicleIds.length; i += BATCH_SIZE) {
        batches.push(vehicleIds.slice(i, i + BATCH_SIZE));
      }

      const results = await Promise.all(
        batches.map(async (batch) => {
          const { data, error } = await supabase
            .from('reviews')
            .select(`
              id,
              vehicle_id,
              user_id,
              rating,
              body,
              likes_count,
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
            .in('vehicle_id', batch)
            .order('likes_count', { ascending: false })
            .order('created_at', { ascending: false });

          if (error) {
            console.error('Error fetching reviews batch:', error.message);
            return [];
          }
          return (data as any[]) || [];
        })
      );

      // Combinar todas las reseñas y eliminar duplicados
      const reviewsMap = new Map<string, Review>();
      results.flat().forEach((rev) => {
        if (!reviewsMap.has(rev.id)) {
          reviewsMap.set(rev.id, rev);
        }
      });

      let reviewsList: Review[] = Array.from(reviewsMap.values()).sort((a, b) => {
        const likesDiff = (b.likes_count || 0) - (a.likes_count || 0);
        if (likesDiff !== 0) return likesDiff;
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      });

      // Si hay un usuario autenticado, consultar qué reseñas le ha dado me gusta
      if (currentUserId && reviewsList.length > 0) {
        const reviewIds = reviewsList.map((r) => r.id);
        const { data: userLikes } = await supabase
          .from('review_likes')
          .select('review_id')
          .eq('user_id', currentUserId)
          .in('review_id', reviewIds);

        const likedSet = new Set((userLikes || []).map((l: any) => l.review_id));

        reviewsList = reviewsList.map((r) => ({
          ...r,
          user_has_liked: likedSet.has(r.id),
        }));

        // Separar la reseña del usuario autenticado si existe para posicionarla al principio
        const ownReviewIndex = reviewsList.findIndex((r) => r.user_id === currentUserId);
        if (ownReviewIndex > 0) {
          const [ownReview] = reviewsList.splice(ownReviewIndex, 1);
          reviewsList.unshift(ownReview);
        }
      }

      return reviewsList;
    } catch (err) {
      console.error('Unexpected error fetching reviews:', err);
      return [];
    }
  },

  /**
   * Dar o quitar me gusta (Like) a una reseña
   */
  async toggleLikeReview(
    reviewId: string,
    userId: string
  ): Promise<{ liked: boolean; error: string | null }> {
    try {
      // Verificar si ya le dio me gusta
      const { data: existingLike } = await supabase
        .from('review_likes')
        .select('id')
        .eq('review_id', reviewId)
        .eq('user_id', userId)
        .maybeSingle();

      if (existingLike) {
        // Quitar me gusta
        const { error } = await supabase
          .from('review_likes')
          .delete()
          .eq('id', existingLike.id);

        if (error) return { liked: true, error: error.message };
        return { liked: false, error: null };
      } else {
        // Agregar me gusta
        const { error } = await supabase
          .from('review_likes')
          .insert({ review_id: reviewId, user_id: userId });

        if (error) return { liked: false, error: error.message };
        return { liked: true, error: null };
      }
    } catch (err: any) {
      return { liked: false, error: err?.message || 'Error al procesar me gusta.' };
    }
  },

  /**
   * Enviar reporte sobre una reseña inapropiada
   */
  async createReport(
    reviewId: string,
    userId: string,
    reason: string,
    details?: string
  ): Promise<{ success: boolean; error: string | null }> {
    try {
      if (!reason.trim()) {
        return { success: false, error: 'Debe seleccionar un motivo de reporte.' };
      }

      const { error } = await supabase.from('review_reports').insert({
        review_id: reviewId,
        user_id: userId,
        reason: reason.trim(),
        details: details?.trim() || null,
      });

      if (error) {
        return { success: false, error: error.message };
      }

      return { success: true, error: null };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Error al enviar reporte.' };
    }
  },

  /**
   * Obtener lista de reportes pendientes (para administradores)
   */
  async getPendingReports(): Promise<ReviewReport[]> {
    try {
      const { data, error } = await supabase
        .from('review_reports')
        .select(`
          id,
          review_id,
          user_id,
          reason,
          details,
          status,
          created_at,
          profiles:user_id (
            display_name,
            avatar_url
          ),
          reviews:review_id (
            id,
            vehicle_id,
            user_id,
            rating,
            body,
            likes_count,
            created_at,
            profiles:user_id (
              display_name,
              avatar_url
            ),
            vehicles:vehicle_id (
              year,
              version,
              model,
              brand
            )
          )
        `)
        .eq('status', 'pending')
        .order('created_at', { ascending: false });

      if (error) {
        console.error('Error al obtener reportes pendientes:', error.message);
        return [];
      }

      return (data as any[]) || [];
    } catch (err) {
      console.error('Unexpected error fetching pending reports:', err);
      return [];
    }
  },

  /**
   * Desestimar reporte de reseña (para administradores)
   */
  async dismissReport(reportId: string): Promise<boolean> {
    try {
      const { error } = await supabase
        .from('review_reports')
        .update({ status: 'dismissed', updated_at: new Date().toISOString() })
        .eq('id', reportId);

      if (error) {
        console.error('Error al desestimar reporte:', error.message);
        return false;
      }

      return true;
    } catch (err) {
      console.error('Error inesperado al desestimar reporte:', err);
      return false;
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

      // 1. Asegurar que el usuario tenga su fila en la tabla public.profiles sin sobreescribir su nombre personalizado
      const { data: existingProfile } = await supabase
        .from('profiles')
        .select('display_name')
        .eq('id', userId)
        .maybeSingle();

      if (!existingProfile || !existingProfile.display_name) {
        const { data: userData } = await supabase.auth.getUser();
        const userObj = userData?.user;
        const fallbackName = userObj?.user_metadata?.display_name || (userObj?.email ? userObj.email.split('@')[0] : 'Conductor');

        await supabase.from('profiles').upsert(
          {
            id: userId,
            display_name: fallbackName,
            avatar_url: userObj?.user_metadata?.avatar_url || null,
          },
          { onConflict: 'id' }
        );
      }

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
          likes_count,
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
          likes_count,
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
   * Eliminar una reseña existente por su ID (cascaye likes y reportes en BD)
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

