import React, { useState } from 'react';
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
  /** Kept for compatibility; always renders the original character cleanly without altering its look. */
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

export const Mascot: React.FC<MascotProps> = ({
  size = 'sm',
  mood,
  className = '',
}) => {
  const [imgError, setImgError] = useState(false);
  const moodBadge = mood ? MOOD_EMOTION_TAG[mood] : null;

  return (
    <div
      className={`relative inline-flex items-center justify-center select-none shrink-0 aspect-square ${SIZE_CLASSES[size]} ${className}`}
    >
      {!imgError ? (
        <img
          src={`${import.meta.env.BASE_URL}assets/aistudio/______________________________31fe29c2.png`}
          alt="허리UP 마스코트 캐릭터"
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className="w-full h-full object-contain mix-blend-multiply"
        />
      ) : (
        <svg viewBox="0 0 120 120" className="w-full h-full" aria-label="허리UP 캐릭터">
          <ellipse cx="44" cy="108" rx="11" ry="6" fill="#A9DFB0" />
          <ellipse cx="76" cy="108" rx="11" ry="6" fill="#A9DFB0" />
          <path
            d="M28 54 C28 24, 92 24, 92 54 C96 78, 92 104, 60 104 C28 104, 24 78, 28 54 Z"
            fill="#C7F0C4"
            stroke="#9AD69A"
            strokeWidth="2"
          />
          <circle cx="48" cy="54" r="3.5" fill="#2D2622" />
          <circle cx="72" cy="54" r="3.5" fill="#2D2622" />
          <ellipse cx="41" cy="61" rx="6" ry="3.5" fill="#FFAD9E" opacity="0.7" />
          <ellipse cx="79" cy="61" rx="6" ry="3.5" fill="#FFAD9E" opacity="0.7" />
          <path
            d="M55 58 Q60 63 65 58"
            fill="none"
            stroke="#2D2622"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
          <path d="M50 69 L60 73 L70 69 L70 76 L60 73 L50 76 Z" fill="#2C6B46" />
        </svg>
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
