export interface Vehicle {
  id: string;
  model_id?: string;
  sii_code: string;
  year: number;
  vehicle_type?: string | null;
  brand: string;
  model: string;
  version?: string | null;
  doors?: number | null;
  engine_cc?: number | null;
  horsepower?: number | null;
  fuel_type?: string | null;
  transmission?: string | null;
  gears?: number | null;
  drivetrain?: string | null;
  country_origin?: string | null;
  equipment_codes?: string | null;
  equipment?: string[] | null;
  fiscal_valuation?: number | null;
  circulation_permit?: number | null;
  ev_benefit_law_21505?: string | null;
  image_url?: string | null;
  image_credit?: string | null;
  image_source_url?: string | null;
  image_license?: string | null;
  image_license_url?: string | null;
  image_changes?: string | null;
  valuation_year: number;
  created_at?: string;
  updated_at?: string;
}

export interface Review {
  id: string;
  vehicle_id: string;
  user_id: string;
  rating: number;
  body: string;
  likes_count?: number;
  user_has_liked?: boolean;
  created_at: string;
  updated_at?: string;
  profiles?: {
    display_name: string | null;
    avatar_url: string | null;
  };
  vehicles?: {
    year?: number;
    version?: string;
    model?: string;
    brand?: string;
  };
}

export interface ReviewReport {
  id: string;
  review_id: string;
  user_id: string;
  reason: string;
  details?: string | null;
  status: 'pending' | 'dismissed' | 'resolved';
  created_at: string;
  updated_at?: string;
  profiles?: {
    display_name: string | null;
    avatar_url: string | null;
  };
  reviews?: Review;
}

export interface AISummary {
  id?: string;
  vehicle_id: string;
  pros: string[];
  cons: string[];
  verdict: string;
  based_on_review_count: number;
  updated_at?: string;
  reviews_fingerprint?: string;
  source?: 'gemini' | 'specifications' | 'unavailable';
}

export interface GroupedVehicleModel {
  id: string;
  modelId?: string;
  brand: string;
  model: string;
  minYear: number;
  maxYear: number;
  totalVariants: number;
  representativeVehicle: Vehicle;
  averageRating?: number | null;
  reviewCount?: number;
}

export interface VehicleFilterParams {
  search?: string;
  model?: string;
  brand?: string;
  brands?: string[];
  fuelType?: string;
  fuelTypes?: string[];
  transmission?: string;
  transmissions?: string[];
  drivetrain?: string;
  drivetrains?: string[];
  vehicleType?: string;
  vehicleTypes?: string[];
  minCc?: number;
  maxCc?: number;
  minPermit?: number;
  maxPermit?: number;
  year?: number;
  page?: number;
  limit?: number;
}
