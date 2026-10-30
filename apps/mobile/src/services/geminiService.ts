import { supabase } from '../lib/supabase';
import { reviewFingerprint } from '../utils/reviewFingerprint';
import type { AISummary, Review, Vehicle } from '../types/vehicle';

const pending = new Map<string, Promise<AISummary | null>>();
const generationEnabled = process.env.EXPO_PUBLIC_AI_GENERATION_ENABLED === 'true';

function validSummary(value: unknown, fingerprint: string): value is AISummary {
  if (!value || typeof value !== 'object') return false;
  const item = value as AISummary;
  return item.reviews_fingerprint === fingerprint && item.source === 'gemini' &&
    typeof item.verdict === 'string' && Array.isArray(item.pros) && Array.isArray(item.cons) &&
    item.pros.every(pro => typeof pro === 'string') && item.cons.every(con => typeof con === 'string');
}

export const geminiService = {
  async getOrGenerateAISummary(vehicle: Vehicle, reviews: Review[]): Promise<AISummary | null> {
    const fingerprint = reviewFingerprint(reviews);
    const key = vehicle.id + ':' + fingerprint;
    const existing = pending.get(key);
    if (existing) return existing;
    const request = (async () => {
      try {
        const { data, error } = await supabase.from('ai_summaries').select('*').eq('vehicle_id', vehicle.id).maybeSingle();
        if (!error && validSummary(data, fingerprint)) return data;
        if (generationEnabled && reviews.length) {
          // The Edge Function independently validates auth, data and its cost switch.
          const { data: generated, error: generateError } = await supabase.functions.invoke('generate-summary', {
            body: { vehicle_id: vehicle.id },
          });
          if (!generateError && validSummary(generated, fingerprint)) return generated;
        }
        return this.createFallbackSummary(vehicle, reviews);
      } catch { return this.createFallbackSummary(vehicle, reviews); }
    })();
    pending.set(key, request);
    try { return await request; } finally { pending.delete(key); }
  },

  createFallbackSummary(vehicle: Vehicle, reviews: Review[]): AISummary {
    const facts: string[] = [];
    if (vehicle.engine_cc != null && vehicle.engine_cc > 0) facts.push('Cilindrada registrada: ' + vehicle.engine_cc + ' cc.');
    if (vehicle.transmission) facts.push('Transmisión registrada: ' + vehicle.transmission + '.');
    if (vehicle.fuel_type) facts.push('Combustible registrado: ' + vehicle.fuel_type + '.');
    return {
      vehicle_id: vehicle.id, pros: facts, cons: [],
      verdict: generationEnabled ? 'El resumen de opiniones no está disponible en este momento.' :
        'El resumen de opiniones no está disponible. Se muestran únicamente datos de la ficha técnica.',
      based_on_review_count: reviews.length, reviews_fingerprint: reviewFingerprint(reviews),
      source: facts.length ? 'specifications' : 'unavailable',
    };
  },
};
