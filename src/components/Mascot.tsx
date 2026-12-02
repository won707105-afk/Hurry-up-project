import React, { useState } from 'react';
import mascotCharacterImg from '../assets/images/heoriup_mascot_3d.png';
import { MascotMood } from '../types';

export type MascotVariant =
  | 'clipboard'
  | 'peek'
  | 'camera'
  | 'laptop'
  | 'dumbbell'
  | 'search'
  | 'celebrate'
  | 'headband';

interface MascotProps {
  /** Kept for compatibility; always renders the original 3D character image cleanly. */
  variant?: MascotVariant;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  mood?: MascotMood;
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<MascotProps['size']>, string> = {
  xs: 'w-12 h-12',
  sm: 'w-16 h-16 min-[375px]:w-[68px] min-[375px]:h-[68px]',
  md: 'w-24 h-24',
  lg: 'w-44 h-44',
};

const MOOD_EMOTION_TAG: Record<MascotMood, { icon: string; bg: string; label: string }> = {
  happy: { icon: '💚', bg: 'bg-[#E3F5E9] border-[#B6E1C4]', label: '기분 최고' },
  curious: { icon: '📝', bg: 'bg-[#EFF8F1] border-[#CBE5D2]', label: '체크 준비' },
  waiting: { icon: '👀', bg: 'bg-amber-50 border-amber-200', label: '기다리는 중' },
  proud: { icon: '✨', bg: 'bg-[#DCF5E4] border-[#8DD3A6]', label: '완주 칭찬' },
  resting: { icon: '🌿', bg: 'bg-[#EDF7F2] border-[#C5E3D2]', label: '휴식 존중' },
  concerned: { icon: '💬', bg: 'bg-orange-50 border-orange-200', label: '다시 시작' },
};

function getBaseStaticMascotUrl(): string {
  const rawBase = import.meta.env.BASE_URL || './';
  const normalizedBase = rawBase.endsWith('/') ? rawBase : `${rawBase}/`;
  return `${normalizedBase}src/assets/images/heoriup_mascot_3d.png`;
}

export const Mascot: React.FC<MascotProps> = ({
  size = 'sm',
  mood,
  className = '',
}) => {
  const [imgSrc, setImgSrc] = useState<string>(mascotCharacterImg);
  const [hasFailed, setHasFailed] = useState(false);
  const moodBadge = mood ? MOOD_EMOTION_TAG[mood] : null;

  const handleImageError = () => {
    const fallbackUrl = getBaseStaticMascotUrl();
    if (imgSrc !== fallbackUrl) {
      setImgSrc(fallbackUrl);
      return;
    }
    setHasFailed(true);
  };

  return (
    <div
      className={`relative inline-flex items-center justify-center select-none shrink-0 aspect-square ${SIZE_CLASSES[size]} ${className}`}
    >
      {!hasFailed ? (
        <img
          src={imgSrc}
          alt="허리UP 마스코트 캐릭터"
          referrerPolicy="no-referrer"
          onError={handleImageError}
          className="w-full h-full object-contain mix-blend-multiply"
        />
      ) : (
        <div
          role="img"
          aria-label="허리UP 마스코트 캐릭터"
          className="w-full h-full rounded-full bg-[#DCF2E1]/80 border border-[#BCE4C7]"
        />
      )}
      {moodBadge && (
        <span
          aria-label={moodBadge.label}
          title={moodBadge.label}
          className={`absolute -top-1 -right-1 w-6 h-6 rounded-full border shadow-xs flex items-center justify-center text-[11px] leading-none ${moodBadge.bg}`}
        >
          {moodBadge.icon}
        </span>
      )}
    </div>
  );
};
