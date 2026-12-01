import React, { useEffect, useMemo, useState } from 'react';
import { Bug, Copy, Database, RefreshCw, X } from 'lucide-react';
import { useAppStore } from '../hooks/useAppStore';
import { fetchRawPostureRecordFromFirestore } from '../services/firestoreService';
import {
  buildRecordDiagnosticReport,
  DiagnosticFailureCategory,
  FirestoreRawDocSnapshot,
  getDebugTelemetrySnapshot,
  MEDIAPIPE_33_LANDMARK_NAMES,
  subscribeDebugTelemetry,
} from '../services/poseDebugService';
import { PoseLandmarkPoint } from '../types';

type DebugTab = 'summary' | 'metrics' | 'landmarks' | 'firebase';

function categoryBadgeClass(cat: DiagnosticFailureCategory): string {
  switch (cat) {
    case '정상 측정':
      return 'bg-emerald-100 text-emerald-800 border-emerald-200';
    case '시범 데모 데이터':
      return 'bg-slate-100 text-slate-700 border-slate-200';
    case '기존 Firebase 데이터 누락':
      return 'bg-amber-100 text-amber-900 border-amber-300';
    case '해부학적 기준점 부족':
      return 'bg-sky-100 text-sky-900 border-sky-300';
    case '관절점 가시성 부족':
      return 'bg-orange-100 text-orange-900 border-orange-300';
    case '관절점 인식 실패':
    case '계산 함수 미구현':
    case '계산 오류':
    case 'Firebase 저장 및 조회 오류':
      return 'bg-rose-100 text-rose-900 border-rose-300';
    default:
      return 'bg-slate-100 text-slate-700 border-slate-200';
  }
}

