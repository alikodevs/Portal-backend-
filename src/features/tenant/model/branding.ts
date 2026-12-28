import { FIRM_INFO, ATTORNEY_INFO } from '@/lib/constants';
import type { TenantBranding, TenantData } from './tenant';

const DEFAULT_BRANDING: TenantBranding = {
  firm_name: FIRM_INFO.name,
  short_name: FIRM_INFO.shortName,
  attorney_name: ATTORNEY_INFO.name,
  title: ATTORNEY_INFO.title,
  credentials: ATTORNEY_INFO.credentials,
  tagline: FIRM_INFO.tagline,
  bio: ATTORNEY_INFO.bio,
  years_experience: ATTORNEY_INFO.yearsExperience,
  consultation_fee: 0,
  phone: FIRM_INFO.locations[0]?.phone || '(206) 953-2098',
  office_phone: FIRM_INFO.locations[0]?.officePhone,
  email: FIRM_INFO.email,
  address: `${FIRM_INFO.locations[0]?.address}, ${FIRM_INFO.locations[0]?.city}, ${FIRM_INFO.locations[0]?.state} ${FIRM_INFO.locations[0]?.zip}`,
  locations: FIRM_INFO.locations,
  bar_associations: FIRM_INFO.barAssociations,
  bar_number: '',
  id_prefix: 'PP-',
  practice_areas_summary: 'Immigration · Personal Injury · Family Law',
};

export function resolveBranding(tenant: TenantData | null): TenantBranding {
  if (!tenant) return DEFAULT_BRANDING;
  const b = tenant.branding;
  return {
    firm_name: tenant.name || b?.firm_name || DEFAULT_BRANDING.firm_name,
    short_name: b?.short_name || tenant.name || DEFAULT_BRANDING.short_name,
    attorney_name: b?.attorney_name || DEFAULT_BRANDING.attorney_name,
    title: b?.title || DEFAULT_BRANDING.title,
    credentials: b?.credentials || DEFAULT_BRANDING.credentials,
    tagline: tenant.tagline || b?.tagline || DEFAULT_BRANDING.tagline,
    bio: b?.bio || DEFAULT_BRANDING.bio,
    years_experience: b?.years_experience ?? DEFAULT_BRANDING.years_experience,
    consultation_fee: b?.consultation_fee ?? DEFAULT_BRANDING.consultation_fee,
    phone: tenant.phone || b?.phone || DEFAULT_BRANDING.phone,
    office_phone: b?.office_phone || DEFAULT_BRANDING.office_phone,
    email: tenant.contact_email || b?.email || DEFAULT_BRANDING.email,
    address: tenant.address || b?.address || DEFAULT_BRANDING.address,
    locations: b?.locations && b.locations.length > 0 ? b.locations : [
      {
        name: 'Main Office',
        address: tenant.address || DEFAULT_BRANDING.address,
        city: 'City',
        state: 'State',
        zip: '00000',
        phone: tenant.phone || DEFAULT_BRANDING.phone,
      }
    ],
    bar_associations: b?.bar_associations && b.bar_associations.length > 0
      ? b.bar_associations
      : DEFAULT_BRANDING.bar_associations,
    bar_number: b?.bar_number ?? DEFAULT_BRANDING.bar_number,
    id_prefix: b?.id_prefix || DEFAULT_BRANDING.id_prefix,
    practice_areas_summary: b?.practice_areas_summary || DEFAULT_BRANDING.practice_areas_summary,
    consultation_pricing: b?.consultation_pricing,
  };
}
