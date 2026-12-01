import React, { useState } from 'react';
import { Activity, ChevronRight, Dumbbell, Flame, MoveVertical, Ruler } from 'lucide-react';
import { MobileHeader } from '../../components/CommonUI';
import { Mascot } from '../../components/Mascot';
import { useAppStore } from '../../hooks/useAppStore';
import { NationalFitness100Input } from '../../types';
import { validateNationalFitness100 } from '../../utils/calculations';

const FIELDS: {
  key: keyof NationalFitness100Input;
  label: string;
  sublabel: string;
  unit: string;
  placeholder: string;
  Icon: React.FC<{ className?: string }>;
}[] = [
  {
    key: 'gripStrengthKg',
    label: '악력',
    sublabel: '(좌/우 평균)',
    unit: 'kg',
    placeholder: '26.5',
    Icon: Dumbbell,
  },
  {
    key: 'sitUpsCount',
    label: '윗몸말아올리기',
    sublabel: '(1분)',
    unit: '회',
    placeholder: '30',
    Icon: Activity,
  },
  {
    key: 'standingLongJumpCm',
    label: '제자리멀리뛰기',
    sublabel: '',
    unit: 'cm',
    placeholder: '165',
    Icon: MoveVertical,
  },
  {
    key: 'sitAndReachCm',
    label: '앉아윗몸앞으로굽히기',
    sublabel: '',
    unit: 'cm',
    placeholder: '14.5',
    Icon: Ruler,
  },
  {
    key: 'shuttleRunCount',
    label: '왕복오래달리기',
    sublabel: '(20m)',
    unit: '회',
    placeholder: '32',
    Icon: Flame,
  },
];

export const FitnessInputScreen: React.FC = () => {
  const { state, setOnboardingStep, submitNationalFitness100 } = useAppStore();
  const [form, setForm] = useState<NationalFitness100Input>(state.fitnessInput);
  const [errors, setErrors] = useState<Partial<Record<keyof NationalFitness100Input, string>>>({});
  const [generalError, setGeneralError] = useState('');

  const handleChange = (key: keyof NationalFitness100Input, value: string) => {
    // Allow numbers, decimal point, and leading minus (for sit-and-reach)
    if (value !== '' && !/^-?\d*\.?\d*$/.test(value)) return;
    setForm((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => ({ ...prev, [key]: undefined }));
    setGeneralError('');
  };

  const handleFillSample = () => {
    setForm({
      gripStrengthKg: '26.5',
      sitUpsCount: '28',
      standingLongJumpCm: '158',
      sitAndReachCm: '13.5',
      shuttleRunCount: '29',
    });
    setErrors({});
    setGeneralError('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = validateNationalFitness100(form);
    if (!res.valid) {
      setErrors(res.errors);
      setGeneralError(res.generalError || '입력값을 확인해주세요.');
      return;
    }
    submitNationalFitness100(form);
  };

  return (
    <div className="min-h-dvh flex flex-col bg-gradient-to-b from-[#EFFAF1] to-[#F7FCF8] pb-6">
      <MobileHeader
        title="국민체력100 기록 입력"
        showBack
        onBack={() => setOnboardingStep('fitness_choice')}
      />

      <form onSubmit={handleSubmit} className="px-5 flex-1 flex flex-col">
        <div className="flex items-center gap-3 mb-4">
          <div className="flex-1 bg-white border border-[#D4E9DA] rounded-2xl rounded-br-xs px-4 py-3 shadow-xs">
            <p className="text-[13px] font-bold text-[#1E2B22] leading-snug">
              국민체력100 측정 결과를 입력해 주세요!
            </p>
            <button
              type="button"
              onClick={handleFillSample}
              className="mt-1 text-[11px] font-semibold text-[#1F7A4C] underline underline-offset-2"
            >
              예시 기록 자동 채우기
            </button>
          </div>
          <Mascot variant="peek" size="sm" />
        </div>

        <div className="space-y-2.5">
          {FIELDS.map(({ key, label, sublabel, unit, placeholder, Icon }) => (
            <div key={key} className="heori-card px-4 py-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-[#EBF7EE] text-[#1F7A4C] flex items-center justify-center shrink-0">
                    <Icon className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[14px] font-bold text-[#1E2B22] truncate">{label}</p>
                    {sublabel && <p className="text-[11px] text-[#667B6E]">{sublabel}</p>}
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <input
                    type="text"
                    inputMode="decimal"
                    value={form[key]}
                    onChange={(e) => handleChange(key, e.target.value)}
                    placeholder={placeholder}
                    aria-label={label}
                    className={`w-20 h-10 px-2.5 rounded-xl border text-right text-[14px] font-bold tabular-nums focus:outline-none ${
                      errors[key]
                        ? 'border-[#EF4444] bg-[#FFF5F5]'
                        : 'border-[#CFE3D5] bg-[#FAFDFB] focus:border-[#228B55]'
                    }`}
                  />
                  <span className="w-6 text-xs font-bold text-[#4B6153]">{unit}</span>
                </div>
              </div>
              {errors[key] && (
                <p className="mt-1.5 text-[11px] font-medium text-[#D93838] text-right">
                  {errors[key]}
                </p>
              )}
            </div>
          ))}
        </div>

        {generalError && (
          <p className="mt-3 text-xs font-semibold text-[#D93838] text-center">{generalError}</p>
        )}

        <div className="mt-auto pt-5">
          <button
            type="submit"
            className="w-full h-13 rounded-full heori-cta text-[15px] font-bold flex items-center justify-center gap-1"
          >
            <span>입력 완료</span>
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>
      </form>
    </div>
  );
};
