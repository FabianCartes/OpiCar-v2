/**
 * Diccionario de mapeo comercial para convertir nombres de modelo técnicos del SII
 * a los nombres comerciales más conocidos y reconocidos por el público.
 * Enriquecido automáticamente con Gemini AI 2.5 Flash.
 */

export const BRAND_MODEL_MAPPINGS: Record<string, Record<string, string>> = {
  'ALFA ROMEO': {
    '145': '145',
    '146': '146',
  },
  'AUDI': {
    '100': '100 (Antecesor A6)',
    '80': '80 (Antecesor A4)',
    'CABRIOLET': '80 Cabriolet',
    'RSQ3': 'RS Q3',
    'SQ5': 'SQ5 Performance',
    'A3': 'A3 Sportback',
  },
  'BMW': {
    '1.602': '1602 (Serie 02)',
    '1602': '1602 (Serie 02)',
    '2002': '2002 (Serie 02)',
    '114': 'Serie 1 (114i)',
    '116': 'Serie 1 (116i)',
    '118': 'Serie 1 (118i)',
    '120': 'Serie 1 (120i)',
    '125': 'Serie 1 (125i)',
    '128TI': 'Serie 1 (128ti)',
    '130': 'Serie 1 (130i)',
    '135': 'Serie 1 (135i)',
    '218': 'Serie 2 (218i)',
    '220': 'Serie 2 (220i)',
    '30E': 'Serie 3 (330e)',
  },
  'CHEVROLET': {
    '1.300_KG': 'N300 Max / Camión 1.300 kg',
    '1300_KG': 'N300 Max / Camión 1.300 kg',
    'APACHE-10': 'Apache C-10',
    'APACHE-20': 'Apache C-20',
    'BEAUVILLE': 'Vandura Beauville',
    'BYSCAINE': 'Biscayne',
  },
  'DATSUN': {
    '120': '120Y',
    '1200': '1200 Pickup',
  },
  'FORD': {
    '1.000_KG': 'F-1000 / Camión 1.000 kg',
  },
  'GASGAS': {
    'EC': 'EC 300',
    'EX': 'EX 350F',
    'MC': 'MC 65',
  },
  'GILERA': {
    'GP': 'GP 800',
  },
  'GUZZI': {
    '850CC': 'Moto Guzzi 850',
    'V7': 'V7 Racer',
    'V9': 'V9 Bobber',
  },
  'HARLEY-DAVIDSON': {
    '175CC': '175cc',
    '250CC': '250cc',
    'FLD': 'Dyna Switchback',
    'FLH': 'Electra Glide Revival',
    'FLS': 'Softail Slim',
    'FXD': 'Dyna Super Glide FXD',
    'FXS': 'Softail Blackline',
    'LH': 'Sportster 1200 Custom',
    'RA1250S': 'Pan America Special',
    'RH1250S': 'Sportster S',
    'RH975S': 'Nightster Special',
    'XB': 'Buell Ulysses XB',
    'XL': 'Sportster 883 Custom',
    'XLH': 'Sportster XLH',
    'XR': 'XR1200 Sportster',
  },
  'HONDA': {
    '100 CC': 'Lead 100',
    '100CC': 'Lead 100',
    '125CC': 'Elite / PCX 125',
    '175CC': 'CB 175',
    'AX1': 'AX-1 250',
    'CB': 'CB450',
    'CD': 'CD70',
    'CG': 'CG 125',
    'CT': 'CT90 Trail',
    'ST': 'ST70 Dax',
    'XL': 'XL75 Trail',
  },
  'HYUNDAI': {
    '100': 'Porter H100',
  },
  'MAZDA': {
    '121': '121 / Demio',
    '323': '323 / Familia',
    '616': '616 Capella',
    '626': '626 Capella',
    '808': '808 Mizer',
    '929': '929 Luce',
    'ARTIS': '323 Artis',
    'CREW': 'B-Series Crew Cab',
  },
  'NISSAN': {
    '180': '180SX',
    '200': '200SX / Silvia',
    '240': '240SX',
    '280': '280ZX',
    '300': '300ZX',
    '500-KG': 'Datsun 500kg Pickup',
    'AD-WAGON': 'AD Wagon',
    'C20': 'Vanette C20',
  },
  'PEUGEOT': {
    '106': '106',
  },
  'RENAULT': {
    '11': '11',
  },
  'SUBARU': {
    '1.6': 'Leone 1.6',
    'J10': 'Justy',
    'J12': 'Justy',
    'JUSTY': 'Justy',
    'DL': 'Leone DL',
    'GL': 'Leone GL',
    'GLF': 'Leone GLF',
    'LOYALE': 'Leone Loyale',
    'MV': 'Brumby / MV',
    '4WD': 'Leone 4WD',
    '600': 'Rex 600',
    '700': 'Rex 700',
    'HARDTOP': 'Leone Hardtop',
    'HATCHBACK': 'Leone Hatchback',
    'COUPE': 'Leone Coupé',
    'UTILITARIO': 'Leone Utilitario',
  },
  'TOYOTA': {
    'ADVANTAGE': 'Hilux Advantage',
    'COMMUTER': 'HiAce Commuter',
    'LITE': 'LiteAce',
    'STOUT': 'Stout Pickup',
    'LEXUS': 'Lexus Series',
  },
};

/**
 * Normaliza el nombre del modelo usando el diccionario comercial si existe
 */
export function getMappedModelName(brand: string, model: string): string | null {
  if (!brand || !model) return null;
  const upperBrand = brand.trim().toUpperCase();
  const upperModel = model.trim().toUpperCase().replace(/_/g, ' ');

  const brandMappings = BRAND_MODEL_MAPPINGS[upperBrand];
  if (brandMappings) {
    if (brandMappings[upperModel]) {
      return brandMappings[upperModel];
    }
    const noSpaceModel = upperModel.replace(/\s+/g, '');
    if (brandMappings[noSpaceModel]) {
      return brandMappings[noSpaceModel];
    }
  }

  return null;
}
