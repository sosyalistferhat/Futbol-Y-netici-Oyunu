import React from 'react';
import { Club } from '../types';

export type CampusBuildingId =
  | 'hq'
  | 'transfer'
  | 'squad'
  | 'match'
  | 'league'
  | 'champions'
  | 'cup'
  | 'stadium'
  | 'training'
  | 'leaderboard'
  | 'shop';

interface BuildingArtProps {
  id: CampusBuildingId;
  club: Club;
  isLiveWindow?: boolean;
  className?: string;
}

/**
 * Pure 2.5D crisp-edge isometric architectural SVG illustrations for every club campus building.
 * High-contrast sunlit sandstone facades, vivid emerald pitches, sharp outlines, and bright gold trim.
 */
export const IsometricBuildingArt: React.FC<BuildingArtProps> = ({
  id,
  club,
  isLiveWindow = false,
  className = 'w-full h-full',
}) => {
  const primary = club.primaryColor || '#DC2626';
  const secondary = club.secondaryColor || '#F59E0B';

  switch (id) {
    case 'hq':
      return (
        <svg viewBox="0 0 320 216" className={className} shapeRendering="geometricPrecision" aria-hidden="true">
          <defs>
            <linearGradient id="hqRoofPitch" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#4ADE80" />
              <stop offset="100%" stopColor="#16A34A" />
            </linearGradient>
            <linearGradient id="hqWallLeft" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#F5E6C8" />
              <stop offset="100%" stopColor="#CBB389" />
            </linearGradient>
            <linearGradient id="hqWallRight" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#CBB389" />
              <stop offset="100%" stopColor="#8E7956" />
            </linearGradient>
          </defs>

          {/* Crisp Plaza Base & Ground Trim */}
          <polygon points="160,14 306,94 160,178 14,94" fill="#133127" stroke="#FACC15" strokeWidth="2" />
          <polygon points="160,22 292,94 160,168 28,94" fill="#1A4435" stroke="#34D399" strokeWidth="1.2" />

          {/* Left Wing */}
          <polygon points="40,104 128,56 128,96 40,144" fill="url(#hqWallLeft)" stroke="#3F3322" strokeWidth="1.5" />
          <polygon points="40,104 128,56 170,80 82,128" fill="#1E4B3E" stroke="#FACC15" strokeWidth="1.8" />
          <polygon points="54,102 126,62 158,80 86,120" fill="url(#hqRoofPitch)" stroke="#DCFCE7" strokeWidth="1" />
          <line x1="90" y1="82" x2="122" y2="100" stroke="#FFFFFF" strokeWidth="1.3" />
          {[0, 1, 2, 3].map((i) => (
            <polygon
              key={i}
              points={`${51 + i * 18},${107 - i * 9.5} ${63 + i * 18},${100.5 - i * 9.5} ${63 + i * 18},${123 - i * 9.5} ${51 + i * 18},${129.5 - i * 9.5}`}
              fill="#FEF08A"
              stroke="#3F3322"
              strokeWidth="0.9"
            />
          ))}

          {/* Right Wing */}
          <polygon points="192,56 280,104 280,144 192,96" fill="url(#hqWallRight)" stroke="#3F3322" strokeWidth="1.5" />
          <polygon points="150,80 192,56 280,104 238,128" fill="#183F34" stroke="#FACC15" strokeWidth="1.8" />
          {[0, 1, 2, 3].map((i) => (
            <polygon
              key={i}
              points={`${204 + i * 18},${71 + i * 9.5} ${216 + i * 18},${77.5 + i * 9.5} ${216 + i * 18},${100 + i * 9.5} ${204 + i * 18},${93.5 + i * 9.5}`}
              fill="#FDE047"
              stroke="#3F3322"
              strokeWidth="0.9"
            />
          ))}

          {/* Central Mini-Stadium Roof Bowl */}
          <polygon points="160,30 242,75 160,121 78,75" fill="#334155" stroke="#F8FAFC" strokeWidth="2" />
          <polygon points="160,39 226,75 160,112 94,75" fill="#0F172A" stroke="#94A3B8" strokeWidth="1.2" />
          <polygon points="160,46 212,75 160,104 108,75" fill="url(#hqRoofPitch)" stroke="#FFFFFF" strokeWidth="1" />
          <ellipse cx="160" cy="75" rx="15" ry="8.5" fill="none" stroke="#FFFFFF" strokeWidth="1.5" />
          <line x1="134" y1="60.5" x2="186" y2="89.5" stroke="#FFFFFF" strokeWidth="1.4" />

          {/* Grand Central Front Atrium */}
          <polygon points="84,124 160,166 160,200 84,158" fill="url(#hqWallLeft)" stroke="#3F3322" strokeWidth="1.6" />
          <polygon points="160,166 236,124 236,158 160,200" fill="url(#hqWallRight)" stroke="#3F3322" strokeWidth="1.6" />
          <polygon points="84,124 160,82 236,124 160,166" fill="#133D32" stroke="#FACC15" strokeWidth="2" />

          {/* Crisp Glass Curtain & Main Doorway */}
          <polygon points="100,138 148,164 148,191 100,165" fill="#0B2922" stroke="#FACC15" strokeWidth="1.3" />
          <polygon points="114,149 138,162 138,184 114,171" fill="#FEF08A" stroke="#92400E" strokeWidth="0.9" />
          <polygon points="172,164 220,138 220,165 172,191" fill="#0B2922" stroke="#FACC15" strokeWidth="1.3" />
          <polygon points="182,162 206,149 206,171 182,184" fill="#FDE047" stroke="#92400E" strokeWidth="0.9" />

          {/* Club Crest Shield on Front Facade */}
          <path d="M160 110 L173 116 V130 C173 138 160 144 160 144 C160 144 147 138 147 130 V116 Z" fill={primary} stroke="#FACC15" strokeWidth="2.2" />
          <path d="M160 114 L168 118 V129 C168 134 160 138 160 138 Z" fill={secondary} />
        </svg>
      );

    case 'transfer':
      return (
        <svg viewBox="0 0 240 190" className={className} shapeRendering="geometricPrecision" aria-hidden="true">
          <defs>
            <linearGradient id="trGlassL" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#38BDF8" />
              <stop offset="100%" stopColor="#0369A1" />
            </linearGradient>
            <linearGradient id="trGlassR" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#0284C7" />
              <stop offset="100%" stopColor="#0C4A6E" />
            </linearGradient>
          </defs>

          {/* Crisp Plaza Base */}
          <polygon points="120,168 224,112 120,56 16,112" fill="#102C2E" stroke="#38BDF8" strokeWidth="1.8" />
          <polygon points="32,108 78,84 108,101 62,125" fill="#16A34A" stroke="#DCFCE7" strokeWidth="1.2" />

          {/* Lower Podium */}
          <polygon points="70,116 124,146 124,166 70,136" fill="#F2E2C4" stroke="#3F3322" strokeWidth="1.4" />
          <polygon points="124,146 184,114 184,134 124,166" fill="#B8A37E" stroke="#3F3322" strokeWidth="1.4" />

          {/* Main Glass Skyscraper */}
          <polygon points="78,44 124,70 124,146 78,120" fill="url(#trGlassL)" stroke="#E0F2FE" strokeWidth="1.5" />
          <polygon points="124,70 176,42 176,118 124,146" fill="url(#trGlassR)" stroke="#7DD3FC" strokeWidth="1.5" />
          {[0, 1, 2, 3, 4].map((row) => (
            <g key={row}>
              <line x1="80" y1={58 + row * 14} x2="122" y2={82 + row * 14} stroke="#E0F2FE" strokeWidth="1.3" />
              <line x1="126" y1={82 + row * 14} x2="174" y2={56 + row * 14} stroke="#BAE6FD" strokeWidth="1.2" />
            </g>
          ))}

          {/* High-Contrast Digital Transfer Ticker Board */}
          <polygon points="129,87 167,67 167,87 129,107" fill="#091522" stroke="#FACC15" strokeWidth="1.6" />
          <line x1="135" y1="92" x2="161" y2="79" stroke="#4ADE80" strokeWidth="2.5" />
          <line x1="135" y1="99" x2="154" y2="89" stroke="#FACC15" strokeWidth="2.2" />

          {/* Roof & Helipad */}
          <polygon points="78,44 130,16 176,42 124,70" fill="#1E293B" stroke="#F8FAFC" strokeWidth="1.6" />
          <ellipse cx="127" cy="43" rx="20" ry="11" fill="#0F172A" stroke="#FACC15" strokeWidth="1.8" />
          <text x="127" y="47" textAnchor="middle" fill="#FACC15" fontSize="11" fontWeight="900">
            H
          </text>
        </svg>
      );

    case 'squad':
      return (
        <svg viewBox="0 0 240 185" className={className} shapeRendering="geometricPrecision" aria-hidden="true">
          <defs>
            <linearGradient id="sqPitch" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#4ADE80" />
              <stop offset="100%" stopColor="#16A34A" />
            </linearGradient>
          </defs>
          <polygon points="120,164 226,108 120,52 14,108" fill="#123125" stroke="#4ADE80" strokeWidth="1.8" />

          {/* Tactical Pitch */}
          <polygon points="120,64 202,108 120,152 38,108" fill="url(#sqPitch)" stroke="#FFFFFF" strokeWidth="1.6" />
          <line x1="79" y1="86" x2="161" y2="130" stroke="#FFFFFF" strokeWidth="1.4" />
          <ellipse cx="120" cy="108" rx="16" ry="9" fill="none" stroke="#FFFFFF" strokeWidth="1.4" />

          {/* High-Contrast Player Formation Markers */}
          {[
            [64, 108],
            [90, 94],
            [96, 115],
            [115, 101],
            [125, 122],
            [146, 105],
            [162, 112],
          ].map(([cx, cy], idx) => (
            <circle
              key={idx}
              cx={cx}
              cy={cy}
              r="3.6"
              fill={idx === 0 ? '#FACC15' : '#FFFFFF'}
              stroke="#0F172A"
              strokeWidth="1.2"
            />
          ))}

          {/* Left Tactical Academy Building & Screen */}
          <polygon points="44,76 108,42 108,74 44,108" fill="#F2E2C4" stroke="#3F3322" strokeWidth="1.5" />
          <polygon points="108,42 158,68 158,100 108,74" fill="#B8A37E" stroke="#3F3322" strokeWidth="1.5" />
          <polygon points="44,76 94,50 158,68 108,94" fill="#143F32" stroke="#FACC15" strokeWidth="1.6" />

          {/* Glowing Tactics Screen */}
          <polygon points="52,78 98,54 98,74 52,98" fill="#0F172A" stroke="#4ADE80" strokeWidth="1.6" />
          <circle cx="67" cy="79" r="2.6" fill="#FACC15" />
          <circle cx="79" cy="73" r="2.6" fill="#4ADE80" />
          <circle cx="89" cy="67" r="2.6" fill="#4ADE80" />
        </svg>
      );

    case 'match':
      return (
        <svg viewBox="0 0 280 205" className={className} shapeRendering="geometricPrecision" aria-hidden="true">
          <defs>
            <linearGradient id="stRoof" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#F8FAFC" />
              <stop offset="55%" stopColor="#CBD5E1" />
              <stop offset="100%" stopColor="#64748B" />
            </linearGradient>
          </defs>

          {/* Sharp Stadium Apron Base */}
          <ellipse
            cx="140"
            cy="126"
            rx="120"
            ry="60"
            fill="#102921"
            stroke={isLiveWindow ? '#FB7185' : '#4ADE80'}
            strokeWidth="2.2"
          />

          {/* Outer Stadium Wall */}
          <path d="M28 102 L28 124 A112 56 0 0 0 252 124 L252 102 Z" fill="#64748B" stroke="#1E293B" strokeWidth="1.8" />
          {[-74, -49, -24, 0, 24, 49, 74].map((dx, i) => (
            <ellipse
              key={i}
              cx={140 + dx}
              cy={132 + Math.cos((dx / 92) * 1.1) * 17}
              rx="6.5"
              ry="7.5"
              fill="#FEF08A"
              stroke="#475569"
              strokeWidth="1"
            />
          ))}

          {/* Upper Roof Canopy Ring */}
          <ellipse cx="140" cy="98" rx="112" ry="56" fill="url(#stRoof)" stroke="#0F172A" strokeWidth="1.8" />
          <ellipse cx="140" cy="98" rx="84" ry="40" fill="#1E293B" stroke="#FACC15" strokeWidth="1.6" />

          {/* Vivid Illuminated Green Pitch Inside */}
          <ellipse cx="140" cy="102" rx="70" ry="32" fill="#22C55E" stroke="#FFFFFF" strokeWidth="1.6" />
          <line x1="140" y1="71" x2="140" y2="133" stroke="#FFFFFF" strokeWidth="1.5" />
          <ellipse cx="140" cy="102" rx="15" ry="7.5" fill="none" stroke="#FFFFFF" strokeWidth="1.5" />

          {/* 4 Sharp Floodlight Pylons */}
          {[
            [58, 48],
            [222, 48],
            [52, 134],
            [228, 134],
          ].map(([x, y], i) => (
            <g key={i}>
              <line x1={x} y1={y + 20} x2={x} y2={y} stroke="#F8FAFC" strokeWidth="3" />
              <rect x={x - 9} y={y - 6} width="18" height="8" rx="2" fill="#FEF08A" stroke="#0F172A" strokeWidth="1.2" />
            </g>
          ))}
        </svg>
      );

    case 'league':
      return (
        <svg viewBox="0 0 260 190" className={className} shapeRendering="geometricPrecision" aria-hidden="true">
          <defs>
            <linearGradient id="lgRoof" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#94A3B8" />
              <stop offset="100%" stopColor="#334155" />
            </linearGradient>
          </defs>
          <polygon points="130,170 242,112 130,54 18,112" fill="#123026" stroke="#FACC15" strokeWidth="2" />

          {/* Grand Tournament & Press Hall */}
          <polygon points="72,94 150,50 150,98 72,142" fill="#F2E2C4" stroke="#3F3322" strokeWidth="1.5" />
          <polygon points="150,50 218,86 218,134 150,98" fill="#B8A37E" stroke="#3F3322" strokeWidth="1.5" />
          <path d="M70 94 Q110 54 152 50 L220 86 Q174 88 132 124 Z" fill="url(#lgRoof)" stroke="#FACC15" strokeWidth="1.8" />
          <polygon points="104,104 144,82 144,104 104,126" fill="#0B2922" stroke="#FACC15" strokeWidth="1.4" />

          {/* European Star Emblem on Roof */}
          <circle cx="152" cy="74" r="11.5" fill="#1E1B4B" stroke="#93C5FD" strokeWidth="1.6" />
          <polygon
            points="152,65 154.5,71.5 161,71.5 156,75.5 157.5,82 152,78 146.5,82 148,75.5 143,71.5 149.5,71.5"
            fill="#F8FAFC"
          />

          {/* Satellite Broadcast Dishes */}
          <circle cx="178" cy="52" r="7.5" fill="#F8FAFC" stroke="#334155" strokeWidth="1.4" />
          <circle cx="198" cy="64" r="6.5" fill="#F8FAFC" stroke="#334155" strokeWidth="1.4" />

          {/* Foreground Golden Championship & Silver Cup Plazas */}
          <ellipse cx="94" cy="140" rx="20" ry="11" fill="#0F172A" stroke="#FACC15" strokeWidth="1.8" />
          <path d="M83 110 H105 L100 128 C98 132 90 132 88 128 Z" fill="#FACC15" stroke="#92400E" strokeWidth="1.2" />
          <path d="M83 114 C76 114 76 124 85 125" fill="none" stroke="#F59E0B" strokeWidth="2.4" />
          <path d="M105 114 C112 114 112 124 103 125" fill="none" stroke="#F59E0B" strokeWidth="2.4" />
          <rect x="91" y="130" width="6" height="6" fill="#D97706" />
          <rect x="86" y="136" width="16" height="4" rx="1" fill="#B45309" />

          {/* Silver National Cup */}
          <ellipse cx="56" cy="123" rx="12" ry="7" fill="#0F172A" stroke="#4ADE80" strokeWidth="1.4" />
          <path d="M50 105 H62 L59 117 H53 Z" fill="#F1F5F9" stroke="#475569" strokeWidth="1.2" />
          <rect x="54" y="117" width="4" height="5" fill="#94A3B8" />
        </svg>
      );

    case 'champions':
      return (
        <svg viewBox="0 0 260 190" className={className} shapeRendering="geometricPrecision" aria-hidden="true">
          <defs>
            <radialGradient id="clStarry" cx="50%" cy="50%" r="52%">
              <stop offset="0%" stopColor="#60A5FA" />
              <stop offset="55%" stopColor="#312E81" />
              <stop offset="100%" stopColor="#0F172A" />
            </radialGradient>
          </defs>
          <ellipse cx="130" cy="118" rx="102" ry="50" fill="#1E293B" stroke="#60A5FA" strokeWidth="1.8" />
          <path d="M32 98 L32 118 A98 48 0 0 0 228 118 L228 98 Z" fill="#D6C6A5" stroke="#3F3322" strokeWidth="1.4" />
          {[-64, -38, -12, 14, 40, 66].map((dx, i) => (
            <ellipse key={i} cx={130 + dx} cy={125 + Math.cos((dx / 85) * 1.1) * 12} rx="5" ry="6" fill="#BAE6FD" stroke="#1E3A8A" strokeWidth="0.9" />
          ))}
          <ellipse cx="130" cy="96" rx="98" ry="47" fill="#E2E8F0" stroke="#FACC15" strokeWidth="1.8" />
          <ellipse cx="130" cy="97" rx="70" ry="33" fill="url(#clStarry)" stroke="#93C5FD" strokeWidth="1.5" />
          <polygon
            points="130,78 134,90 147,90 137,97 141,109 130,102 119,109 123,97 113,90 126,90"
            fill="#F8FAFC"
          />
        </svg>
      );

    case 'cup':
      return (
        <svg viewBox="0 0 240 185" className={className} shapeRendering="geometricPrecision" aria-hidden="true">
          <polygon points="120,164 222,112 120,58 18,112" fill="#122C2A" stroke="#FACC15" strokeWidth="1.8" />
          <polygon points="44,102 88,78 88,108 44,132" fill="#475569" stroke="#1E293B" strokeWidth="1.4" />
          <polygon points="88,78 118,94 118,124 88,108" fill="#1E293B" />
          <polygon points="44,102 74,86 118,94 88,110" fill="#64748B" stroke="#FACC15" strokeWidth="1.4" />
          <polygon points="134,88 178,64 178,94 134,118" fill="#F2E2C4" stroke="#3F3322" strokeWidth="1.4" />
          <polygon points="178,64 206,80 206,110 178,94" fill="#B8A37E" stroke="#3F3322" strokeWidth="1.4" />
          <polygon points="134,88 162,72 206,80 178,96" fill="#334155" stroke="#FACC15" strokeWidth="1.4" />
          <circle cx="72" cy="74" r="9" fill="#F8FAFC" stroke="#334155" strokeWidth="1.4" />
          <ellipse cx="122" cy="136" rx="22" ry="12" fill="#0F172A" stroke="#FACC15" strokeWidth="1.8" />
          <path d="M108 94 H136 L131 117 C128 123 116 123 113 117 Z" fill="#FACC15" stroke="#92400E" strokeWidth="1.2" />
          <rect x="118" y="121" width="8" height="10" fill="#D97706" />
          <rect x="112" y="130" width="20" height="5" rx="1.5" fill="#B45309" />
        </svg>
      );

    case 'stadium':
      return (
        <svg viewBox="0 0 240 185" className={className} shapeRendering="geometricPrecision" aria-hidden="true">
          <polygon points="120,166 224,112 120,58 16,112" fill="#21261B" stroke="#FACC15" strokeWidth="1.8" />

          {/* Construction Workshop Hangar */}
          <polygon points="92,104 148,74 148,108 92,138" fill="#CBD5E1" stroke="#334155" strokeWidth="1.5" />
          <polygon points="148,74 190,98 190,132 148,108" fill="#64748B" stroke="#1E293B" strokeWidth="1.5" />
          <polygon points="92,104 134,82 190,98 148,120" fill="#1D4ED8" stroke="#93C5FD" strokeWidth="1.5" />

          {/* Under-Construction Concrete Frame */}
          <polygon points="52,122 90,101 90,126 52,147" fill="#F5F5F4" stroke="#57534E" strokeWidth="1.4" />
          <polygon points="90,101 120,118 120,143 90,126" fill="#A8A29E" stroke="#44403C" strokeWidth="1.4" />

          {/* Crisp Yellow Tower Crane */}
          <rect x="62" y="38" width="8" height="84" fill="#F59E0B" stroke="#451A03" strokeWidth="1.4" />
          <polygon points="36,40 142,21 146,28 38,47" fill="#FACC15" stroke="#78350F" strokeWidth="1.4" />
          <line x1="66" y1="22" x2="140" y2="24" stroke="#FEF9C3" strokeWidth="1.6" />
          <line x1="128" y1="27" x2="128" y2="66" stroke="#F8FAFC" strokeWidth="1.8" />
          <rect x="122" y="66" width="12" height="8" fill="#FACC15" stroke="#451A03" strokeWidth="1.2" />
        </svg>
      );

    case 'training':
      return (
        <svg viewBox="0 0 250 185" className={className} shapeRendering="geometricPrecision" aria-hidden="true">
          <polygon points="125,166 236,108 125,50 14,108" fill="#123225" stroke="#4ADE80" strokeWidth="1.8" />

          {/* Vivid Red Athletic Running Track + Bright Inner Turf */}
          <ellipse cx="96" cy="116" rx="56" ry="29" fill="#DC2626" stroke="#FECACA" strokeWidth="1.6" />
          <ellipse cx="96" cy="116" rx="42" ry="21" fill="#22C55E" stroke="#FFFFFF" strokeWidth="1.5" />
          <line x1="72" y1="104" x2="120" y2="128" stroke="#FFFFFF" strokeWidth="1.4" />

          {/* Medical & Sports Science Building */}
          <polygon points="124,76 178,47 178,84 124,113" fill="#F8FAFC" stroke="#334155" strokeWidth="1.5" />
          <polygon points="178,47 218,68 218,105 178,84" fill="#94A3B8" stroke="#334155" strokeWidth="1.5" />
          <polygon points="124,76 164,55 218,68 178,89" fill="#0F766E" stroke="#5EEAD4" strokeWidth="1.6" />
          <rect x="164" y="64" width="14" height="5" rx="1" fill="#FFFFFF" stroke="#0F172A" strokeWidth="0.8" />
          <rect x="168.5" y="59.5" width="5" height="14" rx="1" fill="#FFFFFF" stroke="#0F172A" strokeWidth="0.8" />
        </svg>
      );

    case 'leaderboard':
      return (
        <svg viewBox="0 0 240 175" className={className} shapeRendering="geometricPrecision" aria-hidden="true">
          <polygon points="120,156 218,106 120,56 22,106" fill="#102C24" stroke="#FACC15" strokeWidth="1.8" />
          <polygon points="72,98 120,124 120,144 72,118" fill="#F5E6C8" stroke="#3F3322" strokeWidth="1.4" />
          <polygon points="120,124 168,98 168,118 120,144" fill="#B8A37E" stroke="#3F3322" strokeWidth="1.4" />
          <polygon points="72,98 120,72 168,98 120,124" fill="#065F46" stroke="#FACC15" strokeWidth="1.8" />
          <polygon points="110,46 120,39 130,46 126,95 114,95" fill="#FACC15" stroke="#78350F" strokeWidth="1.5" />
          <circle cx="120" cy="33" r="7" fill="#4ADE80" stroke="#FACC15" strokeWidth="1.8" />
        </svg>
      );

    case 'shop':
      return (
        <svg viewBox="0 0 240 185" className={className} shapeRendering="geometricPrecision" aria-hidden="true">
          <defs>
            <linearGradient id="shRoof" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#FACC15" />
              <stop offset="100%" stopColor="#D97706" />
            </linearGradient>
          </defs>
          <polygon points="120,164 222,110 120,56 18,110" fill="#132D23" stroke="#FACC15" strokeWidth="1.8" />

          {/* Treasury & Club Store Building */}
          <polygon points="62,96 120,128 120,155 62,123" fill="#F5E6C8" stroke="#3F3322" strokeWidth="1.5" />
          <polygon points="120,128 178,96 178,123 120,155" fill="#B8A37E" stroke="#3F3322" strokeWidth="1.5" />
          <polygon points="62,96 120,64 178,96 120,128" fill="#0F4C3C" stroke="#FACC15" strokeWidth="1.8" />

          {/* Crisp Boutique Showcase Windows */}
          <polygon points="73,109 111,129 111,144 73,124" fill="#0F172A" stroke="#38BDF8" strokeWidth="1.5" />
          <polygon points="129,129 167,109 167,124 129,144" fill="#0F172A" stroke="#FACC15" strokeWidth="1.5" />

          {/* Golden Vault Roof & Sharp Faceted Diamond */}
          <polygon points="92,76 120,60 148,76 120,92" fill="url(#shRoof)" stroke="#FEF08A" strokeWidth="1.5" />
          <polygon points="120,34 136,52 120,70 104,52" fill="#38BDF8" stroke="#FFFFFF" strokeWidth="1.8" />
          <polygon points="120,39 129,52 120,65 111,52" fill="#BAE6FD" />
          <circle cx="78" cy="135" r="7.5" fill="#FACC15" stroke="#451A03" strokeWidth="1.4" />
          <circle cx="162" cy="135" r="7.5" fill="#4ADE80" stroke="#064E3B" strokeWidth="1.4" />
        </svg>
      );
  }
};