export const PostureDebugModal: React.FC<{
  onClose: () => void;
  initialRecordId?: string;
}> = ({ onClose, initialRecordId }) => {
  const { state, firebaseUser, pendingCapture, latestPosture } = useAppStore();
  const [telemetry, setTelemetry] = useState(() => getDebugTelemetrySnapshot());
  const [activeTab, setActiveTab] = useState<DebugTab>('metrics');
  const [selectedRecordId, setSelectedRecordId] = useState<string>(
    initialRecordId ??
      latestPosture?.id ??
      state.postureHistory[state.postureHistory.length - 1]?.id ??
      ''
  );
  const [landmarkSource, setLandmarkSource] = useState<'record' | 'pending'>('record');
  const [landmarkView, setLandmarkView] = useState<'front' | 'side'>('front');
  const [firestoreRaw, setFirestoreRaw] = useState<FirestoreRawDocSnapshot | null>(null);
  const [fetchingFs, setFetchingFs] = useState(false);
  const [copiedMsg, setCopiedMsg] = useState('');

  useEffect(() => {
    return subscribeDebugTelemetry(() => {
      setTelemetry({ ...getDebugTelemetrySnapshot() });
    });
  }, []);

  useEffect(() => {
    if (!selectedRecordId && state.postureHistory.length > 0) {
      setSelectedRecordId(state.postureHistory[state.postureHistory.length - 1].id);
    }
  }, [selectedRecordId, state.postureHistory]);

  const selectedRecord = useMemo(() => {
    return (
      state.postureHistory.find((r) => r.id === selectedRecordId) ??
      state.postureHistory[state.postureHistory.length - 1] ??
      null
    );
  }, [state.postureHistory, selectedRecordId]);

  const loadFirestoreRaw = async (recId: string) => {
    if (!firebaseUser || !recId) {
      setFirestoreRaw(null);
      return;
    }
    setFetchingFs(true);
    try {
      const snap = await fetchRawPostureRecordFromFirestore(firebaseUser.uid, recId);
      setFirestoreRaw(snap);
    } finally {
      setFetchingFs(false);
    }
  };

  useEffect(() => {
    if (firebaseUser && selectedRecord?.id) {
      void loadFirestoreRaw(selectedRecord.id);
    } else {
      setFirestoreRaw(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [firebaseUser?.uid, selectedRecord?.id]);

  const saveSnapshot = selectedRecord
    ? telemetry.lastSaveByRecordId[selectedRecord.id]
    : undefined;
  const markerUpdateSnapshot = selectedRecord
    ? telemetry.lastMarkerUpdateByRecordId[selectedRecord.id]
    : undefined;

  const report = useMemo(() => {
    if (!selectedRecord) return null;
    return buildRecordDiagnosticReport({
      record: selectedRecord,
      saveSnapshot,
      firestoreSnapshot: firestoreRaw,
    });
  }, [selectedRecord, saveSnapshot, firestoreRaw]);

  const displayedLandmarks: PoseLandmarkPoint[] = useMemo(() => {
    if (landmarkSource === 'pending') {
      if (landmarkView === 'front') {
        return (
          pendingCapture.frontLandmarks ||
          telemetry.frontCapture?.landmarks ||
          []
        );
      }
      return (
        pendingCapture.sideLandmarks ||
        telemetry.sideCapture?.landmarks ||
        []
      );
    }
    if (!selectedRecord) return [];
    return landmarkView === 'front'
      ? selectedRecord.frontLandmarks || []
      : selectedRecord.sideLandmarks || [];
  }, [
    landmarkSource,
    landmarkView,
    pendingCapture.frontLandmarks,
    pendingCapture.sideLandmarks,
    telemetry.frontCapture,
    telemetry.sideCapture,
    selectedRecord,
  ]);

  const handleCopyDiagnosticJson = async () => {
    const payload = {
      generatedAt: new Date().toISOString(),
      firebaseUid: firebaseUser?.uid ?? null,
      pendingCaptureExtraction: {
        frontCount: pendingCapture.frontLandmarks?.length ?? 0,
        sideCount: pendingCapture.sideLandmarks?.length ?? 0,
        frontTelemetry: telemetry.frontCapture
          ? { ...telemetry.frontCapture, landmarksCount: telemetry.frontCapture.landmarks.length, landmarks: undefined }
          : null,
        sideTelemetry: telemetry.sideCapture
          ? { ...telemetry.sideCapture, landmarksCount: telemetry.sideCapture.landmarks.length, landmarks: undefined }
          : null,
      },
      report,
      saveSnapshot: saveSnapshot
        ? { ...saveSnapshot, preSavePayload: { ...saveSnapshot.preSavePayload, photoRefs: '[omitted]' } }
        : null,
      firestoreRaw: firestoreRaw
        ? {
            ...firestoreRaw,
            rawDataKeys: firestoreRaw.rawData ? Object.keys(firestoreRaw.rawData) : [],
          }
        : null,
      lastAsyncError: telemetry.lastAsyncError,
    };
    try {
      await navigator.clipboard.writeText(JSON.stringify(payload, null, 2));
      setCopiedMsg('복사됨');
      setTimeout(() => setCopiedMsg(''), 1800);
    } catch {
      setCopiedMsg('복사 실패');
      setTimeout(() => setCopiedMsg(''), 1800);
    }
  };

  return (
    <div className="fixed inset-0 z-[100] bg-black/60 backdrop-blur-xs flex justify-center items-end sm:items-center sm:p-4">
      <div className="w-full max-w-[460px] md:max-w-[468px] h-[85dvh] bg-[#0F1713] text-slate-100 rounded-t-3xl sm:rounded-3xl border border-emerald-800/70 shadow-2xl flex flex-col overflow-hidden">
        {/* Top Bar */}
        <div className="px-4 py-3 bg-[#15221B] border-b border-emerald-900/70 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <Bug className="w-4 h-4 text-emerald-400 shrink-0" />
            <div className="min-w-0">
              <p className="text-[13px] font-extrabold text-emerald-300 truncate">
                자세 분석 개발자 디버그 모드 (임시)
              </p>
              <p className="text-[10px] text-slate-400 truncate">
                {firebaseUser ? `UID: ${firebaseUser.uid.slice(0, 10)}...` : '게스트/미로그인 상태'}
                {telemetry.lastAsyncError ? ` · 비동기 오류 있음` : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleCopyDiagnosticJson}
              className="px-2 py-1 rounded-lg bg-emerald-900/70 border border-emerald-700/60 text-[10.5px] font-bold text-emerald-200 flex items-center gap-1"
            >
              <Copy className="w-3 h-3" />
              <span>{copiedMsg || 'JSON'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center text-slate-200"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Record Selector */}
        <div className="px-3.5 py-2 bg-[#131E18] border-b border-emerald-900/50 space-y-1.5 shrink-0">
          <div className="flex items-center justify-between gap-2">
            <label className="text-[10.5px] font-bold text-emerald-300 shrink-0">
              분석 대상 기록:
            </label>
            <select
              value={selectedRecord?.id ?? ''}
              onChange={(e) => setSelectedRecordId(e.target.value)}
              className="flex-1 bg-[#0B120E] border border-emerald-800/70 rounded-lg px-2 py-1 text-[11px] text-slate-100"
            >
              {state.postureHistory.length === 0 ? (
                <option value="">저장된 기록 없음 (촬영 중 탭만 확인 가능)</option>
              ) : (
                state.postureHistory.map((r) => {
                  const tag =
                    r.source === 'demo'
                      ? '시범 데모'
                      : r.reanalyzedAt
                      ? '재분석 완료'
                      : r.schemaVersion === '2.0.0' &&
                        (r.frontLandmarks?.length ?? 0) === 33 &&
                        (r.sideLandmarks?.length ?? 0) === 33
                      ? '신규 v2 실측'
                      : '구버전 기록(v1)';
                  return (
                    <option key={r.id} value={r.id}>
                      {r.dateLabel} {r.timeLabel || ''} · {tag} · {r.markerSource || 'none'} ({r.id})
                    </option>
                  );
                })
              )}
            </select>
          </div>

          {/* Sub-Tabs */}
          <div className="grid grid-cols-4 gap-1">
            {(
              [
                { id: 'summary', label: '1.요약·몸통' },
                { id: 'metrics', label: '2.항목추적' },
                { id: 'landmarks', label: '3.관절33개' },
                { id: 'firebase', label: '4.DB비교' },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`py-1.5 rounded-lg text-[10.5px] font-bold transition ${
                  activeTab === t.id
                    ? 'bg-emerald-500 text-slate-950'
                    : 'bg-[#192820] text-slate-300'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-3.5 space-y-3 text-[11px] leading-relaxed">
          {telemetry.lastAsyncError && (
            <div className="p-2.5 rounded-xl bg-rose-950/70 border border-rose-700/70 text-rose-200">
              <p className="font-bold">최근 비동기 Firestore 오류 ({telemetry.lastAsyncError.at})</p>
              <p className="break-all text-[10px] mt-0.5">{telemetry.lastAsyncError.message}</p>
            </div>
          )}

          {/* TAB 1: SUMMARY & TRUNK TILT FOCUS */}
          {activeTab === 'summary' && (
            <>
              {/* 1. Extraction check (Pending vs Selected Record) */}
              <div className="p-3 rounded-xl bg-[#16231C] border border-emerald-900/60 space-y-2">
                <p className="text-[12px] font-extrabold text-emerald-300">
                  ① 정면·측면 MediaPipe 관절점 33개 추출 여부
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <div className="p-2 rounded-lg bg-[#0E1712] border border-emerald-900/50">
                    <p className="font-bold text-slate-300">현재 촬영 버퍼 (Pending)</p>
                    <p className="tabular-nums mt-0.5">
                      정면:{' '}
                      <span
                        className={
                          (pendingCapture.frontLandmarks?.length ?? 0) === 33
                            ? 'text-emerald-400 font-bold'
                            : 'text-rose-400 font-bold'
                        }
                      >
                        {pendingCapture.frontLandmarks?.length ?? 0}/33
                      </span>
                    </p>
                    <p className="tabular-nums">
                      측면:{' '}
                      <span
                        className={
                          (pendingCapture.sideLandmarks?.length ?? 0) === 33
                            ? 'text-emerald-400 font-bold'
                            : 'text-rose-400 font-bold'
                        }
                      >
                        {pendingCapture.sideLandmarks?.length ?? 0}/33
                      </span>
                    </p>
                    {telemetry.frontCapture?.mediapipeWarning && (
                      <p className="text-[10px] text-amber-300 mt-1">
                        정면경고: {telemetry.frontCapture.mediapipeWarning}
                      </p>
                    )}
                    {telemetry.sideCapture?.mediapipeWarning && (
                      <p className="text-[10px] text-amber-300 mt-1">
                        측면경고: {telemetry.sideCapture.mediapipeWarning}
                      </p>
                    )}
                  </div>

                  <div className="p-2 rounded-lg bg-[#0E1712] border border-emerald-900/50">
                    <p className="font-bold text-slate-300">선택 기록 저장 관절점</p>
                    {selectedRecord ? (
                      <>
                        <p className="tabular-nums mt-0.5">
                          정면:{' '}
                          <span
                            className={
                              (selectedRecord.frontLandmarks?.length ?? 0) === 33
                                ? 'text-emerald-400 font-bold'
                                : 'text-amber-300 font-bold'
                            }
                          >
                            {selectedRecord.frontLandmarks?.length ?? 0}/33
                          </span>
                        </p>
                        <p className="tabular-nums">
                          측면:{' '}
                          <span
                            className={
                              (selectedRecord.sideLandmarks?.length ?? 0) === 33
                                ? 'text-emerald-400 font-bold'
                                : 'text-amber-300 font-bold'
                            }
                          >
                            {selectedRecord.sideLandmarks?.length ?? 0}/33
                          </span>
                        </p>
                        <p className="text-[10px] text-slate-400 mt-0.5">
                          측면: {report?.chosenSideLabel ?? 'none'} | 구분: {report?.recordSchemaType ?? '-'}
                        </p>
                        <p className="text-[10px] text-emerald-300/90 mt-0.5 truncate">
                          CVA/FSA: {selectedRecord.markerSource ?? 'none'} ({selectedRecord.validationStatus ?? '-'})
                        </p>
                      </>
                    ) : (
                      <p className="text-slate-400 mt-1">선택 기록 없음</p>
                    )}
                  </div>
                </div>
              </div>

              {/* Focused Trunk Tilt vs Shoulder & Pelvis */}
              {report && (
                <div className="p-3 rounded-xl bg-amber-950/35 border border-amber-700/60 space-y-2">
                  <p className="text-[12px] font-extrabold text-amber-300">
                    ★ 집중 진단: 어깨·골반은 측정되는데 몸통 기울기가 측정불가인 이유
                  </p>
                  <div className="grid grid-cols-3 gap-1.5 text-center tabular-nums">
                    <div className="p-1.5 rounded-lg bg-[#0E1712]">
                      <p className="text-[10px] text-slate-400">어깨 기울기</p>
                      <p className="font-bold text-emerald-300">{report.trunkReport.shoulderTiltUi}</p>
                    </div>
                    <div className="p-1.5 rounded-lg bg-[#0E1712]">
                      <p className="text-[10px] text-slate-400">골반 기울기</p>
                      <p className="font-bold text-emerald-300">{report.trunkReport.pelvicTiltUi}</p>
                    </div>
                    <div className="p-1.5 rounded-lg bg-[#0E1712]">
                      <p className="text-[10px] text-slate-400">몸통 기울기</p>
                      <p className="font-bold text-rose-300">{report.trunkReport.trunkTiltUi}</p>
                    </div>
                  </div>
                  <p className="font-bold text-amber-200">{report.trunkReport.diagnosisHeadline}</p>
                  <ul className="list-disc pl-4 space-y-0.5 text-slate-200 text-[10.5px]">
                    {report.trunkReport.diagnosisPoints.map((pt, i) => (
                      <li key={i}>{pt}</li>
                    ))}
                  </ul>
                  <div className="text-[10px] text-slate-300 bg-[#0E1712] p-2 rounded-lg tabular-nums">
                    record.frontMetrics 존재: {String(report.trunkReport.hasFrontMetricsInRecord)} |
                    Firestore frontMetrics 존재: {String(report.trunkReport.hasFrontMetricsInFirestore)} |
                    vis(11/12/23/24):{' '}
                    {[
                      report.trunkReport.landmark11Vis,
                      report.trunkReport.landmark12Vis,
                      report.trunkReport.landmark23Vis,
                      report.trunkReport.landmark24Vis,
                    ]
                      .map((v) => (v !== null ? v.toFixed(2) : '없음'))
                      .join(' / ')}
                  </div>
                </div>
              )}

              {/* Quick Categorized Overview of all 11 metrics */}
              {report && (
                <div className="p-3 rounded-xl bg-[#16231C] border border-emerald-900/60 space-y-1.5">
                  <p className="text-[12px] font-extrabold text-emerald-300">
                    전체 11개 항목 원인 분류 요약
                  </p>
                  {report.rows.map((row) => (
                    <div
                      key={row.id}
                      className="p-2 rounded-lg bg-[#0E1712] border border-emerald-900/40 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-slate-100">
                          [{row.view === 'front' ? '정면' : '측면'}] {row.name}
                        </span>
                        <span className="font-extrabold tabular-nums text-emerald-300">
                          {row.uiMetric.valueText} ({row.uiMetric.status})
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-1.5">
                        <span
                          className={`px-1.5 py-0.5 rounded border text-[9.5px] font-bold ${categoryBadgeClass(
                            row.category
                          )}`}
                        >
                          {row.category}
                        </span>
                        <span className="text-[10px] text-slate-400 truncate">
                          함수실행:{row.calcExecuted ? 'O' : 'X'} / 재계산:{row.recomputedRawValue ?? 'null'}
                        </span>
                      </div>
                      <p className="text-[10px] text-slate-300">{row.reasonDetail}</p>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}

          {/* TAB 2: METRICS & CALCULATION TRACE */}
          {activeTab === 'metrics' && report && (
            <div className="space-y-2">
              {report.rows.map((row) => (
                <div
                  key={row.id}
                  className="p-3 rounded-xl bg-[#16231C] border border-emerald-900/60 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[12px] font-extrabold text-emerald-300">
                      [{row.view === 'front' ? '정면' : '측면'}] {row.name}
                    </span>
                    <span
                      className={`px-1.5 py-0.5 rounded border text-[9.5px] font-bold ${categoryBadgeClass(
                        row.category
                      )}`}
                    >
                      {row.category}
                    </span>
                  </div>
                  <p className="text-[10px] text-slate-300">
                    <span className="text-slate-400">필요 관절점:</span>{' '}
                    {row.spec.requiredLandmarkLabels.join(', ')}
                    {row.sideChosen ? ` (${row.sideChosen === 'left' ? '좌측 기준' : '우측 기준'})` : ''}
                    {row.spec.requiredAnatomicalMarkers.length > 0 &&
                      ` | 기준점: ${row.spec.requiredAnatomicalMarkers.join('+')}`}
                  </p>
                  <p className="text-[10px] text-slate-300">
                    <span className="text-slate-400">통과 기준:</span> {row.spec.minVisibilityRule}
                  </p>
                  {row.landmarkVisibilities.length > 0 && (
                    <div className="space-y-1">
                      {row.landmarkVisibilities.map((lv) => (
                        <div
                          key={lv.index}
                          className={`px-2 py-1 rounded text-[9.5px] tabular-nums flex flex-wrap items-center justify-between gap-1 ${
                            lv.passed
                              ? 'bg-emerald-950/70 text-emerald-200 border border-emerald-800/70'
                              : 'bg-rose-950/70 text-rose-200 border border-rose-800/70'
                          }`}
                        >
                          <span className="font-bold">#{lv.index} {lv.label.split(' ')[0]}</span>
                          <span className="text-slate-300">
                            ({lv.x !== null ? lv.x.toFixed(3) : '-'}, {lv.y !== null ? lv.y.toFixed(3) : '-'}, {lv.z !== null ? lv.z.toFixed(2) : '-'})
                          </span>
                          <span>
                            vis:{lv.vis !== null ? lv.vis.toFixed(2) : '없음'} · pres:{lv.presence !== null ? lv.presence.toFixed(2) : '미제공'}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                  <div className="p-2 rounded-lg bg-[#0E1712] text-[10px] space-y-0.5 tabular-nums">
                    <p>
                      각도 계산식: <span className="text-sky-300">{row.spec.formulaText}</span>
                    </p>
                    <p>
                      계산 함수: <span className="text-slate-300">{row.spec.calcFunctionName}</span> |{' '}
                      <span className={row.calcExecuted ? 'text-emerald-300' : 'text-rose-300'}>
                        {row.calcExecuted ? '실행됨' : '미실행(입력 부족)'}
                      </span>{' '}
                      | 결과: {row.recomputedRawValue !== null ? row.recomputedRawValue : 'null'}
                    </p>
                    <p>
                      저장직전: {row.preSaveMetric ? `${row.preSaveMetric.valueText}` : '기록없음'} |{' '}
                      Firebase값: {row.firestoreMetric ? `${row.firestoreMetric.valueText}` : '없음'} |{' '}
                      화면값: <span className="font-bold text-white">{row.uiMetric.valueText} ({row.uiMetric.status})</span>
                    </p>
                    <p>
                      실패 단계: <span className="font-bold text-amber-300">{row.failureStage}</span>
                    </p>
                  </div>
                  <p className="text-[10px] text-amber-200">원인: {row.reasonDetail}</p>
                </div>
              ))}
            </div>
          )}

          {/* TAB 3: ALL 33 MEDIAPIPE LANDMARKS */}
          {activeTab === 'landmarks' && (
            <div className="space-y-2.5">
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setLandmarkSource('record')}
                  className={`py-1.5 rounded-lg text-[10.5px] font-bold ${
                    landmarkSource === 'record'
                      ? 'bg-emerald-600 text-white'
                      : 'bg-[#192820] text-slate-300'
                  }`}
                >
                  선택 기록 관절점
                </button>
                <button
                  type="button"
                  onClick={() => setLandmarkSource('pending')}
                  className={`py-1.5 rounded-lg text-[10.5px] font-bold ${
                    landmarkSource === 'pending'
                      ? 'bg-emerald-600 text-white'
                      : 'bg-[#192820] text-slate-300'
                  }`}
                >
                  현재 촬영(Pending)
                </button>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setLandmarkView('front')}
                  className={`py-1.5 rounded-lg text-[10.5px] font-bold ${
                    landmarkView === 'front'
                      ? 'bg-sky-600 text-white'
                      : 'bg-[#192820] text-slate-300'
                  }`}
                >
                  정면 (Front)
                </button>
                <button
                  type="button"
                  onClick={() => setLandmarkView('side')}
                  className={`py-1.5 rounded-lg text-[10.5px] font-bold ${
                    landmarkView === 'side'
                      ? 'bg-sky-600 text-white'
                      : 'bg-[#192820] text-slate-300'
                  }`}
                >
                  측면 (Side)
                </button>
              </div>

              <div className="p-2 rounded-xl bg-[#16231C] border border-emerald-900/60 flex items-center justify-between">
                <span className="font-bold text-emerald-300">
                  추출 개수: {displayedLandmarks.length} / 33
                </span>
                <span className="text-[10px] text-slate-400">
                  {displayedLandmarks.length === 33
                    ? '33개 전체 추출됨'
                    : '미추출 (구기록 또는 인식실패)'}
                </span>
              </div>

              {displayedLandmarks.length === 0 ? (
                <div className="p-4 rounded-xl bg-[#16231C] text-center text-slate-400">
                  표시할 관절점 데이터가 없습니다. (0/33)
                </div>
              ) : (
                <div className="rounded-xl border border-emerald-900/60 overflow-hidden bg-[#0E1712]">
                  <div className="grid grid-cols-12 px-2 py-1.5 bg-[#192820] text-[9.5px] font-bold text-emerald-300">
                    <span className="col-span-4"># 이름</span>
                    <span className="col-span-4">x / y / z</span>
                    <span className="col-span-2 text-right">vis</span>
                    <span className="col-span-2 text-right">pres</span>
                  </div>
                  <div className="divide-y divide-emerald-950/80">
                    {displayedLandmarks.map((pt, idx) => {
                      const vis = pt.visibility;
                      const lowVis = vis !== undefined && vis !== null && vis < 0.45;
                      return (
                        <div
                          key={idx}
                          className={`grid grid-cols-12 px-2 py-1 text-[9.5px] tabular-nums items-center ${
                            lowVis ? 'bg-rose-950/30 text-rose-200' : 'text-slate-200'
                          }`}
                        >
                          <span className="col-span-4 truncate font-medium">
                            {idx}. {MEDIAPIPE_33_LANDMARK_NAMES[idx]?.split(' ')[0] || ''}
                          </span>
                          <span className="col-span-4 text-[9px] text-slate-300">
                            {pt.x.toFixed(3)}, {pt.y.toFixed(3)},{' '}
                            {pt.z !== undefined && pt.z !== null ? pt.z.toFixed(2) : '-'}
                          </span>
                          <span
                            className={`col-span-2 text-right font-bold ${
                              lowVis ? 'text-rose-400' : 'text-emerald-300'
                            }`}
                          >
                            {vis !== undefined && vis !== null ? vis.toFixed(2) : '-'}
                          </span>
                          <span className="col-span-2 text-right text-sky-300">
                            {pt.presence !== undefined && pt.presence !== null
                              ? pt.presence.toFixed(2)
                              : '미제공'}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 4: FIREBASE 3-STAGE COMPARISON */}
          {activeTab === 'firebase' && (
            <div className="space-y-3">
              {/* Pre-Save */}
              <div className="p-3 rounded-xl bg-[#16231C] border border-emerald-900/60 space-y-1.5">
                <p className="text-[12px] font-extrabold text-emerald-300">
                  ⑤ Firebase 저장 직전 측정값 (Pre-Save Payload)
                </p>
                {saveSnapshot ? (
                  <>
                    <p className="text-[10.5px]">
                      경로: <span className="text-slate-300">{saveSnapshot.path}</span>
                    </p>
                    <p className="text-[10.5px] tabular-nums">
                      상태:{' '}
                      <span
                        className={
                          saveSnapshot.status === 'success'
                            ? 'text-emerald-400 font-bold'
                            : saveSnapshot.status === 'error'
                            ? 'text-rose-400 font-bold'
                            : 'text-amber-300 font-bold'
                        }
                      >
                        {saveSnapshot.status}
                      </span>{' '}
                      | 크기: {(saveSnapshot.payloadBytes / 1024).toFixed(1)} KB
                    </p>
                    {saveSnapshot.errorMessage && (
                      <p className="text-rose-300 text-[10px]">오류: {saveSnapshot.errorMessage}</p>
                    )}
                    <pre className="p-2 rounded-lg bg-[#0A110D] text-[9.5px] text-slate-200 overflow-x-auto max-h-44">
                      {JSON.stringify(
                        {
                          id: saveSnapshot.preSavePayload.id,
                          source: saveSnapshot.preSavePayload.source,
                          schemaVersion: saveSnapshot.preSavePayload.schemaVersion ?? null,
                          analysisVersion: saveSnapshot.preSavePayload.analysisVersion ?? null,
                          criteriaVersion: saveSnapshot.preSavePayload.criteriaVersion,
                          markerSource: saveSnapshot.preSavePayload.markerSource ?? null,
                          cvaDeg: saveSnapshot.preSavePayload.cvaDeg ?? null,
                          fsaDeg: saveSnapshot.preSavePayload.fsaDeg ?? null,
                          measurementMethod: saveSnapshot.preSavePayload.measurementMethod ?? null,
                          validationStatus: saveSnapshot.preSavePayload.validationStatus ?? null,
                          aiConsentAccepted: saveSnapshot.preSavePayload.aiConsentAccepted ?? null,
                          imageDimensions: saveSnapshot.preSavePayload.imageDimensions ?? null,
                          hasFrontImageRef: Boolean(saveSnapshot.preSavePayload.frontImageRef),
                          hasSideImageRef: Boolean(saveSnapshot.preSavePayload.sideImageRef),
                          overallScore: saveSnapshot.preSavePayload.overallScore,
                          overallStatus: saveSnapshot.preSavePayload.overallStatus,
                          frontLandmarksCount: Array.isArray(saveSnapshot.preSavePayload.frontLandmarks)
                            ? saveSnapshot.preSavePayload.frontLandmarks.length
                            : 0,
                          sideLandmarksCount: Array.isArray(saveSnapshot.preSavePayload.sideLandmarks)
                            ? saveSnapshot.preSavePayload.sideLandmarks.length
                            : 0,
                          anatomicalMarkers: saveSnapshot.preSavePayload.anatomicalMarkers ?? null,
                          aiEstimatedMarkers: saveSnapshot.preSavePayload.aiEstimatedMarkers ?? null,
                          frontMetrics: saveSnapshot.preSavePayload.frontMetrics ?? null,
                          sideMetrics: saveSnapshot.preSavePayload.sideMetrics ?? null,
                        },
                        null,
                        2
                      )}
                    </pre>
                  </>
                ) : (
                  <p className="text-[10.5px] text-slate-400">
                    현재 세션에서 이 기록을 새로 저장한 이력이 없습니다. (기존 DB 기록이거나 새로고침 후 조회)
                  </p>
                )}

                {markerUpdateSnapshot && (
                  <div className="pt-1.5 border-t border-emerald-900/50 text-[10px]">
                    <p className="font-bold text-sky-300">
                      최근 기준점(CVA/FSA) 업데이트 상태: {markerUpdateSnapshot.status}
                    </p>
                    {markerUpdateSnapshot.errorMessage && (
                      <p className="text-rose-300">{markerUpdateSnapshot.errorMessage}</p>
                    )}
                  </div>
                )}
              </div>

              {/* Firestore Server Raw Doc */}
              <div className="p-3 rounded-xl bg-[#16231C] border border-emerald-900/60 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[12px] font-extrabold text-emerald-300 flex items-center gap-1">
                    <Database className="w-3.5 h-3.5" />
                    <span>⑥ Firebase 실제 저장값 (Server Read)</span>
                  </p>
                  {firebaseUser && selectedRecord && (
                    <button
                      type="button"
                      disabled={fetchingFs}
                      onClick={() => void loadFirestoreRaw(selectedRecord.id)}
                      className="px-2 py-1 rounded-lg bg-emerald-800/70 text-[10px] font-bold text-emerald-100 flex items-center gap-1"
                    >
                      <RefreshCw className={`w-3 h-3 ${fetchingFs ? 'animate-spin' : ''}`} />
                      <span>새로고침</span>
                    </button>
                  )}
                </div>

                {!firebaseUser ? (
                  <p className="text-amber-300 text-[10.5px]">
                    Firebase 로그인 상태가 아니어서 서버 문서를 직접 조회할 수 없습니다.
                  </p>
                ) : firestoreRaw ? (
                  <>
                    <p className="text-[10.5px]">
                      경로: {firestoreRaw.path} | 존재: {String(firestoreRaw.exists)} | 캐시:{' '}
                      {String(firestoreRaw.fromCache)}
                    </p>
                    {firestoreRaw.readError && (
                      <p className="text-rose-300 text-[10px]">조회 오류: {firestoreRaw.readError}</p>
                    )}
                    {firestoreRaw.rawData && (
                      <pre className="p-2 rounded-lg bg-[#0A110D] text-[9.5px] text-slate-200 overflow-x-auto max-h-56">
                        {JSON.stringify(
                          {
                            keys: Object.keys(firestoreRaw.rawData),
                            source: firestoreRaw.rawData.source,
                            schemaVersion: firestoreRaw.rawData.schemaVersion ?? null,
                            analysisVersion: firestoreRaw.rawData.analysisVersion ?? null,
                            criteriaVersion: firestoreRaw.rawData.criteriaVersion ?? null,
                            markerSource: firestoreRaw.rawData.markerSource ?? null,
                            cvaDeg: firestoreRaw.rawData.cvaDeg ?? null,
                            fsaDeg: firestoreRaw.rawData.fsaDeg ?? null,
                            measurementMethod: firestoreRaw.rawData.measurementMethod ?? null,
                            validationStatus: firestoreRaw.rawData.validationStatus ?? null,
                            aiConsentAccepted: firestoreRaw.rawData.aiConsentAccepted ?? null,
                            imageDimensions: firestoreRaw.rawData.imageDimensions ?? null,
                            hasFrontImageRef: Boolean(firestoreRaw.rawData.frontImageRef),
                            hasSideImageRef: Boolean(firestoreRaw.rawData.sideImageRef),
                            overallScore: firestoreRaw.rawData.overallScore ?? null,
                            overallStatus: firestoreRaw.rawData.overallStatus,
                            frontLandmarksCount: Array.isArray(firestoreRaw.rawData.frontLandmarks)
                              ? firestoreRaw.rawData.frontLandmarks.length
                              : 0,
                            sideLandmarksCount: Array.isArray(firestoreRaw.rawData.sideLandmarks)
                              ? firestoreRaw.rawData.sideLandmarks.length
                              : 0,
                            anatomicalMarkers: firestoreRaw.rawData.anatomicalMarkers ?? null,
                            aiEstimatedMarkers: firestoreRaw.rawData.aiEstimatedMarkers ?? null,
                            frontMetrics: firestoreRaw.rawData.frontMetrics ?? null,
                            sideMetrics: firestoreRaw.rawData.sideMetrics ?? null,
                            legacyItems: firestoreRaw.rawData.items ?? null,
                          },
                          null,
                          2
                        )}
                      </pre>
                    )}
                  </>
                ) : (
                  <p className="text-slate-400">조회 중이거나 기록이 선택되지 않았습니다.</p>
                )}
              </div>

              {/* UI Resolved Final Values */}
              {report && (
                <div className="p-3 rounded-xl bg-[#16231C] border border-emerald-900/60 space-y-1.5">
                  <p className="text-[12px] font-extrabold text-emerald-300">
                    ⑦ 화면에서 불러온 최종 측정값 (UI Resolved)
                  </p>
                  <div className="rounded-lg bg-[#0A110D] divide-y divide-emerald-950/70">
                    {report.rows.map((r) => (
                      <div key={r.id} className="px-2 py-1.5 flex items-center justify-between gap-2">
                        <span className="text-slate-200 font-semibold">{r.name}</span>
                        <span className="tabular-nums font-bold text-emerald-300">
                          {r.uiMetric.valueText} · {r.uiMetric.status} ({r.uiMetric.method})
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
