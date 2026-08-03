import { getMappedModelName } from './modelMappings';

/**
 * Normaliza y formatea nombres de marca, modelo y versión provenientes del SII
 * para que sean legibles y elegantes en la interfaz de usuario.
 */

// Convierte TEXTO EN MAYÚSCULAS a Title Case (ej: "TOYOTA YARIS" -> "Toyota Yaris")
export function toTitleCase(str: string): string {
  if (!str) return '';
  return str
    .trim()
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

  // 4. Caso: Si el modelo es solo un número o motor (ej: "1.6") y la versión trae el nombre real
  if (/^[\d.]+\s*(CC|KG)?$/i.test(cleanModel) && cleanVersion) {
    return toTitleCase(`${cleanVersion} ${cleanModel}`);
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
