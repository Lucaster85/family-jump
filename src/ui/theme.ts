/**
 * Tema de marca. Los colores salen de la configuración del negocio (P7) y se aplican al SERVIR la
 * página como variables de CSS: cambiar la marca cambia la app sin reconstruir.
 */
export interface Brand {
  primary: string;
  secondary: string;
}

export const DEFAULT_BRAND: Brand = { primary: "#1e40af", secondary: "#0f766e" };

const HEX = /^#([0-9a-fA-F]{6})$/;

export function isHexColor(value: string): boolean {
  return HEX.test(value);
}

function luminance(hex: string): number {
  const channel = (start: number) => {
    const value = parseInt(hex.slice(start, start + 2), 16) / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
}

/** Relación de contraste entre dos colores (WCAG): 1 a 21. */
export function contrastRatio(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

/** Blanco o casi negro, el que mejor se lee sobre el color de fondo dado. */
export function readableOn(background: string): string {
  return contrastRatio(background, "#ffffff") >= contrastRatio(background, "#18181b")
    ? "#ffffff"
    : "#18181b";
}

/** Variables de CSS de la marca. Un color inválido cae al de por defecto. */
export function themeCss(brand: Partial<Brand> = {}): string {
  const primary =
    brand.primary && isHexColor(brand.primary) ? brand.primary : DEFAULT_BRAND.primary;
  const secondary =
    brand.secondary && isHexColor(brand.secondary) ? brand.secondary : DEFAULT_BRAND.secondary;
  return (
    `:root{--brand-primary:${primary};--brand-primary-foreground:${readableOn(primary)};` +
    `--brand-secondary:${secondary};--brand-secondary-foreground:${readableOn(secondary)};--ring:${primary};}`
  );
}
