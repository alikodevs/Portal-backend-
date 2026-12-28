import { useMemo, type ReactNode } from 'react';
import { resolveBranding } from './model/branding';
import { useTenantSettings } from './useTenantSettings';
import { useTenantTheme } from './useTenantTheme';
import { TenantContext } from './useTenant';

function switchTenant(slug: string) {
  const url = new URL(window.location.href);
  url.searchParams.set('tenant', slug.trim().toLowerCase());
  window.location.assign(url.toString());
}

export function TenantProvider({ children }: { children: ReactNode }) {
  const settings = useTenantSettings();
  const branding = useMemo(() => resolveBranding(settings.tenant), [settings.tenant]);
  useTenantTheme(settings.tenant?.secondary_color);

  return (
    <TenantContext.Provider value={{ ...settings, branding, switchTenant }}>
      {children}
    </TenantContext.Provider>
  );
}
