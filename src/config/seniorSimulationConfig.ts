export const SENIOR_SIMULATION_CONFIG = {
  targetAge: 70 as const,
  scenarioVersion: 'senior-70-v2',
  maxUploadDataUrlLength: 115_000,
  maxUploadFileBytes: 10 * 1024 * 1024,
} as const;

export type SeniorImageSourceMode = 'cached' | 'openai' | 'demo' | 'fallback';

export type SeniorUiState = 'idle' | 'ready' | 'missing';
