import { getMappedModelName } from './modelMappings';

/**
 * Normaliza y formatea nombres de marca, modelo y versión provenientes del SII
 * para que sean legibles y elegantes en la interfaz de usuario.
 */

const BRAND_CORRECTIONS: Record<string, string> = {
  'ACUR': 'Acura',
  'ACURA': 'Acura',
  'ALFA': 'Alfa Romeo',
  'ALFA ROMEO': 'Alfa Romeo',
  'MERCEDES': 'Mercedes-Benz',
  'MERCEDES-BENZ': 'Mercedes-Benz',
  'VW': 'Volkswagen',
  'VOLKSWAGEN': 'Volkswagen',
  'GREAT WALL': 'Great Wall',
  'GWM': 'Great Wall Motors',
};

// Convierte TEXTO EN MAYÚSCULAS a Title Case (ej: "TOYOTA YARIS" -> "Toyota Yaris")
export function toTitleCase(str: string): string {
  if (!str) return '';
  const trimmed = str.trim();
  const upper = trimmed.toUpperCase();
  if (BRAND_CORRECTIONS[upper]) {
    return BRAND_CORRECTIONS[upper];
  }
  return trimmed
    .toLowerCase()
    .split(' ')
    .map((word) => {
      if (word.length <= 2 && ['cc', 'kg', 'sd', 'hb', 'at', 'mt', 'cv', 'v6', 'v8', 'rs', 'gt', 'dl', 'gl', 'lx', 'ex'].includes(word)) {
        return word.toUpperCase();
      }
      return word.charAt(0).toUpperCase() + word.slice(1);
    })
    .join(' ');
}

/**
 * Retorna el nombre comercial formateado y limpio del modelo
 */
export function formatModelName(brand: string, model: string, version?: string | null): string {
  if (!model) return toTitleCase(brand);

  // 1. Revisar si existe un nombre comercial en nuestro mapeo oficial
  const mapped = getMappedModelName(brand, model);
  if (mapped) {
    return mapped;
  }

  // 2. Reemplazar guiones bajos de la base de datos (ej: "1000_COACH" -> "1000 Coach")
  let cleanModel = model.replace(/_/g, ' ').trim();

  // 3. Limpiar versión
  const cleanVersion = version && version.trim().toUpperCase() !== 'SIN VERSION'
    ? version.replace(/_/g, ' ').trim()
    : '';

  // 4. Caso: Si el modelo es solo número, cilindraje o código recortado (ej: "1.6", "2.0", "1600", "1.6 HB", "2.0 GL", "1600 CC")
  const isOnlyDisplacementOrCode =
    /^[\d.]+\s*(CC|KG|L|HB|SD|AT|MT|GL|GX|GLS|EX|LX)?$/i.test(cleanModel) ||
    /^\d+(\.\d+)?$/i.test(cleanModel);

  if (isOnlyDisplacementOrCode && cleanVersion) {
    // Extraer palabras significativas de la versión que representan el verdadero nombre comercial (ej: "ACCENT 1.6 GL AT" -> "Accent")
    const ignoreWords = new Set(['SIN', 'VERSION', 'GL', 'GX', 'GLS', 'EX', 'LX', 'AT', 'MT', '4X4', '4X2', '2WD', '4WD', 'AWD', 'STD', 'FULL', 'LIMITED', 'DELUXE']);
    const parts = cleanVersion.split(/\s+/).filter(w => {
      const up = w.toUpperCase();
      if (ignoreWords.has(up)) return false;
      if (/^[\d.]+(CC|L|KG)?$/i.test(up)) return false;
      return true;
    });

    if (parts.length > 0) {
      return toTitleCase(parts.slice(0, 2).join(' '));
    }
  }

  // 5. Limpieza general
  cleanModel = cleanModel.replace(/\s+/g, ' ');
  return toTitleCase(cleanModel);
}

/**
 * Retorna la etiqueta de versión limpia (omite "SIN VERSION" o textos duplicados del modelo)
 */
export function formatVersionName(model: string, version?: string | null): string | null {
  if (!version) return null;

  const cleanVer = version.trim();
  const upperVer = cleanVer.toUpperCase();
  const upperModel = model.trim().toUpperCase();

  if (upperVer === 'SIN VERSION' || upperVer === upperModel) {
    return null;
  }

  return toTitleCase(cleanVer);
}
