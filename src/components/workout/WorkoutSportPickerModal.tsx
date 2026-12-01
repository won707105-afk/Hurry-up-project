import React, { useEffect, useMemo, useState } from 'react';
import { Check, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import {
  SCHEDULE_SPORT_CATALOG,
  SPORT_CATEGORY_ORDER,
} from '../../data/demoData';
import { useAppStore } from '../../hooks/useAppStore';
import {
  CustomWorkout,
  SportCategoryName,
  WorkoutIntensity,
} from '../../types';

export type PickerFilterTab = '전체' | SportCategoryName | '기타';

export interface SelectedSportResult {
  id: string;
  title: string;
  category: SportCategoryName;
  defaultDurationMin: number;
  defaultIntensity: WorkoutIntensity;
  isCustom: boolean;
}

interface WorkoutSportPickerModalProps {
  isOpen: boolean;
  selectedWorkoutId?: string;
  initialFilter?: PickerFilterTab;
  title?: string;
  onClose: () => void;
  onSelect: (sport: SelectedSportResult) => void;
  onDeletedCustomWorkout?: (deletedId: string) => void;
  onUpdatedCustomWorkout?: (updated: CustomWorkout) => void;
}

const DURATION_OPTIONS = [10, 15, 20, 25, 30, 40, 45, 50, 60];
const INTENSITY_OPTIONS: WorkoutIntensity[] = ['초급', '중급', '고급'];

export const WorkoutSportPickerModal: React.FC<WorkoutSportPickerModalProps> = ({
  isOpen,
  selectedWorkoutId,
  initialFilter = '전체',
  title = '운동 종목 선택',
  onClose,
  onSelect,
  onDeletedCustomWorkout,
  onUpdatedCustomWorkout,
}) => {
  const {
    state,
    addCustomWorkout,
    updateCustomWorkout,
    deleteCustomWorkout,
  } = useAppStore();

  const [activeTab, setActiveTab] = useState<PickerFilterTab>(initialFilter);
  const [searchQuery, setSearchQuery] = useState('');

  // Custom workout creation state
  const [customTitle, setCustomTitle] = useState('');
  const [customDuration, setCustomDuration] = useState<number>(30);
  const [customIntensity, setCustomIntensity] = useState<WorkoutIntensity>('초급');
  const [customSubmitting, setCustomSubmitting] = useState(false);
  const [customError, setCustomError] = useState<string | null>(null);

  // Inline edit state for '나의 운동'
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDuration, setEditDuration] = useState<number>(30);
  const [editIntensity, setEditIntensity] = useState<WorkoutIntensity>('초급');
  const [editSaving, setEditSaving] = useState(false);

  // Inline delete confirm state
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setActiveTab(initialFilter);
    setSearchQuery('');
    setCustomTitle('');
    setCustomDuration(30);
    setCustomIntensity('초급');
    setCustomError(null);
    setEditingId(null);
    setConfirmDeleteId(null);
  }, [isOpen, initialFilter]);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredCustomWorkouts = useMemo(() => {
    const list = state.customWorkouts;
    if (!normalizedQuery) return list;
    return list.filter((w) => w.title.toLowerCase().includes(normalizedQuery));
  }, [state.customWorkouts, normalizedQuery]);

  const groupedCatalog = useMemo(() => {
    return SPORT_CATEGORY_ORDER.map((category) => {
      const items = SCHEDULE_SPORT_CATALOG.filter((item) => {
        if (item.category !== category) return false;
        if (!normalizedQuery) return true;
        return (
          item.title.toLowerCase().includes(normalizedQuery) ||
          item.category.toLowerCase().includes(normalizedQuery)
        );
      });
      return { category, items };
    }).filter((group) => group.items.length > 0);
  }, [normalizedQuery]);

  const visibleCatalogGroups = useMemo(() => {
    if (activeTab === '나의 운동' || activeTab === '기타') return [];
    if (activeTab === '전체') return groupedCatalog;
    return groupedCatalog.filter((g) => g.category === activeTab);
  }, [activeTab, groupedCatalog]);

  const showMyWorkoutsSection =
    activeTab === '전체' || activeTab === '나의 운동';
  const showCustomAddSection =
    activeTab === '전체' || activeTab === '나의 운동' || activeTab === '기타';

  if (!isOpen) return null;

  const filterTabs: { id: PickerFilterTab; label: string }[] = [
    { id: '전체', label: '전체' },
    {
      id: '나의 운동',
      label:
        state.customWorkouts.length > 0
          ? `나의 운동 (${state.customWorkouts.length})`
          : '나의 운동',
    },
    ...SPORT_CATEGORY_ORDER.map((c) => ({ id: c as PickerFilterTab, label: c })),
    { id: '기타', label: '기타(직접 입력)' },
  ];

  const handleAddCustom = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = customTitle.trim();
    if (!trimmed) {
      setCustomError('추가할 운동 이름을 입력해주세요.');
      return;
    }
    setCustomSubmitting(true);
    setCustomError(null);
    const res = await addCustomWorkout({
      title: trimmed,
      defaultDurationMin: customDuration,
      defaultIntensity: customIntensity,
    });
    setCustomSubmitting(false);

    if (!res.saved || !res.workout) {
      setCustomError(res.error || '운동을 저장하지 못했습니다.');
      return;
    }

    onSelect({
      id: res.workout.id,
      title: res.workout.title,
      category: '나의 운동',
      defaultDurationMin: res.workout.defaultDurationMin ?? customDuration,
      defaultIntensity: res.workout.defaultIntensity ?? customIntensity,
      isCustom: true,
    });
    onClose();
  };

  const startEdit = (w: CustomWorkout) => {
    setConfirmDeleteId(null);
    setEditingId(w.id);
    setEditTitle(w.title);
    setEditDuration(w.defaultDurationMin ?? 30);
    setEditIntensity(w.defaultIntensity ?? '초급');
    setCustomError(null);
  };

  const saveEdit = async (w: CustomWorkout) => {
    const trimmed = editTitle.trim();
    if (!trimmed) {
      setCustomError('운동 이름을 입력해주세요.');
      return;
    }
    setEditSaving(true);
    setCustomError(null);
    const res = await updateCustomWorkout(w.id, {
      title: trimmed,
      defaultDurationMin: editDuration,
      defaultIntensity: editIntensity,
    });
    setEditSaving(false);
    if (!res.saved) {
      setCustomError(res.error || '수정에 실패했습니다.');
      return;
    }
    onUpdatedCustomWorkout?.({
      ...w,
      title: trimmed,
      defaultDurationMin: editDuration,
      defaultIntensity: editIntensity,
      updatedAt: new Date().toISOString(),
    });
    setEditingId(null);
  };

  const confirmDelete = async (workoutId: string) => {
    setDeletingId(workoutId);
    setCustomError(null);
    const res = await deleteCustomWorkout(workoutId);
    setDeletingId(null);
    if (!res.deleted) {
      setCustomError(res.error || '삭제에 실패했습니다.');
      return;
    }
    setConfirmDeleteId(null);
    onDeletedCustomWorkout?.(workoutId);
  };

  const hasAnySearchMatch =
    filteredCustomWorkouts.length > 0 || visibleCatalogGroups.length > 0;

  return (
    <div className="fixed inset-0 z-[60] bg-black/45 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4">
      <div className="w-full max-w-[460px] md:max-w-[468px] max-h-[85dvh] bg-white rounded-t-3xl sm:rounded-3xl flex flex-col overflow-hidden shadow-2xl border border-[#D4E6DA]">
        {/* Header + Search + Category Tabs */}
        <div className="px-4 pt-2.5 pb-3 border-b border-[#E6F2EA] space-y-2.5 shrink-0 bg-white">
          <div className="w-10 h-1 bg-[#D6E6DC] rounded-full mx-auto sm:hidden" />

          <div className="flex items-center justify-between gap-2">
            <h3 className="text-[16.5px] font-extrabold text-[#1E2B22]">{title}</h3>
            <button
              type="button"
              onClick={onClose}
              aria-label="닫기"
              className="min-h-[44px] min-w-[44px] -mr-2 rounded-full flex items-center justify-center text-slate-500 hover:bg-slate-100"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Search input */}
          <div className="relative">
            <Search className="w-4 h-4 text-[#6E8477] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="운동 종목 검색 (예: 필라테스, 배드민턴, 나의 운동)"
              className="w-full h-11 pl-9 pr-9 rounded-xl border border-[#CFE3D5] bg-[#FAFDFB] text-xs font-bold text-[#1E2B22] placeholder:text-[#7E9487] focus:outline-none focus:border-[#1F7A4C]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="검색어 지우기"
                className="w-8 h-8 rounded-full flex items-center justify-center text-[#6E8477] absolute right-1.5 top-1/2 -translate-y-1/2 hover:bg-[#EDF7F0]"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Category filter tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {filterTabs.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`min-h-[38px] px-3 rounded-lg text-[11.5px] font-extrabold whitespace-nowrap shrink-0 border transition ${
                    active
                      ? 'bg-[#1F7A4C] text-white border-[#1F7A4C]'
                      : 'bg-[#F4FBF6] text-[#3B5243] border-[#DCEEE1] hover:bg-[#E7F5EC]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-4 space-y-5 bg-[#FCFDFC]">
          {customError && (
            <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-700">
              {customError}
            </div>
          )}

          {/* 1. 나의 운동 섹션 */}
          {showMyWorkoutsSection && (
            <section className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h4 className="text-[13px] font-extrabold text-[#1E2B22]">
                  나의 운동
                </h4>
                <span className="text-[11px] font-semibold text-[#5A7062] tabular-nums">
                  {filteredCustomWorkouts.length}개
                </span>
              </div>

              {filteredCustomWorkouts.length === 0 ? (
                <div className="p-3.5 rounded-2xl bg-[#F4FBF6] border border-[#DCEEE1] text-[12px] text-[#5A7062] leading-relaxed">
                  {normalizedQuery
                    ? `'${searchQuery}'에 해당하는 나의 운동이 없어요.`
                    : '아직 직접 추가한 운동이 없어요. 아래에서 자주 하는 운동을 추가하면 다음에도 바로 선택할 수 있어요.'}
                </div>
              ) : (
                <div className="space-y-2">
                  {filteredCustomWorkouts.map((cw) => {
                    const isSelected = selectedWorkoutId === cw.id;
                    const isEditing = editingId === cw.id;
                    const isConfirmDelete = confirmDeleteId === cw.id;

                    if (isEditing) {
                      return (
                        <div
                          key={cw.id}
                          className="p-3 rounded-2xl bg-white border border-[#1F7A4C] space-y-2.5"
                        >
                          <input
                            type="text"
                            maxLength={50}
                            value={editTitle}
                            onChange={(e) => setEditTitle(e.target.value)}
                            aria-label="운동 이름 수정"
                            className="w-full h-10 px-3 rounded-xl border border-[#CFE3D5] text-xs font-bold text-[#1E2B22]"
                          />
                          <div className="grid grid-cols-2 gap-2">
                            <select
                              aria-label="기본 운동 시간 수정"
                              value={editDuration}
                              onChange={(e) => setEditDuration(Number(e.target.value))}
                              className="h-10 px-2.5 rounded-xl border border-[#CFE3D5] bg-white text-xs font-bold tabular-nums"
                            >
                              {DURATION_OPTIONS.map((m) => (
                                <option key={m} value={m}>
                                  {m}분
                                </option>
                              ))}
                            </select>
                            <select
                              aria-label="기본 강도 수정"
                              value={editIntensity}
                              onChange={(e) =>
                                setEditIntensity(e.target.value as WorkoutIntensity)
                              }
                              className="h-10 px-2.5 rounded-xl border border-[#CFE3D5] bg-white text-xs font-bold"
                            >
                              {INTENSITY_OPTIONS.map((lvl) => (
                                <option key={lvl} value={lvl}>
                                  {lvl}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              className="flex-1 min-h-[40px] rounded-xl border border-[#DCEEE1] text-xs font-bold text-[#5A7062]"
                            >
                              취소
                            </button>
                            <button
                              type="button"
                              disabled={editSaving}
                              onClick={() => saveEdit(cw)}
                              className="flex-1 min-h-[40px] rounded-xl bg-[#1F7A4C] text-white text-xs font-extrabold disabled:opacity-60"
                            >
                              {editSaving ? '저장 중...' : '수정 저장'}
                            </button>
                          </div>
                        </div>
                      );
                    }

                    return (
                      <div
                        key={cw.id}
                        className={`rounded-2xl border p-2.5 transition ${
                          isSelected
                            ? 'bg-[#E9F7EE] border-[#1F7A4C]'
                            : 'bg-white border-[#DCEEE1]'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              onSelect({
                                id: cw.id,
                                title: cw.title,
                                category: '나의 운동',
                                defaultDurationMin: cw.defaultDurationMin ?? 30,
                                defaultIntensity: cw.defaultIntensity ?? '초급',
                                isCustom: true,
                              });
                              onClose();
                            }}
                            className="flex-1 min-w-0 min-h-[44px] text-left px-1.5 flex flex-col justify-center"
                          >
                            <div className="flex items-center gap-1.5">
                              <span className="text-[13.5px] font-extrabold text-[#1E2B22] truncate">
                                {cw.title}
                              </span>
                              {isSelected && (
                                <Check className="w-3.5 h-3.5 text-[#1F7A4C] shrink-0" />
                              )}
                            </div>
                            <span className="text-[11px] font-medium text-[#5A7062] tabular-nums mt-0.5">
                              나의 운동 · {cw.defaultDurationMin ?? 30}분 ·{' '}
                              {cw.defaultIntensity ?? '초급'}
                            </span>
                          </button>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => startEdit(cw)}
                              aria-label={`${cw.title} 수정`}
                              className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-[#5A7062] hover:bg-[#EDF7F0]"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmDeleteId(isConfirmDelete ? null : cw.id)
                              }
                              aria-label={`${cw.title} 삭제`}
                              className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-rose-500 hover:bg-rose-50"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>

                        {isConfirmDelete && (
                          <div className="mt-2 pt-2 border-t border-[#E6F2EA] flex items-center justify-between gap-2">
                            <span className="text-[11px] font-bold text-rose-700">
                              나의 운동에서 삭제할까요?
                            </span>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-2.5 h-8 rounded-lg border border-[#DCEEE1] text-[11px] font-bold text-[#5A7062]"
                              >
                                취소
                              </button>
                              <button
                                type="button"
                                disabled={deletingId === cw.id}
                                onClick={() => confirmDelete(cw.id)}
                                className="px-2.5 h-8 rounded-lg bg-rose-600 text-white text-[11px] font-extrabold disabled:opacity-60"
                              >
                                {deletingId === cw.id ? '삭제 중' : '삭제'}
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {/* 2. 카테고리별 생활체육 종목 */}
          {visibleCatalogGroups.map((group) => (
            <section key={group.category} className="space-y-2">
              <div className="flex items-center justify-between">
                <h4 className="text-[13px] font-extrabold text-[#1F7A4C]">
                  {group.category}
                </h4>
                <span className="text-[11px] font-semibold text-[#5A7062] tabular-nums">
                  {group.items.length}개
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {group.items.map((sport) => {
                  const isSelected = selectedWorkoutId === sport.id;
                  return (
                    <button
                      key={sport.id}
                      type="button"
                      onClick={() => {
                        onSelect({
                          id: sport.id,
                          title: sport.title,
                          category: sport.category,
                          defaultDurationMin: sport.defaultDurationMin,
                          defaultIntensity: sport.defaultIntensity,
                          isCustom: false,
                        });
                        onClose();
                      }}
                      className={`min-h-[52px] px-3 py-2 rounded-xl border text-left transition flex flex-col justify-center ${
                        isSelected
                          ? 'bg-[#1F7A4C] text-white border-[#1F7A4C]'
                          : 'bg-white text-[#1E2B22] border-[#DCEEE1] hover:bg-[#F4FBF6]'
                      }`}
                    >
                      <span className="text-[13px] font-extrabold leading-tight truncate">
                        {sport.title}
                      </span>
                      <span
                        className={`text-[10.5px] font-medium tabular-nums mt-0.5 ${
                          isSelected ? 'text-white/85' : 'text-[#5A7062]'
                        }`}
                      >
                        {sport.defaultDurationMin}분 · {sport.defaultIntensity}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          ))}

          {/* Search Empty State with quick custom add */}
          {normalizedQuery && !hasAnySearchMatch && activeTab !== '기타' && (
            <div className="p-4 rounded-2xl bg-[#F4FBF6] border border-[#DCEEE1] text-center space-y-2.5">
              <p className="text-xs font-bold text-[#3B5243]">
                '{searchQuery.trim()}'에 해당하는 기본 종목이 없어요.
              </p>
              <button
                type="button"
                onClick={() => {
                  setCustomTitle(searchQuery.trim().slice(0, 50));
                  setActiveTab('기타');
                }}
                className="min-h-[44px] px-4 rounded-xl bg-[#1F7A4C] text-white text-xs font-extrabold inline-flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                <span>'{searchQuery.trim()}' 직접 입력으로 추가하기</span>
              </button>
            </div>
          )}

          {/* 3. 기타(직접 입력) 추가 폼 */}
          {showCustomAddSection && (
            <section className="pt-3 border-t border-[#E6F2EA]">
              <form
                onSubmit={handleAddCustom}
                className="p-3.5 rounded-2xl bg-[#F4FBF6] border border-[#CFE3D5] space-y-2.5"
              >
                <div>
                  <h4 className="text-[13px] font-extrabold text-[#1E2B22]">
                    기타 · 직접 입력하기
                  </h4>
                  <p className="text-[11px] text-[#5A7062] mt-0.5 leading-relaxed">
                    목록에 없는 운동을 입력하면 '나의 운동'에 저장되어 다음에도 바로 고를 수 있어요.
                  </p>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-[#3B5243] mb-1">
                    운동 이름
                  </label>
                  <input
                    type="text"
                    maxLength={50}
                    value={customTitle}
                    onChange={(e) => {
                      setCustomTitle(e.target.value);
                      if (customError) setCustomError(null);
                    }}
                    placeholder="예: 스피닝, 아쿠아로빅, 실내 클라이밍"
                    className="w-full h-11 px-3 rounded-xl border border-[#CFE3D5] bg-white text-xs font-bold text-[#1E2B22]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-bold text-[#3B5243] mb-1">
                      기본 운동 시간
                    </label>
                    <select
                      value={customDuration}
                      onChange={(e) => setCustomDuration(Number(e.target.value))}
                      className="w-full h-10 px-2.5 rounded-xl border border-[#CFE3D5] bg-white text-xs font-bold tabular-nums"
                    >
                      {DURATION_OPTIONS.map((m) => (
                        <option key={m} value={m}>
                          {m}분
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-[#3B5243] mb-1">
                      기본 강도
                    </label>
                    <select
                      value={customIntensity}
                      onChange={(e) =>
                        setCustomIntensity(e.target.value as WorkoutIntensity)
                      }
                      className="w-full h-10 px-2.5 rounded-xl border border-[#CFE3D5] bg-white text-xs font-bold"
                    >
                      {INTENSITY_OPTIONS.map((lvl) => (
                        <option key={lvl} value={lvl}>
                          {lvl}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <p className="text-[10.5px] text-[#5A7062] leading-relaxed">
                  직접 입력한 운동은 효과와 특성이 확인되지 않아 자세 개선 효과나 추천 점수가 별도로 생성되지 않아요.
                </p>

                <button
                  type="submit"
                  disabled={customSubmitting}
                  className="w-full min-h-[46px] rounded-xl heori-cta text-xs font-extrabold flex items-center justify-center gap-1.5 disabled:opacity-60"
                >
                  <Plus className="w-4 h-4" />
                  <span>
                    {customSubmitting ? '저장하는 중...' : '나의 운동에 추가하고 선택하기'}
                  </span>
                </button>
              </form>
            </section>
          )}
        </div>
      </div>
    </div>
  );
};
