import React from 'react';
import { Mascot } from './Mascot';

interface GuidanceBannerProps {
  title: string;
  description?: string;
  onClick?: () => void;
  className?: string;
  mascotClassName?: string;
}

/**
 * Unified character guidance banner used across Home, Workout, Posture Check,
 * Posture Result, and Analysis screens.
 * Specs: flex-row, items-center, gap 12px, padding 16px, border-radius 20px,
 * left 64~68px original mascot, right flexible text (min-width: 0) with
 * 16px semibold title and 13px regular description.
 */
export const GuidanceBanner: React.FC<GuidanceBannerProps> = ({
  title,
  description,
  onClick,
  className = '',
  mascotClassName = '',
}) => {
  const baseClass =
    'w-full flex flex-row items-center gap-3 p-4 rounded-[20px] bg-white border border-[#E1EFE5] shadow-[0_8px_22px_-8px_rgba(31,122,76,0.11)] text-left';

  const content = (
    <>
      <Mascot size="sm" className={mascotClassName} />
      <div className="flex-1 min-w-0 text-left">
        <p className="text-[16px] font-semibold leading-[1.4] text-[#1E2B22] break-keep">
          {title}
        </p>
        {description && (
          <p className="text-[13px] font-normal leading-[1.45] text-[#5A7062] mt-1 break-keep">
            {description}
          </p>
        )}
      </div>
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className={`${baseClass} hover:border-[#B5DEC2] active:scale-[0.99] transition cursor-pointer ${className}`}
      >
        {content}
      </button>
    );
  }

  return <div className={`${baseClass} ${className}`}>{content}</div>;
};
