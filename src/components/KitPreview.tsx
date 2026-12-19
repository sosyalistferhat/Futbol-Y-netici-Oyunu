import React from 'react';

export type KitPatternId = 'solid' | 'stripes' | 'sash' | 'half' | 'chevron' | 'hoops';

export interface KitShopItem {
  id: KitPatternId;
  label: string;
  isFree: boolean;
  diamondCost: number;
}

export const KIT_SHOP_ITEMS: KitShopItem[] = [
  { id: 'solid', label: 'Düz Klasik', isFree: true, diamondCost: 0 },
  { id: 'stripes', label: 'Dikey Çubuklu', isFree: true, diamondCost: 0 },
  { id: 'sash', label: 'Çapraz Bant', isFree: false, diamondCost: 15 },
  { id: 'half', label: 'Parçalı İki Renk', isFree: false, diamondCost: 15 },
  { id: 'chevron', label: 'V-Desen', isFree: false, diamondCost: 20 },
  { id: 'hoops', label: 'Yatay Şeritli', isFree: false, diamondCost: 20 },
];

interface KitPreviewProps {
  primaryColor: string;
  secondaryColor: string;
  pattern: KitPatternId;
  size?: number;
}

export const KitPreview: React.FC<KitPreviewProps> = ({
  primaryColor,
  secondaryColor,
  pattern,
  size = 54,
}) => {
  const clipId = `kit_${pattern}_${primaryColor}_${secondaryColor}`.replace(/[^a-zA-Z0-9_]/g, '');
  const shirtPath =
    'M18 10 L26 10 Q32 16 38 10 L46 10 L60 22 L53 31 L46 26 L46 60 L18 60 L18 26 L11 31 L4 22 Z';

  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-label={`Forma deseni ${pattern}`}>
      <defs>
        <clipPath id={clipId}>
          <path d={shirtPath} />
        </clipPath>
      </defs>

      <g clipPath={`url(#${clipId})`}>
        <rect x="0" y="0" width="64" height="64" fill={primaryColor} />

        {pattern === 'stripes' && (
          <>
            <rect x="20" y="0" width="5" height="64" fill={secondaryColor} />
            <rect x="29.5" y="0" width="5" height="64" fill={secondaryColor} />
            <rect x="39" y="0" width="5" height="64" fill={secondaryColor} />
          </>
        )}

        {pattern === 'half' && <rect x="32" y="0" width="32" height="64" fill={secondaryColor} />}

        {pattern === 'sash' && (
          <polygon points="10,0 24,0 54,64 40,64" fill={secondaryColor} />
        )}

        {pattern === 'chevron' && (
          <polygon points="0,24 32,40 64,24 64,34 32,50 0,34" fill={secondaryColor} />
        )}

        {pattern === 'hoops' && (
          <>
            <rect x="0" y="20" width="64" height="6" fill={secondaryColor} />
            <rect x="0" y="34" width="64" height="6" fill={secondaryColor} />
            <rect x="0" y="48" width="64" height="6" fill={secondaryColor} />
          </>
        )}
      </g>

      <path d={shirtPath} fill="none" stroke="rgba(255,255,255,0.4)" strokeWidth="1.8" />
    </svg>
  );
};
