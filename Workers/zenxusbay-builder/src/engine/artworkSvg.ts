import type { ArtworkId } from './types.ts';

export const DIGITAL_ARTWORK_PALETTES: Record<
  'digital-saas' | 'digital-ui' | 'digital-ai' | 'digital-key' | 'digital-code' | 'digital-api',
  { bg: string; surface: string; accent: string; secondary: string; label: string }
> = {
  'digital-saas': {
    bg: '#0F172A',
    surface: '#1E293B',
    accent: '#38BDF8',
    secondary: '#6366F1',
    label: 'SAAS KIT',
  },
  'digital-ui': {
    bg: '#18181B',
    surface: '#27272A',
    accent: '#F472B6',
    secondary: '#A855F7',
    label: 'UI SYSTEM',
  },
  'digital-ai': {
    bg: '#052E16',
    surface: '#064E3B',
    accent: '#34D399',
    secondary: '#10B981',
    label: 'AI PACK',
  },
  'digital-key': {
    bg: '#1C1917',
    surface: '#292524',
    accent: '#F59E0B',
    secondary: '#F97316',
    label: 'PRO KEY',
  },
  'digital-code': {
    bg: '#111827',
    surface: '#1F2937',
    accent: '#60A5FA',
    secondary: '#3B82F6',
    label: 'SOURCE',
  },
  'digital-api': {
    bg: '#1E1B4B',
    surface: '#312E81',
    accent: '#22D3EE',
    secondary: '#818CF8',
    label: 'API SDK',
  },
};

export const SNEAKER_PALETTES: Record<
  'sneaker-air-grey' | 'sneaker-dunk-blue' | 'sneaker-carbon',
  { upper: string; overlay: string; swoosh: string; sole: string; lace: string; shadow: string }
> = {
  'sneaker-air-grey': {
    upper: '#F4F4F5',
    overlay: '#D4D4D8',
    swoosh: '#71717A',
    sole: '#FFFFFF',
    lace: '#E4E4E7',
    shadow: 'rgba(24,24,27,0.12)',
  },
  'sneaker-dunk-blue': {
    upper: '#F8FAFC',
    overlay: '#334E7B',
    swoosh: '#1E293B',
    sole: '#F1F5F9',
    lace: '#FFFFFF',
    shadow: 'rgba(30,41,59,0.16)',
  },
  'sneaker-carbon': {
    upper: '#27272A',
    overlay: '#18181B',
    swoosh: '#A1A1AA',
    sole: '#3F3F46',
    lace: '#52525B',
    shadow: 'rgba(0,0,0,0.22)',
  },
};

export const HOODIE_PALETTES: Record<
  'hoodie-sage' | 'hoodie-obsidian' | 'hoodie-slate' | 'hoodie-heather' | 'hoodie-sand',
  { main: string; shade: string; highlight: string; rib: string; cord: string }
> = {
  'hoodie-sage': { main: '#7C938D', shade: '#647973', highlight: '#93AAA4', rib: '#687E78', cord: '#D7E2DF' },
  'hoodie-obsidian': { main: '#1D1E22', shade: '#111215', highlight: '#2B2D33', rib: '#16171B', cord: '#3F3F46' },
  'hoodie-slate': { main: '#556578', shade: '#425061', highlight: '#6A7B8F', rib: '#495869', cord: '#CBD5E1' },
  'hoodie-heather': { main: '#B4B8BF', shade: '#989CA4', highlight: '#CBCDD3', rib: '#A1A5AD', cord: '#E4E4E7' },
  'hoodie-sand': { main: '#C6B9A6', shade: '#AE9F8B', highlight: '#D9CEBF', rib: '#B5A692', cord: '#EFEAE2' },
};

export function getArtworkSvgString(artworkId: ArtworkId): string {
  if (artworkId in DIGITAL_ARTWORK_PALETTES) {
    const p = DIGITAL_ARTWORK_PALETTES[artworkId as keyof typeof DIGITAL_ARTWORK_PALETTES];
    return `<svg viewBox="0 0 220 150" fill="none" xmlns="http://www.w3.org/2000/svg" style="width:100%;height:100%;max-height:100%" aria-hidden="true">
  <rect x="14" y="14" width="192" height="122" rx="12" fill="${p.bg}" />
  <rect x="24" y="24" width="172" height="102" rx="8" fill="${p.surface}" stroke="${p.accent}" stroke-opacity="0.35" stroke-width="1.2" />
  <circle cx="38" cy="36" r="3" fill="#EF4444" />
  <circle cx="48" cy="36" r="3" fill="#F59E0B" />
  <circle cx="58" cy="36" r="3" fill="#10B981" />
  <rect x="134" y="31" width="52" height="11" rx="5.5" fill="${p.accent}" fill-opacity="0.2" />
  <rect x="34" y="54" width="90" height="10" rx="3" fill="${p.accent}" fill-opacity="0.85" />
  <rect x="34" y="71" width="136" height="6" rx="3" fill="#94A3B8" fill-opacity="0.45" />
  <rect x="34" y="83" width="110" height="6" rx="3" fill="#94A3B8" fill-opacity="0.3" />
  <rect x="34" y="99" width="54" height="16" rx="4" fill="${p.secondary}" />
  <rect x="94" y="99" width="46" height="16" rx="4" fill="#FFFFFF" fill-opacity="0.08" />
  <circle cx="174" cy="96" r="18" fill="${p.accent}" fill-opacity="0.18" stroke="${p.accent}" stroke-width="1.4" />
  <path d="M167 96L172 101L182 91" stroke="${p.accent}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
</svg>`;
  }

  if (
    artworkId === 'sneaker-air-grey' ||
    artworkId === 'sneaker-dunk-blue' ||
    artworkId === 'sneaker-carbon'
  ) {
    const p = SNEAKER_PALETTES[artworkId];
    return `<svg viewBox="0 0 220 160" fill="none" xmlns="http://www.w3.org/2000/svg" style="width:100%;height:100%;max-height:100%" aria-hidden="true">
  <ellipse cx="110" cy="134" rx="76" ry="8" fill="${p.shadow}" />
  <path d="M32 114C32 108 36 105 42 105H174C185 105 190 112 188 121C186 127 179 129 168 129H46C36 129 32 123 32 114Z" fill="${p.sole}" stroke="#CBD5E1" stroke-width="1.2" />
  <path d="M42 106L46 66C47 58 53 53 60 55L78 63C89 67 101 61 107 52L115 41C118 37 125 38 128 43L149 74C158 85 174 87 183 94C188 98 187 106 181 106H42Z" fill="${p.upper}" stroke="#CBD5E1" stroke-width="1" />
  <path d="M66 86C84 95 109 94 146 74C122 92 98 103 73 99C65 98 62 91 66 86Z" fill="${p.swoosh}" />
</svg>`;
  }

  const h = HOODIE_PALETTES[artworkId as keyof typeof HOODIE_PALETTES] ?? HOODIE_PALETTES['hoodie-obsidian'];
  return `<svg viewBox="0 0 200 180" fill="none" xmlns="http://www.w3.org/2000/svg" style="width:100%;height:100%;max-height:100%" aria-hidden="true">
  <ellipse cx="100" cy="166" rx="52" ry="6" fill="rgba(24,24,27,0.1)" />
  <path d="M58 44C72 38 128 38 142 44L147 148H53L58 44Z" fill="${h.main}" />
  <path d="M72 44C69 25 81 13 100 13C119 13 131 25 128 44C120 53 80 53 72 44Z" fill="${h.main}" stroke="${h.shade}" stroke-width="1.2" />
</svg>`;
}
