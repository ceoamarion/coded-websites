"use client";
import type { StreamData, StreamType } from '@/services/cortex';
// This review build cannot connect to a device or external service.
export function useCortex() { return { streamData: null as StreamData | null, sessionActive: false,
 startStreaming: async (_streams: StreamType[]) => { throw new Error('Live acquisition is unavailable in this simulated review.'); },
 stopStreaming: async (_streams: StreamType[]) => {} }; }
