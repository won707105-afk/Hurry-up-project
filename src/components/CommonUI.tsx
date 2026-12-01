import React from 'react';
import { BarChart2, Bell, Camera, ChevronLeft, Dumbbell, Home, Settings, User } from 'lucide-react';
import { MainTab, PostureStatus } from '../types';
import { getStatusStyles } from '../utils/calculations';

export const HeoriLogo: React.FC<{ size?: 'sm' | 'md' | 'lg' }> = ({ size = 'md' }) => {
  const textSize =
    size === 'lg' ? 'text-[36px]' : size === 'sm' ? 'text-[20px]' : 'text-[23px]';
  return (
    <span className={`inline-flex items-baseline font-black tracking-tight select-none leading-none ${textSize}`}>
      <span className="text-[#35A058] -rotate-3 inline-block">허</span>
      <span className="text-[#288D4B] inline-block">리</span>
      <span className="text-[#16693A] font-black ml-0.5 -rotate-2 inline-block">UP!</span>
    </span>
  );
};

interface MobileHeaderProps {
  title?: string;
  showBack?: boolean;
  onBack?: () => void;
  rightSlot?: React.ReactNode;
  leftSlot?: React.ReactNode;
}

export const MobileHeader: React.FC<MobileHeaderProps> = ({
  title,
  showBack = false,
  onBack,
  rightSlot,
  leftSlot,
}) => {
  return (
    <header className="sticky top-0 z-30 min-h-[52px] pt-[env(safe-area-inset-top,0px)] px-4 flex items-center justify-between bg-[#F4FBF6]/90 backdrop-blur-md">
      <div className="min-w-[44px] flex items-center justify-start">
        {leftSlot ? (
          leftSlot
        ) : showBack ? (
          <button
            type="button"
            onClick={onBack}
            aria-label="뒤로 가기"
            className="w-10 h-10 -ml-2 flex items-center justify-center rounded-full text-[#1E2B22] hover:bg-[#E2F2E7] active:scale-95 transition"
          >
            <ChevronLeft className="w-6 h-6 stroke-[2.2]" />
          </button>
        ) : null}
      </div>

      {title && (
        <h1 className="text-[17px] font-extrabold text-[#1E2B22] truncate text-center px-2">
          {title}
        </h1>
      )}

      <div className="min-w-[44px] flex items-center justify-end">{rightSlot}</div>
    </header>
  );
};

interface StatusBadgeProps {
  status: PostureStatus;
  size?: 'sm' | 'md';
  provisional?: boolean;
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({
  status,
  size = 'sm',
  provisional = false,
}) => {
  if (provisional && status !== '측정불가') {
    return (
      <span
        className={`inline-flex items-center justify-center font-bold rounded-full border whitespace-nowrap shrink-0 bg-[#FEF3C7] text-[#92400E] border-[#FCD34D] ${
          size === 'md' ? 'px-3 py-0.5 text-xs' : 'px-2.5 py-0.5 text-[11px]'
        }`}
      >
        AI 참고
      </span>
    );
  }
  const st = getStatusStyles(status);
  return (
    <span
      className={`inline-flex items-center justify-center font-bold rounded-full border whitespace-nowrap shrink-0 ${st.bg} ${st.text} ${st.border} ${
        size === 'md' ? 'px-3 py-0.5 text-xs' : 'px-2.5 py-0.5 text-[11px]'
      }`}
    >
      {status}
    </span>
  );
};

interface CircularScoreRingProps {
  score: number | null;
  label?: string;
  status?: PostureStatus;
  size?: number;
  strokeWidth?: number;
  ringColor?: string;
}

export const CircularScoreRing: React.FC<CircularScoreRingProps> = ({
  score,
  label,
  status,
  size = 132,
  strokeWidth = 11,
  ringColor = '#2E9E5B',
}) => {
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = score !== null ? Math.max(0, Math.min(100, score)) : 0;
  const dashOffset = circumference - (clamped / 100) * circumference;

  return (
    <div
      className="relative inline-flex items-center justify-center shrink-0"
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="#E4F2E8"
          strokeWidth={strokeWidth}
        />
        {score !== null && (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={ringColor}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            className="transition-all duration-700 ease-out"
          />
        )}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-2">
        {label && (
          <span className="text-[11px] font-medium text-[#56695D] leading-tight mb-0.5">
            {label}
          </span>
        )}
        <span className="text-[26px] font-extrabold text-[#1E2B22] tabular-nums leading-none">
          {score !== null ? (
            <>
              {score}
              <span className="text-[15px] font-bold ml-0.5">점</span>
            </>
          ) : (
            <span className="text-sm font-semibold text-slate-500">측정불가</span>
          )}
        </span>
        {status && (
          <div className="mt-1.5">
            <StatusBadge status={status} />
          </div>
        )}
      </div>
    </div>
  );
};

interface BottomNavProps {
  activeTab: MainTab;
  onChangeTab: (tab: MainTab) => void;
}

const NAV_ITEMS: { id: MainTab; label: string; Icon: React.FC<{ className?: string }> }[] = [
  { id: 'home', label: '홈', Icon: Home },
  { id: 'analysis', label: '분석', Icon: BarChart2 },
  { id: 'workout', label: '운동', Icon: Dumbbell },
  { id: 'posture_check', label: '자세 체크', Icon: Camera },
  { id: 'profile', label: '내정보', Icon: User },
];

export const BottomNav: React.FC<BottomNavProps> = ({ activeTab, onChangeTab }) => {
  return (
    <nav
      aria-label="하단 메인 메뉴"
      className="sticky bottom-0 z-40 w-full bg-white/95 backdrop-blur-md border-t border-[#E3EFE7] px-2 pt-1.5 pb-[calc(0.375rem+env(safe-area-inset-bottom,0px))]"
    >
      <div className="grid grid-cols-5 items-center">
        {NAV_ITEMS.map(({ id, label, Icon }) => {
          const isActive = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onChangeTab(id)}
              className={`min-h-[46px] flex flex-col items-center justify-center gap-0.5 rounded-xl transition-colors ${
                isActive
                  ? 'text-[#1B7A46] font-bold'
                  : 'text-[#96A69B] font-medium hover:text-[#4D6355]'
              }`}
            >
              <Icon className={`w-[21px] h-[21px] ${isActive ? 'stroke-[2.4]' : 'stroke-[1.8]'}`} />
              <span className="text-[10.5px] leading-tight whitespace-nowrap">{label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};

export const BellActionButton: React.FC<{ unreadCount: number; onClick: () => void }> = ({
  unreadCount,
  onClick,
}) => (
  <button
    type="button"
    onClick={onClick}
    aria-label="알림 목록"
    className="relative w-10 h-10 flex items-center justify-center rounded-full text-[#2D3E34] hover:bg-[#E2F2E7] transition"
  >
    <Bell className="w-5 h-5" />
    {unreadCount > 0 && (
      <span className="absolute top-2 right-2 min-w-[16px] h-4 px-1 rounded-full bg-[#EF4444] text-white text-[10px] font-bold flex items-center justify-center">
        {unreadCount}
      </span>
    )}
  </button>
);

export const SettingsActionButton: React.FC<{ onClick: () => void }> = ({ onClick }) => (
  <button
    type="button"
    onClick={onClick}
    aria-label="설정"
    className="w-10 h-10 flex items-center justify-center rounded-full text-[#2D3E34] hover:bg-[#E2F2E7] transition"
  >
    <Settings className="w-5 h-5" />
  </button>
);
