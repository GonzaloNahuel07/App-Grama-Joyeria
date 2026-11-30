export type BrandThemeId =
  'neutral' | 'warm-stone' | 'deep-emerald' | 'rose-quartz' | 'midnight-slate';

export interface BrandThemeDefinition {
  id: BrandThemeId;
  name: string;
  description: string;
  tokens: {
    surface: string;
    card: string;
    ink: string;
    muted: string;
    line: string;
    brand: string;
    brandInk: string;
    accent: string;
    accentSoft: string;
  };
}

export const BRAND_THEMES: Record<BrandThemeId, BrandThemeDefinition> = {
  neutral: {
    id: 'neutral',
    name: 'Neutro Clásico',
    description: 'Base limpia y minimalista actual',
    tokens: {
      surface: '#fafaf9',
      card: '#ffffff',
      ink: '#1c1917',
      muted: '#57534e',
      line: '#e7e5e4',
      brand: '#1f2937',
      brandInk: '#ffffff',
      accent: '#b45309',
      accentSoft: '#fef3c7',
    },
  },
  'warm-stone': {
    id: 'warm-stone',
    name: 'Arena y Terracota',
    description: 'Cálido artesanal y luminoso',
    tokens: {
      surface: '#fbf8f4',
      card: '#ffffff',
      ink: '#29211d',
      muted: '#6e5c53',
      line: '#eadfd5',
      brand: '#5c3d2e',
      brandInk: '#fffaf5',
      accent: '#9a3412',
      accentSoft: '#ffedd5',
    },
  },
  'deep-emerald': {
    id: 'deep-emerald',
    name: 'Boutique Esmeralda',
    description: 'Verde profundo sobrio sobre crema',
    tokens: {
      surface: '#f8faf8',
      card: '#ffffff',
      ink: '#14241d',
      muted: '#4d6156',
      line: '#dce5df',
      brand: '#134e3a',
      brandInk: '#ffffff',
      accent: '#0f766e',
      accentSoft: '#ccfbf1',
    },
  },
  'rose-quartz': {
    id: 'rose-quartz',
    name: 'Cuarzo Suave',
    description: 'Tonos rosados tenues y elegantes',
    tokens: {
      surface: '#fdf8f9',
      card: '#ffffff',
      ink: '#2a1b21',
      muted: '#6e5660',
      line: '#eedde3',
      brand: '#6b2740',
      brandInk: '#ffffff',
      accent: '#9d174d',
      accentSoft: '#fce7f3',
    },
  },
  'midnight-slate': {
    id: 'midnight-slate',
    name: 'Azul Nocturno',
    description: 'Contraste moderno azul marino',
    tokens: {
      surface: '#f8fafc',
      card: '#ffffff',
      ink: '#0f172a',
      muted: '#475569',
      line: '#e2e8f0',
      brand: '#1e3a5f',
      brandInk: '#ffffff',
      accent: '#0369a1',
      accentSoft: '#e0f2fe',
    },
  },
};

export const BRAND_THEME_LIST = Object.values(BRAND_THEMES);

/**
 * Applies the selected brand color palette onto CSS custom properties at runtime.
 */
export function applyBrandTheme(themeId: BrandThemeId): void {
  const theme = BRAND_THEMES[themeId] ?? BRAND_THEMES.neutral;
  const root = document.documentElement.style;
  root.setProperty('--color-surface', theme.tokens.surface);
  root.setProperty('--color-card', theme.tokens.card);
  root.setProperty('--color-ink', theme.tokens.ink);
  root.setProperty('--color-muted', theme.tokens.muted);
  root.setProperty('--color-line', theme.tokens.line);
  root.setProperty('--color-brand', theme.tokens.brand);
  root.setProperty('--color-brand-ink', theme.tokens.brandInk);
  root.setProperty('--color-accent', theme.tokens.accent);
  root.setProperty('--color-accent-soft', theme.tokens.accentSoft);
}
