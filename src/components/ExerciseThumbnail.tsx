import React from 'react';
import { WorkoutItem } from '../types';

interface ExerciseThumbnailProps {
  type: WorkoutItem['thumbnailType'];
  className?: string;
}

/**
 * Unified, minimalist iOS-style healthcare illustration thumbnails.
 * Consistent light mint-gray backdrop (#EFF6F2), uniform 4:3 framing,
 * and clean single-palette pose silhouettes (#24362C body, #1F7A4C accent, #9CD6AE prop/mat).
 */
export const ExerciseThumbnail: React.FC<ExerciseThumbnailProps> = ({ type, className = '' }) => {
  const renderPose = () => {
    switch (type) {
      case 'pilates':
        return (
          <g>
            {/* Mat */}
            <rect x="14" y="54" width="72" height="4" rx="2" fill="#A6DAB5" />
            {/* Pilates Swan / Extension */}
            <circle cx="29" cy="28" r="5.5" fill="#24362C" />
            <path
              d="M34 32 Q50 40 74 49"
              stroke="#1F7A4C"
              strokeWidth="6"
              strokeLinecap="round"
              fill="none"
            />
            <path d="M33 34 L27 52" stroke="#24362C" strokeWidth="4" strokeLinecap="round" />
            <path d="M74 49 L84 51" stroke="#24362C" strokeWidth="4" strokeLinecap="round" />
          </g>
        );
      case 'swimming':
        return (
          <g>
            {/* Water surface */}
            <path
              d="M12 46 Q24 41 36 46 T60 46 T84 46"
              stroke="#8CCFA3"
              strokeWidth="3"
              strokeLinecap="round"
              fill="none"
            />
            <path
              d="M16 54 Q28 50 40 54 T64 54 T84 54"
              stroke="#BFE7CC"
              strokeWidth="2.5"
              strokeLinecap="round"
              fill="none"
            />
            {/* Swimmer */}
            <circle cx="66" cy="29" r="5.5" fill="#24362C" />
            <path d="M24 40 Q42 36 59 35" stroke="#1F7A4C" strokeWidth="6" strokeLinecap="round" fill="none" />
            <path d="M56 34 L74 22" stroke="#24362C" strokeWidth="4" strokeLinecap="round" />
          </g>
        );
      case 'crossfit':
        return (
          <g>
            {/* Floor line */}
            <rect x="16" y="56" width="68" height="3.5" rx="1.75" fill="#C7DFCF" />
            {/* Kettlebell Squat */}
            <circle cx="42" cy="20" r="5.5" fill="#24362C" />
            <path
              d="M42 27 L42 40 L33 55"
              stroke="#1F7A4C"
              strokeWidth="5.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
            <path
              d="M42 40 L51 55"
              stroke="#24362C"
              strokeWidth="5"
              strokeLinecap="round"
            />
            <path d="M42 30 L58 39" stroke="#24362C" strokeWidth="4" strokeLinecap="round" />
            {/* Kettlebell */}
            <path d="M58 38 A4 4 0 0 1 66 38" stroke="#1F7A4C" strokeWidth="2.2" fill="none" />
            <circle cx="62" cy="45" r="7" fill="#1F7A4C" />
          </g>
        );
      case 'yoga':
        return (
          <g>
            <rect x="16" y="55" width="68" height="3.5" rx="1.75" fill="#A6DAB5" />
            {/* Tree / Overhead balance pose */}
            <circle cx="50" cy="18" r="5.5" fill="#24362C" />
            <path d="M50 25 L50 42" stroke="#1F7A4C" strokeWidth="6" strokeLinecap="round" />
            <path d="M50 28 Q39 18 46 11" stroke="#24362C" strokeWidth="3.5" strokeLinecap="round" fill="none" />
            <path d="M50 28 Q61 18 54 11" stroke="#24362C" strokeWidth="3.5" strokeLinecap="round" fill="none" />
            <path d="M50 42 L50 55" stroke="#24362C" strokeWidth="4.5" strokeLinecap="round" />
            <path d="M50 42 L61 46 L52 50" stroke="#1F7A4C" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          </g>
        );
      case 'chin_tuck':
        return (
          <g>
            {/* Head & Neck alignment */}
            <circle cx="46" cy="26" r="7.5" fill="#24362C" />
            <path d="M41 35 L52 35 L54 56 L39 56 Z" fill="#1F7A4C" />
            {/* Alignment arrow */}
            <path d="M72 26 L60 26" stroke="#1F7A4C" strokeWidth="3" strokeLinecap="round" />
            <path d="M64 21 L59 26 L64 31" stroke="#1F7A4C" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
            <line x1="46" y1="12" x2="46" y2="58" stroke="#9CD6AE" strokeWidth="1.5" strokeDasharray="3 3" />
          </g>
        );
      case 'band_row':
        return (
          <g>
            {/* Torso */}
            <circle cx="50" cy="21" r="5.5" fill="#24362C" />
            <path d="M50 28 L50 55" stroke="#1F7A4C" strokeWidth="7" strokeLinecap="round" />
            {/* Arms pulling resistance band */}
            <path d="M24 36 Q50 43 76 36" stroke="#1F7A4C" strokeWidth="3" fill="none" />
            <path d="M50 31 L27 36" stroke="#24362C" strokeWidth="4" strokeLinecap="round" />
            <path d="M50 31 L73 36" stroke="#24362C" strokeWidth="4" strokeLinecap="round" />
            <circle cx="25" cy="36" r="2.5" fill="#1F7A4C" />
            <circle cx="75" cy="36" r="2.5" fill="#1F7A4C" />
          </g>
        );
      case 'core_plank':
        return (
          <g>
            <rect x="14" y="54" width="72" height="4" rx="2" fill="#A6DAB5" />
            {/* Bridge / Plank */}
            <circle cx="26" cy="31" r="5.2" fill="#24362C" />
            <path d="M31 34 L73 45" stroke="#1F7A4C" strokeWidth="6" strokeLinecap="round" />
            <path d="M32 35 L29 53" stroke="#24362C" strokeWidth="4" strokeLinecap="round" />
            <path d="M73 45 L75 53" stroke="#24362C" strokeWidth="4" strokeLinecap="round" />
          </g>
        );
      case 'stretching':
        return (
          <g>
            <rect x="14" y="55" width="72" height="3.5" rx="1.75" fill="#C7DFCF" />
            {/* Foam roller */}
            <circle cx="53" cy="48" r="6.5" fill="#78C792" />
            {/* Thoracic extension over roller */}
            <circle cx="31" cy="33" r="5.2" fill="#24362C" />
            <path
              d="M36 36 Q53 33 72 45"
              stroke="#1F7A4C"
              strokeWidth="5.5"
              strokeLinecap="round"
              fill="none"
            />
            <path d="M72 45 L76 54" stroke="#24362C" strokeWidth="4" strokeLinecap="round" />
          </g>
        );
      default:
        return (
          <g>
            <rect x="16" y="56" width="68" height="3.5" rx="1.75" fill="#C7DFCF" />
            {/* Upright Walking */}
            <circle cx="52" cy="18" r="5.5" fill="#24362C" />
            <path d="M51 25 L49 41" stroke="#1F7A4C" strokeWidth="6" strokeLinecap="round" />
            <path d="M49 41 L39 55" stroke="#24362C" strokeWidth="4.5" strokeLinecap="round" />
            <path d="M49 41 L61 55" stroke="#24362C" strokeWidth="4.5" strokeLinecap="round" />
            <path d="M51 28 L60 36" stroke="#24362C" strokeWidth="3.5" strokeLinecap="round" />
          </g>
        );
    }
  };

  return (
    <div
      className={`overflow-hidden rounded-xl bg-[#EFF6F2] border border-[#DFECE4] shrink-0 flex items-center justify-center ${className}`}
    >
      <svg viewBox="0 0 100 68" className="w-full h-full">
        {/* Unified subtle background halo */}
        <circle cx="50" cy="34" r="26" fill="#E3F1E8" />
        {renderPose()}
      </svg>
    </div>
  );
};
