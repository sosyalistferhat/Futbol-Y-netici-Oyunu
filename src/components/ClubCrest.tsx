import React from 'react';
import { Club } from '../types';

export type CrestShapeId = 'shield' | 'circle' | 'diamond' | 'hex' | 'crown';

export interface CrestShopItem {
  id: CrestShapeId;
  label: string;
  isFree: boolean;
  diamondCost: number;
}

export const CREST_SHOP_ITEMS: CrestShopItem[] = [
  { id: 'shield', label: 'Klasik Kalkan', isFree: true, diamondCost: 0 },
  { id: 'circle', label: 'Yuvarlak Arma', isFree: true, diamondCost: 0 },
  { id: 'diamond', label: 'Elmas Rozet', isFree: false, diamondCost: 15 },
  { id: 'hex', label: 'Altıgen Zırh', isFree: false, diamondCost: 20 },
  { id: 'crown', label: 'Kraliyet Tacı', isFree: false, diamondCost: 25 },
];

interface ClubCrestProps {
  club: Pick<
    Club,
    'primaryColor' | 'secondaryColor' | 'accentColor' | 'crestStyle' | 'crestShape' | 'shortCode' | 'name'
  >;
  size?: number;
  className?: string;
}

function getShapePath(shape: CrestShapeId): { outer: string; inner: string } {
  switch (shape) {
    case 'circle':
      return {
        outer: 'M32 3 A30 30 0 1 1 31.99 3 Z',
        inner: 'M32 6 A27 27 0 1 1 31.99 6 Z',
      };
    case 'diamond':
      return {
        outer: 'M32 2 L61 36 L32 70 L3 36 Z',
        inner: 'M32 6 L57 36 L32 66 L7 36 Z',
      };
    case 'hex':
      return {
        outer: 'M32 2 L59 17 L59 53 L32 69 L5 53 L5 17 Z',
        inner: 'M32 6 L55 19 L55 51 L32 65 L9 51 L9 19 Z',
      };
    case 'crown':
      return {
        outer: 'M6 16 L19 26 L32 4 L45 26 L58 16 L55 52 C53 62 43 68 32 70 C21 68 11 62 9 52 Z',
        inner: 'M9 20 L20 29 L32 9 L44 29 L55 20 L52 51 C50 60 41 65 32 67 C23 65 14 60 12 51 Z',
      };
    default:
      return {
        outer: 'M32 2 L60 12.5 L57 42.5 C55 56 44.5 66 32 70.5 C19.5 66 9 56 7 42.5 L4 12.5 Z',
        inner: 'M32 3 L59 13 L56 42 C54 55 44 65 32 69 C20 65 10 55 8 42 L5 13 Z',
      };
  }
}

export const ClubCrest: React.FC<ClubCrestProps> = ({ club, size = 40, className = '' }) => {
  const shape: CrestShapeId = club.crestShape ?? 'shield';
  const clipId = `crest_${club.shortCode}_${club.crestStyle}_${shape}`.replace(/[^a-zA-Z0-9_]/g, '');
  const paths = getShapePath(shape);

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 72"
      className={className}
      role="img"
      aria-label={`${club.name} arması`}
    >
      <defs>
        <clipPath id={clipId}>
          <path d={paths.inner} />
        </clipPath>
      </defs>

      {/* Outer crest border */}
      <path d={paths.outer} fill={shape === 'crown' ? '#F59E0B' : club.secondaryColor} />

      {/* Pattern inside crest */}
      <g clipPath={`url(#${clipId})`}>
        <rect x="0" y="0" width="64" height="72" fill={club.primaryColor} />

        {club.crestStyle === 'halves' && (
          <rect x="32" y="0" width="32" height="72" fill={club.secondaryColor} />
        )}

        {club.crestStyle === 'stripes' && (
          <>
            <rect x="14" y="0" width="9" height="72" fill={club.secondaryColor} />
            <rect x="32" y="0" width="9" height="72" fill={club.secondaryColor} />
            <rect x="50" y="0" width="9" height="72" fill={club.secondaryColor} />
          </>
        )}

        {club.crestStyle === 'diamond' && (
          <polygon points="32,8 56,36 32,64 8,36" fill={club.secondaryColor} opacity="0.92" />
        )}

        {club.crestStyle === 'chevron' && (
          <>
            <polygon points="0,24 32,44 64,24 64,37 32,57 0,37" fill={club.secondaryColor} />
            <polygon points="0,6 32,26 64,6 64,14 32,34 0,14" fill={club.accentColor} opacity="0.55" />
          </>
        )}

        {club.crestStyle === 'cross' && (
          <>
            <rect x="25" y="0" width="14" height="72" fill={club.secondaryColor} />
            <rect x="0" y="29" width="64" height="14" fill={club.secondaryColor} />
          </>
        )}

        {club.crestStyle === 'shield' && (
          <polygon points="0,0 64,0 64,22 0,52" fill={club.secondaryColor} opacity="0.28" />
        )}

        {/* Gloss overlay */}
        <path d="M0 0 L64 0 L64 26 Q32 38 0 26 Z" fill="#FFFFFF" opacity="0.14" />
      </g>

      {/* Center badge for crisp shortCode legibility */}
      <circle
        cx="32"
        cy={shape === 'crown' ? 41 : 36}
        r="14.5"
        fill="#0B111A"
        fillOpacity="0.72"
        stroke={club.secondaryColor}
        strokeWidth="2"
      />
      <text
        x="32"
        y={shape === 'crown' ? 45.5 : 40.5}
        textAnchor="middle"
        fill="#FFFFFF"
        fontSize={club.shortCode.length >= 3 ? '10.5' : '12.5'}
        fontWeight="800"
        fontFamily="Outfit, sans-serif"
      >
        {club.shortCode}
      </text>
    </svg>
  );
};
