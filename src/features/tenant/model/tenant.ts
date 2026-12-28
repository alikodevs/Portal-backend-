export interface TenantLocation {
  name: string;
  address: string;
  city: string;
  state: string;
  zip: string;
  phone: string;
  officePhone?: string;
}

export interface TenantBranding {
  firm_name: string;
  short_name: string;
  attorney_name: string;
  title: string;
  credentials: string;
  tagline: string;
  bio: string;
  years_experience: number;
  consultation_fee: number;
  phone: string;
  office_phone?: string;
  email: string;
  address: string;
  locations: TenantLocation[];
  bar_associations: string[];
  bar_number?: string;
  id_prefix?: string;
  practice_areas_summary?: string;
  consultation_pricing?: {
    default_fee?: number;
    by_type?: Record<string, number>;
    by_practice?: Record<string, number>;
    application_fees?: Record<string, number>;
  };
}

export interface TenantData {
  id: string;
  name: string;
  subdomain: string;
  logo_url?: string | null;
  tagline?: string | null;
  primary_color: string;
  secondary_color: string;
  contact_email?: string | null;
  phone?: string | null;
  address?: string | null;
  time_zone?: string;
  branding?: TenantBranding | null;
  enabled_modules?: string[];
}

export interface TenantContextValue {
  tenant: TenantData | null;
  branding: TenantBranding;
  activeSlug: string;
  switchTenant: (slug: string) => void;
  isLoading: boolean;
  isUpdating: boolean;
  error: Error | null;
  refreshTenant: () => Promise<void>;
  updateFirmSettings: (data: Partial<TenantData>) => Promise<TenantData>;
}
