import React from 'react';
import { DIGITAL_ARTWORK_PALETTES, HOODIE_PALETTES, SNEAKER_PALETTES } from '../engine/artworkSvg';
import type { ArtworkId } from '../engine/types';

interface ProductIllustrationProps {
  artworkId: ArtworkId;
  className?: string;
}

export const ProductIllustration: React.FC<ProductIllustrationProps> = ({
  artworkId,
  className = 'w-full h-full',
}) => {
  if (artworkId in DIGITAL_ARTWORK_PALETTES) {
    const p = DIGITAL_ARTWORK_PALETTES[artworkId as keyof typeof DIGITAL_ARTWORK_PALETTES];
    return (
      <svg
        viewBox="0 0 220 150"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={className}
        aria-hidden="true"
      >
        <rect x="14" y="14" width="192" height="122" rx="12" fill={p.bg} />
        <rect
          x="24"
          y="24"
          width="172"
          height="102"
          rx="8"
          fill={p.surface}
          stroke={p.accent}
          strokeOpacity="0.35"
          strokeWidth="1.2"
        />
        <circle cx="38" cy="36" r="3" fill="#EF4444" />
        <circle cx="48" cy="36" r="3" fill="#F59E0B" />
        <circle cx="58" cy="36" r="3" fill="#10B981" />
        <rect x="134" y="31" width="52" height="11" rx="5.5" fill={p.accent} fillOpacity="0.2" />
        <rect x="34" y="54" width="90" height="10" rx="3" fill={p.accent} fillOpacity="0.85" />
        <rect x="34" y="71" width="136" height="6" rx="3" fill="#94A3B8" fillOpacity="0.45" />
        <rect x="34" y="83" width="110" height="6" rx="3" fill="#94A3B8" fillOpacity="0.3" />
        <rect x="34" y="99" width="54" height="16" rx="4" fill={p.secondary} />
        <rect x="94" y="99" width="46" height="16" rx="4" fill="#FFFFFF" fillOpacity="0.08" />
        <circle
          cx="174"
          cy="96"
          r="18"
          fill={p.accent}
          fillOpacity="0.18"
          stroke={p.accent}
          strokeWidth="1.4"
        />
        <path
          d="M167 96L172 101L182 91"
          stroke={p.accent}
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  if (
    artworkId === 'sneaker-air-grey' ||
    artworkId === 'sneaker-dunk-blue' ||
    artworkId === 'sneaker-carbon'
  ) {
    const p = SNEAKER_PALETTES[artworkId];
    return (
      <svg
        viewBox="0 0 220 160"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={className}
        aria-hidden="true"
      >
        <ellipse cx="110" cy="134" rx="76" ry="8" fill={p.shadow} />
        <path
          d="M32 114C32 108 36 105 42 105H174C185 105 190 112 188 121C186 127 179 129 168 129H46C36 129 32 123 32 114Z"
          fill={p.sole}
          stroke="#CBD5E1"
          strokeWidth="1.2"
        />
        <path
          d="M42 106L46 66C47 58 53 53 60 55L78 63C89 67 101 61 107 52L115 41C118 37 125 38 128 43L149 74C158 85 174 87 183 94C188 98 187 106 181 106H42Z"
          fill={p.upper}
          stroke="#CBD5E1"
          strokeWidth="1"
        />
        <path
          d="M66 86C84 95 109 94 146 74C122 92 98 103 73 99C65 98 62 91 66 86Z"
          fill={p.swoosh}
        />
      </svg>
    );
  }

  const h = HOODIE_PALETTES[artworkId as keyof typeof HOODIE_PALETTES] ?? HOODIE_PALETTES['hoodie-obsidian'];
  return (
    <svg
      viewBox="0 0 200 180"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <ellipse cx="100" cy="166" rx="52" ry="6" fill="rgba(24,24,27,0.1)" />
      <path d="M58 44C72 38 128 38 142 44L147 148H53L58 44Z" fill={h.main} />
      <path
        d="M72 44C69 25 81 13 100 13C119 13 131 25 128 44C120 53 80 53 72 44Z"
        fill={h.main}
        stroke={h.shade}
        strokeWidth="1.2"
      />
    </svg>
  );
};

export const HeroVisualArtwork: React.FC = () => (
  <div className="relative flex items-center justify-center w-full h-full min-h-[168px] select-none">
    <div className="absolute -bottom-2 w-48 h-8 rounded-full bg-zinc-900/10 blur-md" />
    <div className="relative flex items-end gap-2">
      <div className="w-40 h-28 -rotate-3 transform transition-transform duration-300 shadow-xl rounded-xl overflow-hidden">
        <ProductIllustration artworkId="digital-saas" />
      </div>
      <div className="w-32 h-24 rotate-6 -ml-10 mb-2 opacity-95 shadow-lg rounded-xl overflow-hidden">
        <ProductIllustration artworkId="digital-ai" />
      </div>
    </div>
  </div>
);
