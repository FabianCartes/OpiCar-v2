import { supabase } from '../lib/supabase';
import { Review, ReviewReport } from '../types/vehicle';
import { fetchAllRows } from '../lib/pagination';
import { errorMessage, requireSuccess } from '../lib/serviceErrors';
import { emitDataChange } from '../lib/dataEvents';

const reviewFields = 'id,vehicle_id,user_id,rating,body,likes_count,created_at,updated_at,profiles(display_name,avatar_url),vehicles(year,version,model,brand,image_url,image_credit)';
const validate = (rating: number, body: string) => {
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) throw new Error('La calificación debe estar entre 1 y 5 estrellas.');
  if (!body.trim() || body.trim().length > 5000) throw new Error('Escribe un comentario de entre 1 y 5000 caracteres.');
};
export const reviewService = {
  async getReviewsByVehicleId(vehicleId: string, currentUserId?: string): Promise<Review[]> {
    return this.getReviewsByVehicleIds([vehicleId], currentUserId);
  },
  async getReviewsByVehicleIds(vehicleIds: string[], currentUserId?: string): Promise<Review[]> {
    const rows: Review[] = [];
    for (let offset = 0; offset < vehicleIds.length; offset += 40) {
      rows.push(...await fetchAllRows<Review>((from, to) => supabase.from('reviews').select(reviewFields)
        .in('vehicle_id', vehicleIds.slice(offset, offset + 40)).order('id').range(from, to),
        'No se pudieron cargar las reseñas.'));
    }
    const reviews = Array.from(new Map(rows.map(r => [r.id, r])).values());
    const likes = currentUserId ? await fetchAllRows<{review_id: string}>((from, to) => supabase.from('review_likes')
      .select('review_id').eq('user_id', currentUserId).order('id').range(from, to), 'No se pudieron cargar tus me gusta.') : [];
    const liked = new Set(likes.map(l => l.review_id));
    return reviews.map(r => ({ ...r, user_has_liked: liked.has(r.id) })).sort((a,b) =>
      Number(b.user_id === currentUserId) - Number(a.user_id === currentUserId)
      || (b.likes_count || 0) - (a.likes_count || 0) || b.created_at.localeCompare(a.created_at) || a.id.localeCompare(b.id));
  },
  async getUserReviews(userId: string): Promise<Review[]> {
    return fetchAllRows<Review>((from, to) => supabase.from('reviews').select(reviewFields)
      .eq('user_id', userId).order('created_at', { ascending: false }).order('id').range(from, to), 'No se pudieron cargar tus reseñas.');
  },
  async toggleLikeReview(reviewId: string, _userId: string): Promise<{liked: boolean; error: string|null}> {
    try {
      const {data,error} = await supabase.rpc('toggle_review_like', {p_review_id: reviewId});
      requireSuccess(error, 'No se pudo guardar el me gusta.');
      if (typeof data !== 'boolean') throw new Error('El servidor no confirmó el me gusta.');
      emitDataChange({entity:'reviews'});
      return {liked:data,error:null};
    } catch(error) { return {liked:false,error:errorMessage(error,'No se pudo guardar el me gusta.')}; }
  },
  async createReport(reviewId: string, userId: string, reason: string, details?: string): Promise<{success:boolean;error:string|null}> {
    try {
      if (!reason.trim()) throw new Error('Selecciona un motivo para el reporte.');
      const {error} = await supabase.from('review_reports').insert({review_id:reviewId,user_id:userId,reason:reason.trim(),details:details?.trim()||null});
      requireSuccess(error,'No se pudo enviar el reporte.');
      return {success:true,error:null};
    } catch(error) { return {success:false,error:errorMessage(error,'No se pudo enviar el reporte.')}; }
  },
  async getPendingReports(): Promise<ReviewReport[]> {
    return fetchAllRows<ReviewReport>((from,to) => supabase.from('review_reports')
      .select('id,review_id,user_id,reason,details,status,created_at,profiles:user_id(display_name,avatar_url),reviews:review_id('+reviewFields+')')
      .eq('status','pending').order('created_at',{ascending:false}).order('id').range(from,to), 'No se pudieron cargar los reportes.');
  },
  async dismissReport(reportId: string): Promise<boolean> {
    const {data,error} = await supabase.from('review_reports').update({status:'dismissed',updated_at:new Date().toISOString()})
      .eq('id',reportId).select('id');
    return !error && !!data?.length;
  },
  async createReview(vehicleId:string,userId:string,rating:number,body:string): Promise<{review:Review|null;error:string|null}> {
    try {
      validate(rating,body);
      const {data,error} = await supabase.from('reviews').insert({vehicle_id:vehicleId,user_id:userId,rating,body:body.trim()}).select(reviewFields).single();
      requireSuccess(error,'No se pudo publicar la reseña.');
      if (!data) throw new Error('El servidor no confirmó la reseña.');
      emitDataChange({entity:'reviews',userId});
      return {review:data as unknown as Review,error:null};
    } catch(error) { return {review:null,error:errorMessage(error,'No se pudo publicar la reseña.')}; }
  },
  async updateReview(reviewId:string,rating:number,body:string,vehicleId?:string): Promise<{review:Review|null;error:string|null}> {
    try {
      validate(rating,body);
      const {data,error} = await supabase.from('reviews').update({rating,body:body.trim(),...(vehicleId ? {vehicle_id:vehicleId} : {})})
        .eq('id',reviewId).select(reviewFields).single();
      requireSuccess(error,'No se pudo actualizar la reseña.');
      if (!data) throw new Error('El servidor no confirmó la reseña.');
      emitDataChange({entity:'reviews'});
      return {review:data as unknown as Review,error:null};
    } catch(error) { return {review:null,error:errorMessage(error,'No se pudo actualizar la reseña.')}; }
  },
  async deleteReview(reviewId:string): Promise<boolean> {
    const {data,error} = await supabase.from('reviews').delete().eq('id',reviewId).select('id');
    if (error || !data?.length) return false;
    emitDataChange({entity:'reviews'});
    return true;
  },
};

