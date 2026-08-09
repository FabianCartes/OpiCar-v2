import { supabase } from '../lib/supabase';
import { AISummary, Review, Vehicle } from '../types/vehicle';

const GEMINI_API_KEY =
  process.env.EXPO_PUBLIC_GEMINI_API_KEY ||
  process.env.GEMINI_API_KEY ||
  '';

const inFlightRequests = new Map<string, Promise<AISummary | null>>();

export const geminiService = {
  /**
   * Obtener o generar el resumen con IA Gemini para un vehículo
   */
  async getOrGenerateAISummary(
    vehicle: Vehicle,
    reviews: Review[]
  ): Promise<AISummary | null> {
    const vehicleId = vehicle.id;

    // Si hay una petición en curso para este vehículo, esperar esa misma promesa
    if (inFlightRequests.has(vehicleId)) {
      return inFlightRequests.get(vehicleId)!;
    }

    const requestPromise = (async () => {
      try {
        // 1. Consultar si ya existe un resumen guardado en Supabase
        const { data: cachedSummary, error: fetchError } = await supabase
          .from('ai_summaries')
          .select('*')
          .eq('vehicle_id', vehicleId)
          .maybeSingle();

        if (!fetchError && cachedSummary) {
          // Si la cantidad de reseñas no ha cambiado, devolvemos el resumen guardado al instante
          if (cachedSummary.based_on_review_count === reviews.length) {
            return {
              id: cachedSummary.id,
              vehicle_id: cachedSummary.vehicle_id,
              pros: Array.isArray(cachedSummary.pros) ? cachedSummary.pros : [],
              cons: Array.isArray(cachedSummary.cons) ? cachedSummary.cons : [],
              verdict: cachedSummary.verdict || '',
              based_on_review_count: cachedSummary.based_on_review_count,
              updated_at: cachedSummary.updated_at,
            };
          }
        }

        // 2. Si no hay suficiente información de API Key
        if (!GEMINI_API_KEY) {
          return this.createFallbackSummary(vehicle, reviews);
        }

      // Si no hay reseñas aún, generar resumen basado en specs del vehículo
      const reviewTexts = reviews.length > 0
        ? reviews.map((r) => `- [${r.rating}/5 estrellas]: ${r.body}`).join('\n')
        : 'No hay opiniones de conductores aún. Analiza basado en las especificaciones técnicas del modelo.';

      const promptText = `
Eres un analista experto automotriz para la aplicación OpiCar.
Analiza la información y las opiniones reales sobre este vehículo:

Vehículo: ${vehicle.brand} ${vehicle.model} ${vehicle.version || ''} (${vehicle.year})
Motor: ${vehicle.engine_cc || 'N/A'} cc | Potencia: ${vehicle.horsepower || 'N/A'} HP
Combustible: ${vehicle.fuel_type || 'N/A'} | Transmisión: ${vehicle.transmission || 'N/A'} | Tracción: ${vehicle.drivetrain || 'N/A'}
Equipamiento: ${vehicle.equipment ? vehicle.equipment.join(', ') : 'Estándar'}

Opiniones de conductores:
${reviewTexts}

REGLA DE RESPUESTA:
Debes responder ÚNICAMENTE con un objeto JSON válido (sin código markdown ni explicaciones externas) usando el siguiente formato exacto con EXACTAMENTE 3 PROS Y 3 CONTRAS:
{
  "pros": ["Ventaja 1", "Ventaja 2", "Ventaja 3"],
  "cons": ["Desventaja o cuidado 1", "Desventaja o cuidado 2", "Desventaja o cuidado 3"],
  "verdict": "Resumen conciso y veredicto de 2-3 oraciones sobre el desempeño, confiabilidad y conveniencia de este vehículo."
}
`;

      // 3. Llamar a la API REST de Google Gemini (Probando gemini-2.5-flash, gemini-2.0-flash y gemini-2.0-flash-lite)
      const modelsToTry = ['gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-2.0-flash-lite'];
      let rawOutput: string | null = null;

      for (const modelName of modelsToTry) {
        try {
          const apiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${GEMINI_API_KEY}`;
          const response = await fetch(apiUrl, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              contents: [
                {
                  parts: [{ text: promptText }],
                },
              ],
            }),
          });

          if (response.ok) {
            const jsonResult = await response.json();
            rawOutput = jsonResult.candidates?.[0]?.content?.parts?.[0]?.text || null;
            if (rawOutput) break;
          }
        } catch (e) {
          // Continuar en caso de fallo de red o limite de cuotas
        }
      }

      if (!rawOutput) {
        return this.createFallbackSummary(vehicle, reviews);
      }

      // Limpiar formato markdown ```json ... ``` si Gemini lo incluye
      const cleanedJson = rawOutput
        .replace(/```json/gi, '')
        .replace(/```/g, '')
        .trim();

      const parsedData = JSON.parse(cleanedJson);

      const rawPros = Array.isArray(parsedData.pros) ? parsedData.pros : ['Buen rendimiento general'];
      const rawCons = Array.isArray(parsedData.cons) ? parsedData.cons : ['Mantenimiento regular requerido'];

      const newAISummary: AISummary = {
        vehicle_id: vehicle.id,
        pros: rawPros.slice(0, 3),
        cons: rawCons.slice(0, 3),
        verdict: parsedData.verdict || 'Modelo balanceado dentro de su categoría.',
        based_on_review_count: reviews.length,
        updated_at: new Date().toISOString(),
      };

      // 4. Guardar / Actualizar en Supabase (upsert)
      try {
        await supabase.from('ai_summaries').upsert(
          {
            vehicle_id: vehicle.id,
            pros: newAISummary.pros,
            cons: newAISummary.cons,
            verdict: newAISummary.verdict,
            based_on_review_count: newAISummary.based_on_review_count,
            updated_at: newAISummary.updated_at,
          },
          { onConflict: 'vehicle_id' }
        );
      } catch (saveErr) {
        console.warn('No se pudo guardar el resumen de IA en BD:', saveErr);
      }

        return newAISummary;
      } catch (err) {
        console.error('Error generando resumen con IA Gemini:', err);
        return this.createFallbackSummary(vehicle, reviews);
      } finally {
        inFlightRequests.delete(vehicleId);
      }
    })();

    inFlightRequests.set(vehicleId, requestPromise);
    return requestPromise;
  },

  /**
   * Resumen de respaldo local en caso de falla de red o falta de API key
   */
  createFallbackSummary(vehicle: Vehicle, reviews: Review[]): AISummary {
    const pros = [
      `Cilindrada de ${vehicle.engine_cc || 1600} cc con buen equilibrio urbano.`,
      `Transmisión ${vehicle.transmission || 'Manual'} confiable.`,
    ];

    if (vehicle.equipment && vehicle.equipment.length > 0) {
      pros.push(`Equipado con ${vehicle.equipment.slice(0, 2).join(', ')}.`);
    }

    const cons = [
      'Verificar historial de mantenimientos periódicos.',
      'Revisar desgaste normal de frenos y neumáticos.',
    ];

    return {
      vehicle_id: vehicle.id,
      pros,
      cons,
      verdict: `El ${vehicle.brand} ${vehicle.model} (${vehicle.year}) destaca dentro del segmento por sus especificaciones de ${vehicle.fuel_type || 'Bencina'}.`,
      based_on_review_count: reviews.length,
    };
  },
};
