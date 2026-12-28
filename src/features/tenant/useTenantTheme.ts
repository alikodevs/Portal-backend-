import { useEffect } from 'react';

/**
 * Converts a hex color (#RRGGBB) to Tailwind HSL format ("H S% L%") and computes high-contrast foreground
 */
function hexToHslWithForeground(hex: string): { hsl: string; foregroundHsl: string } | null {
  if (!/^#(?:[a-f0-9]{3}|[a-f0-9]{6})$/i.test(hex)) return null;
  let c = hex.substring(1);
  if (c.length === 3) {
    c = c.split('').map((char) => char + char).join('');
  }
  if (c.length !== 6) return null;

  const r = parseInt(c.substring(0, 2), 16) / 255;
  const g = parseInt(c.substring(2, 4), 16) / 255;
  const b = parseInt(c.substring(4, 6), 16) / 255;

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r:
        h = (g - b) / d + (g < b ? 6 : 0);
        break;
      case g:
        h = (b - r) / d + 2;
        break;
      case b:
        h = (r - g) / d + 4;
        break;
    }
    h /= 6;
  }

  const hsl = `${Math.round(h * 360)} ${Math.round(s * 100)}% ${Math.round(l * 100)}%`;
  const foregroundHsl = l < 0.5 ? '210 40% 98%' : '222 47% 11%';
  return { hsl, foregroundHsl };
}

export function useTenantTheme(color?: string) {
  useEffect(() => {
    if (!color || document.body.classList.contains('otn-admin')) return;
    const parsed = hexToHslWithForeground(color);
    if (!parsed) return;
    const style = document.documentElement.style;
    const previous = style.getPropertyValue('--secondary');
    const foreground = style.getPropertyValue('--secondary-foreground');
    style.setProperty('--secondary', parsed.hsl);
    style.setProperty('--secondary-foreground', parsed.foregroundHsl);
    return () => {
      style.setProperty('--secondary', previous);
      style.setProperty('--secondary-foreground', foreground);
    };
  }, [color]);
}
