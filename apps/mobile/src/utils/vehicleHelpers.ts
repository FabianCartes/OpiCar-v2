import { Vehicle } from '../types/vehicle';

export interface VehicleBodyTypeInfo {
  label: string;
  iconName: string;
  iconFamily: 'MaterialCommunityIcons' | 'Ionicons';
}

/**
 * Determina el tipo de carrocería y el ícono vectorial (silueta) a partir
 * de la información de un vehículo (vehicle_type, model, version).
 * Usa nombres de íconos válidos en MaterialCommunityIcons.
 */
export function getVehicleBodyTypeInfo(vehicle?: Partial<Vehicle> | null): VehicleBodyTypeInfo {
  if (!vehicle) {
    return {
      label: 'Sedán',
      iconName: 'car-side',
      iconFamily: 'MaterialCommunityIcons',
    };
  }

  const vehicleType = (vehicle.vehicle_type || '').toUpperCase();
  const model = (vehicle.model || '').toUpperCase();
  const version = (vehicle.version || '').toUpperCase();
  const combined = `${vehicleType} ${model} ${version}`;

  // 1. Motocicleta
  if (
    vehicleType.includes('MOTO') ||
    combined.includes('SCOOTER') ||
    combined.includes('NINJA') ||
    combined.includes('CBR') ||
    combined.includes('YZF') ||
    combined.includes('GSX') ||
    combined.includes('VESPA')
  ) {
    return {
      label: 'Moto',
      iconName: 'motorbike',
      iconFamily: 'MaterialCommunityIcons',
    };
  }

  // 2. Pickup / Camioneta
  if (
    vehicleType.includes('CAMIONETA') ||
    combined.includes('PICKUP') ||
    combined.includes('PICK-UP') ||
    combined.includes('NP300') ||
    combined.includes('NP 300') ||
    combined.includes('NAVARA') ||
    combined.includes('RAM') ||
    combined.includes('SILVERADO') ||
    combined.includes('F-150') ||
    combined.includes('F150') ||
    combined.includes('RANGER') ||
    combined.includes('HILUX') ||
    combined.includes('D-MAX') ||
    combined.includes('DMAX') ||
    combined.includes('L200') ||
    combined.includes('AMAROK') ||
    combined.includes('BT-50') ||
    combined.includes('BT50') ||
    combined.includes('POER') ||
    combined.includes('T60') ||
    combined.includes('T8') ||
    combined.includes('MUSSO') ||
    combined.includes('ACTYON') ||
    combined.includes('SAVEIRO') ||
    combined.includes('MONTANA') ||
    combined.includes('STRADA') ||
    combined.includes('CABINA') ||
    combined.includes('CHASSIS')
  ) {
    return {
      label: 'Camioneta',
      iconName: 'car-pickup',
      iconFamily: 'MaterialCommunityIcons',
    };
  }

  // 3. SUV / 4x4 / Jeep
  if (
    combined.includes('SUV') ||
    combined.includes('4X4') ||
    combined.includes('AWD') ||
    combined.includes('CROSSOVER') ||
    combined.includes('JEEP') ||
    combined.includes('EXPLORER') ||
    combined.includes('CHEROKEE') ||
    combined.includes('PRADO') ||
    combined.includes('FORTUNER') ||
    combined.includes('RAV4') ||
    combined.includes('TUCSON') ||
    combined.includes('SPORTAGE') ||
    combined.includes('SANTA FE') ||
    combined.includes('Q5') ||
    combined.includes('Q7') ||
    combined.includes('X5') ||
    combined.includes('X3') ||
    vehicleType.includes('STATION WAGON')
  ) {
    return {
      label: 'SUV / 4x4',
      iconName: 'car-estate',
      iconFamily: 'MaterialCommunityIcons',
    };
  }

  // 4. Deportivo / Coupe
  if (
    combined.includes('COUPE') ||
    combined.includes('COUPÉ') ||
    combined.includes('MUSTANG') ||
    combined.includes('CAMARO') ||
    combined.includes('CHALLENGER') ||
    combined.includes('CORVETTE') ||
    combined.includes('SUPRA') ||
    combined.includes('GT-R') ||
    combined.includes('FERRARI') ||
    combined.includes('LAMBORGHINI') ||
    combined.includes('PORSCHE') ||
    combined.includes('911') ||
    combined.includes('AMG')
  ) {
    return {
      label: 'Deportivo',
      iconName: 'car-sports',
      iconFamily: 'MaterialCommunityIcons',
    };
  }

  // 5. Convertible / Roadster
  if (
    combined.includes('CONVERTIBLE') ||
    combined.includes('CABRIO') ||
    combined.includes('CABRIOLET') ||
    combined.includes('SPIDER') ||
    combined.includes('ROADSTER')
  ) {
    return {
      label: 'Convertible',
      iconName: 'car-convertible',
      iconFamily: 'MaterialCommunityIcons',
    };
  }

  // 6. Hatchback
  if (
    combined.includes('HATCHBACK') ||
    combined.includes('SPORTBACK') ||
    combined.includes(' HB') ||
    combined.includes('-HB') ||
    combined.includes('GTI') ||
    combined.includes('POLO') ||
    combined.includes('GOLF') ||
    combined.includes('SWIFT') ||
    combined.includes('208') ||
    combined.includes('308') ||
    combined.includes('CLIO') ||
    combined.includes('SANDERO')
  ) {
    return {
      label: 'Hatchback',
      iconName: 'car-hatchback',
      iconFamily: 'MaterialCommunityIcons',
    };
  }

  // 7. Van / Furgón
  if (
    vehicleType.includes('FURGON') ||
    vehicleType.includes('MINIBUS') ||
    vehicleType.includes('BUS') ||
    combined.includes('VAN') ||
    combined.includes('TRANSIT') ||
    combined.includes('SPRINTER') ||
    combined.includes('DUCATO') ||
    combined.includes('BERLINGO') ||
    combined.includes('PARTNER') ||
    combined.includes('KANGOO') ||
    combined.includes('N300') ||
    combined.includes('N400')
  ) {
    return {
      label: 'Furgón / Van',
      iconName: 'van-utility',
      iconFamily: 'MaterialCommunityIcons',
    };
  }

  // Default: Sedán (car-side en MaterialCommunityIcons)
  return {
    label: 'Sedán',
    iconName: 'car-side',
    iconFamily: 'MaterialCommunityIcons',
  };
}

/**
 * Retorna el nombre comercial unificado si aplica o el modelo limpio
 */
export function getMappedModelName(brand: string, model: string): string {
  if (!model) return '';
  const b = (brand || '').toUpperCase().trim();
  const m = model.trim().toUpperCase();

  if (b === 'PORSCHE') {
    if (m === 'S/T' || m === '911 S/T') return '911 S/T';
    if (m === '992' || m.includes('992')) return '911 (992)';
    if (m === 'GT3' || m.includes('GT3')) return '911 GT3';
    if (m === 'GT2' || m.includes('GT2')) return '911 GT2';
    if (m === 'CARRERA') return '911 Carrera';
    if (m === 'TURBO') return '911 Turbo';
  }

  return model.trim();
}


