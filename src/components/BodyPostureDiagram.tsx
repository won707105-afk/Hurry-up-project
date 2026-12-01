import React from 'react';
import { PostureItemId, PostureItemResult, PostureStatus } from '../types';

interface BodyPostureDiagramProps {
  items: Record<PostureItemId, PostureItemResult>;
  mode?: 'both' | 'front' | 'side';
  highlightItem?: PostureItemId;
  kneeStatus?: PostureStatus;
  size?: 'compact' | 'md' | 'lg';
  className?: string;
}

function statusStrokeColor(status: PostureStatus): string {
  switch (status) {
    case '정상':
      return '#22A058';
    case '주의':
      return '#E6A700';
    case '위험':
      return '#EA580C';
    case '심각':
      return '#DC2626';
    default:
      return '#94A3B8';
  }
}

export const BodyPostureDiagram: React.FC<BodyPostureDiagramProps> = ({
  items,
  mode = 'both',
  highlightItem,
  kneeStatus = '정상',
  size = 'compact',
  className = '',
}) => {
  const neckColor = statusStrokeColor(items.forwardHead.status);
  const shoulderColor = statusStrokeColor(items.shoulderHeight.status);
  const roundColor = statusStrokeColor(items.roundShoulder.status);
  const pelvisColor = statusStrokeColor(items.pelvisHeight.status);
  const kneeColor = statusStrokeColor(kneeStatus);

  const frontSizeClass =
    size === 'lg'
      ? 'w-full max-w-[132px] h-auto'
      : size === 'md'
      ? 'w-full max-w-[116px] h-auto'
      : 'w-full max-w-[95px] h-auto';

  const sideSizeClass =
    size === 'lg'
      ? 'w-full max-w-[120px] h-auto'
      : size === 'md'
      ? 'w-full max-w-[104px] h-auto'
      : 'w-full max-w-[85px] h-auto';

  const gapClass = size === 'lg' ? 'gap-3' : size === 'md' ? 'gap-1' : 'gap-2';

  return (
    <div className={`flex items-center justify-center ${gapClass} select-none ${className}`}>
      {(mode === 'both' || mode === 'front') && (
        <svg viewBox="0 0 110 230" className={frontSizeClass} aria-label="정면 자세 관절점 시각화">
          {/* Soft human front silhouette */}
          <circle cx="55" cy="24" r="13" fill="#F2D2BD" />
          <path d="M41 21 C41 9, 69 9, 69 21 C69 15, 62 12, 55 12 C48 12, 41 15, 41 21 Z" fill="#5B4438" />
          <rect x="50" y="36" width="10" height="10" rx="4" fill="#F2D2BD" />
          {/* Torso */}
          <path
            d="M34 48 C34 44, 76 44, 76 48 L72 95 L70 115 L40 115 L38 95 Z"
            fill="#2B2E38"
          />
          {/* Arms */}
          <path d="M34 48 L22 92 L28 94 L37 58" fill="#F2D2BD" />
          <path d="M76 48 L88 92 L82 94 L73 58" fill="#F2D2BD" />
          {/* Shorts & Legs */}
          <path d="M39 114 L71 114 L73 142 L57 142 L55 125 L53 142 L37 142 Z" fill="#3B4252" />
          <rect x="40" y="142" width="11" height="72" rx="5" fill="#F2D2BD" />
          <rect x="59" y="142" width="11" height="72" rx="5" fill="#F2D2BD" />
          <ellipse cx="44" cy="216" rx="7" ry="4" fill="#CBD5E1" />
          <ellipse cx="66" cy="216" rx="7" ry="4" fill="#CBD5E1" />

          {/* Vertical center guide line */}
          <line x1="55" y1="8" x2="55" y2="220" stroke="#94A3B8" strokeDasharray="3 3" strokeWidth="1" opacity="0.7" />

          {/* Shoulder line */}
          <line
            x1="28"
            y1="52"
            x2="82"
            y2={items.shoulderHeight.status === '정상' ? 52 : 55}
            stroke={shoulderColor}
            strokeWidth={highlightItem === 'shoulderHeight' ? '3.4' : '2.2'}
          />
          <circle cx="35" cy="52" r={highlightItem === 'shoulderHeight' ? '4.5' : '3.5'} fill={shoulderColor} stroke="#FFFFFF" strokeWidth="1.2" />
          <circle cx="75" cy={items.shoulderHeight.status === '정상' ? 52 : 55} r={highlightItem === 'shoulderHeight' ? '4.5' : '3.5'} fill={shoulderColor} stroke="#FFFFFF" strokeWidth="1.2" />

          {/* Pelvis line */}
          <line
            x1="34"
            y1="115"
            x2="76"
            y2={items.pelvisHeight.status === '정상' ? 115 : 112}
            stroke={pelvisColor}
            strokeWidth={highlightItem === 'pelvisHeight' ? '3.4' : '2.2'}
          />
          <circle cx="40" cy="115" r={highlightItem === 'pelvisHeight' ? '4.5' : '3.5'} fill={pelvisColor} stroke="#FFFFFF" strokeWidth="1.2" />
          <circle cx="70" cy={items.pelvisHeight.status === '정상' ? 115 : 112} r={highlightItem === 'pelvisHeight' ? '4.5' : '3.5'} fill={pelvisColor} stroke="#FFFFFF" strokeWidth="1.2" />

          {/* Knees & Ankles */}
          <line x1="45" y1="168" x2="65" y2="168" stroke={kneeColor} strokeWidth="1.7" opacity="0.85" />
          <circle cx="45" cy="168" r="3" fill={kneeColor} stroke="#FFFFFF" strokeWidth="1" />
          <circle cx="65" cy="168" r="3" fill={kneeColor} stroke="#FFFFFF" strokeWidth="1" />
          <circle cx="45" cy="206" r="2.8" fill="#22A058" stroke="#FFFFFF" strokeWidth="1" />
          <circle cx="65" cy="206" r="2.8" fill="#22A058" stroke="#FFFFFF" strokeWidth="1" />
        </svg>
      )}

      {(mode === 'both' || mode === 'side') && (
        <svg viewBox="0 0 100 230" className={sideSizeClass} aria-label="측면 자세 관절점 시각화">
          {/* Plumb line */}
          <line x1="54" y1="8" x2="54" y2="220" stroke="#94A3B8" strokeDasharray="3 3" strokeWidth="1" opacity="0.7" />

          {/* Side silhouette (facing left, slightly forward head if warning/danger) */}
          <circle
            cx={items.forwardHead.status === '정상' ? 54 : 47}
            cy="24"
            r="12.5"
            fill="#F2D2BD"
          />
          <path
            d={`M${items.forwardHead.status === '정상' ? 52 : 45} 12 C62 12, 68 20, 66 34 C61 32, 57 25, 55 20 Z`}
            fill="#5B4438"
          />
          {/* Neck */}
          <path
            d={`M${items.forwardHead.status === '정상' ? 50 : 45} 35 L58 36 L60 48 L48 48 Z`}
            fill="#F2D2BD"
          />
          {/* Torso side */}
          <path
            d="M44 48 C42 68, 43 96, 46 115 L64 115 C67 92, 66 64, 62 48 Z"
            fill="#2B2E38"
          />
          {/* Arm side */}
          <path d="M50 50 L46 96 L53 97 L57 54" fill="#E8C2AA" />
          {/* Shorts & Leg side */}
          <path d="M45 114 L65 114 L64 142 L45 142 Z" fill="#3B4252" />
          <rect x="48" y="142" width="12" height="72" rx="5" fill="#F2D2BD" />
          <ellipse cx="48" cy="216" rx="11" ry="4.5" fill="#CBD5E1" />

          {/* Ear -> Shoulder -> Hip -> Knee -> Ankle skeleton line */}
          <polyline
            points={`${items.forwardHead.status === '정상' ? 54 : 46},25 53,52 55,115 54,168 54,208`}
            fill="none"
            stroke={neckColor}
            strokeWidth={highlightItem === 'forwardHead' ? '3.2' : '2.2'}
          />
          {/* Ear point */}
          <circle
            cx={items.forwardHead.status === '정상' ? 54 : 46}
            cy="25"
            r={highlightItem === 'forwardHead' ? '4.8' : '3.8'}
            fill={neckColor}
            stroke="#FFFFFF"
            strokeWidth="1.2"
          />
          {/* Shoulder point */}
          <circle
            cx="53"
            cy="52"
            r={highlightItem === 'roundShoulder' ? '4.8' : '3.8'}
            fill={roundColor}
            stroke="#FFFFFF"
            strokeWidth="1.2"
          />
          {/* Hip point */}
          <circle cx="55" cy="115" r="3.5" fill={pelvisColor} stroke="#FFFFFF" strokeWidth="1.2" />
          {/* Knee & Ankle */}
          <circle cx="54" cy="168" r="3" fill={kneeColor} stroke="#FFFFFF" strokeWidth="1" />
          <circle cx="54" cy="208" r="3" fill="#22A058" stroke="#FFFFFF" strokeWidth="1" />
        </svg>
      )}
    </div>
  );
};
