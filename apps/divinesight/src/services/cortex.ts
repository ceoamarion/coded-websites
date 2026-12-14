export type StreamType = 'pow' | 'met' | 'eeg' | 'dev' | 'eq' | 'mot' | 'com' | 'fac' | 'sys';
export interface StreamData { stream: string; data: Record<string, unknown>; time?: number; }
