/**
 * 개발 중 자세 분석 진단 기능('분석 오류 확인') 활성화 여부.
 * 실제 서비스 배포 시 환경변수 VITE_ENABLE_POSTURE_DEBUG=false 로 설정하거나
 * 아래 값을 false 로 변경해 일반 사용자 화면에서 완전히 비활성화할 수 있습니다.
 */
export const ENABLE_POSTURE_DEBUG_DIAGNOSTICS =
  (import.meta as { env?: Record<string, string | undefined> }).env?.VITE_ENABLE_POSTURE_DEBUG !==
  'false';
