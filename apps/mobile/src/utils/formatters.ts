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

  // 1. Revisar si existe un nombre comercial en nuestro mapeo oficial (ej: Subaru J10 -> Justy J10)
  const mapped = getMappedModelName(brand, model);
  if (mapped) {
    return mapped;
  }

  // 2. Reemplazar guiones bajos de la base de datos (ej: "1000_COACH" -> "1000 Coach")
  let cleanModel = model.replace(/_/g, ' ').trim();

  // 3. Limpiar versión
  const cleanVersion = version && version.trim().toUpperCase() !== 'SIN VERSION'
    ? version.trim()
    : '';

  // 4. Caso: Si el modelo es solo un número o cilindraje (ej: "150", "125CC", "250")
  if (/^[\d.]+\s*(CC|KG)?$/i.test(cleanModel)) {
    if (cleanVersion && cleanVersion.length > 2) {
      return toTitleCase(cleanVersion);
    }
    return toTitleCase(cleanModel.toUpperCase().includes('CC') ? cleanModel : `${cleanModel} cc`);
  }

  // 5. Caso normal: Title Case limpio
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
