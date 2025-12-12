export type PropertyPurpose = 'venda' | 'locacao' | 'venda_locacao';
export type PropertyType = 'casa' | 'apartamento' | 'studio' | 'terreno' | 'sala_comercial' | 'cobertura' | 'kitnet' | 'sobrado' | 'chacara' | 'fazenda';
export type PropertyStatus = 'disponivel' | 'vendido' | 'alugado' | 'em_construcao' | 'na_planta' | 'reservado';

export interface Property {
  id: string;
  user_id: string;
  name: string;
  internal_code?: string;
  purpose: PropertyPurpose;
  type: PropertyType;
  status: PropertyStatus;
  description?: string;
  
  // Technical details
  built_area?: number;
  land_area?: number;
  bedrooms: number;
  suites: number;
  bathrooms: number;
  parking_spots: number;
  property_age?: number;
  floor?: number;
  accepts_pets: boolean;
  has_leisure_area: boolean;
  has_barbecue: boolean;
  has_pool: boolean;
  has_gym: boolean;
  has_playground: boolean;
  has_elevator: boolean;
  has_security: boolean;
  has_furnished: boolean;
  
  // Location
  address?: string;
  neighborhood?: string;
  city?: string;
  state?: string;
  zip_code?: string;
  reference_point?: string;
  latitude?: number;
  longitude?: number;
  distance_school?: string;
  distance_bus?: string;
  distance_metro?: string;
  distance_market?: string;
  
  // Values
  price?: number;
  minimum_down_payment?: number;
  installment_value?: number;
  condo_fee?: number;
  iptu_monthly?: number;
  accepts_financing: boolean;
  accepts_fgts: boolean;
  
  created_at: string;
  updated_at: string;
}

export interface PropertyDocument {
  id: string;
  property_id: string;
  name: string;
  type?: string;
  file_url: string;
  file_type?: string;
  created_at: string;
}

export interface PropertyMedia {
  id: string;
  property_id: string;
  url: string;
  type: 'image' | 'video' | 'tour_virtual';
  is_cover: boolean;
  order_index: number;
  created_at: string;
}

export interface PropertyFormData {
  name: string;
  internal_code?: string;
  purpose: PropertyPurpose;
  type: PropertyType;
  status: PropertyStatus;
  description?: string;
  built_area?: number;
  land_area?: number;
  bedrooms: number;
  suites: number;
  bathrooms: number;
  parking_spots: number;
  property_age?: number;
  floor?: number;
  accepts_pets: boolean;
  has_leisure_area: boolean;
  has_barbecue: boolean;
  has_pool: boolean;
  has_gym: boolean;
  has_playground: boolean;
  has_elevator: boolean;
  has_security: boolean;
  has_furnished: boolean;
  address?: string;
  neighborhood?: string;
  city?: string;
  state?: string;
  zip_code?: string;
  reference_point?: string;
  latitude?: number;
  longitude?: number;
  distance_school?: string;
  distance_bus?: string;
  distance_metro?: string;
  distance_market?: string;
  price?: number;
  minimum_down_payment?: number;
  installment_value?: number;
  condo_fee?: number;
  iptu_monthly?: number;
  accepts_financing: boolean;
  accepts_fgts: boolean;
}

export const PROPERTY_PURPOSES: { value: PropertyPurpose; label: string }[] = [
  { value: 'venda', label: 'Venda' },
  { value: 'locacao', label: 'Locação' },
  { value: 'venda_locacao', label: 'Venda e Locação' },
];

export const PROPERTY_TYPES: { value: PropertyType; label: string }[] = [
  { value: 'apartamento', label: 'Apartamento' },
  { value: 'casa', label: 'Casa' },
  { value: 'studio', label: 'Studio' },
  { value: 'cobertura', label: 'Cobertura' },
  { value: 'kitnet', label: 'Kitnet' },
  { value: 'sobrado', label: 'Sobrado' },
  { value: 'terreno', label: 'Terreno' },
  { value: 'sala_comercial', label: 'Sala Comercial' },
  { value: 'chacara', label: 'Chácara' },
  { value: 'fazenda', label: 'Fazenda' },
];

export const PROPERTY_STATUSES: { value: PropertyStatus; label: string }[] = [
  { value: 'disponivel', label: 'Disponível' },
  { value: 'vendido', label: 'Vendido' },
  { value: 'alugado', label: 'Alugado' },
  { value: 'em_construcao', label: 'Em Construção' },
  { value: 'na_planta', label: 'Na Planta' },
  { value: 'reservado', label: 'Reservado' },
];

export const DOCUMENT_TYPES = [
  { value: 'matricula', label: 'Matrícula' },
  { value: 'iptu', label: 'IPTU' },
  { value: 'planta', label: 'Planta' },
  { value: 'contrato', label: 'Contrato' },
  { value: 'laudo', label: 'Laudo' },
  { value: 'regularizacao', label: 'Regularização' },
  { value: 'outro', label: 'Outro' },
];
