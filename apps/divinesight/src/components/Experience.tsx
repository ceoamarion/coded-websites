"use client";

/**
 * Experience Component - Refactored for Stability
 * 
 * Uses Zustand session store as SINGLE SOURCE OF TRUTH.
 * All UI components are ALWAYS MOUNTED to prevent flicker.
 * Correct field mapping for EEG Quality, Battery, Signal.
 * 
 * Key Changes:
 * - Removed duplicate local state
 * - Integrated useSessionStore for centralized data
 * - StablePOWBar and StableEmotionPanel are always mounted
 * - Connection state uses hysteresis to prevent flapping
 * - EMA smoothing on band power and emotions
 */

import { useEffect, useRef, useCallback, useState } from 'react';
import { useCortex } from '@/context/CortexContext';
import { useEEGStream, type POWData } from '@/hooks/useEEGStream';
import { useEEGQuality } from '@/hooks/useEEGQuality';
import { useInference } from '@/hooks/useInference';
import { useEmotionInference, type EmotionResult } from '@/hooks/useEmotionInference';
import type { StreamType } from '@/services/cortex';
import {
    useStateMachine,
    StateMachineOutput,
    DisplayState,
    ChallengerDisplay,
    STATE_TIER_TIMING,
} from '@/hooks/useStateMachine';

// Zustand session store - SINGLE SOURCE OF TRUTH
import { useSessionStore } from '@/stores/sessionStore';

// Stable components that are ALWAYS MOUNTED
import { StablePOWBar } from './StablePOWBar';
import { StableEmotionPanel } from './StableEmotionPanel';
import { EEGStatusBadge } from './EEGStatusBadge';

// Other components
import { DebugOverlay } from './DebugOverlay';
import { ConnectionDebugOverlay } from './ConnectionDebugOverlay';
import { StatePopover } from './StatePopover';
import { EmotionOverlay, FrequencyReference } from './EmotionOverlay';
import { SessionSummaryModal } from './SessionSummaryModal';
import { QualityBadge } from './QualityBadge';
import { getStateInfo } from '@/data/stateInfo';
import { DEMO_SCENES, DEMO_SCENE_SECONDS, sampleDemoTour } from '@/data/demoTour';
import {
    SessionCollector,
    SessionRecord,
    createSessionCollector,
    addStateSample,
    addEmotionSample,
    addBandPowerSample,
    addEEGQualitySample,
    finalizeSession,
} from '@/data/sessionStorage';
import styles from './Experience.module.css';

// ================================
// MAIN EXPERIENCE COMPONENT
// ================================

export interface ExperienceSnapshot {
    currentState: DisplayState;
    emotion: EmotionResult;
    bandPowers: POWData;
    isConnected: boolean;
    isDemo: boolean;
}

export default function Experience({ isVisible = true, onSnapshot, onViewRecords }: {
    isVisible?: boolean;
    onSnapshot?: (snapshot: ExperienceSnapshot) => void;
    onViewRecords?: () => void;
}) {
    const { streamData, sessionActive, startStreaming, stopStreaming } = useCortex();

    // UI state (NOT data state - that's in Zustand store)
    const [isRunning, setIsRunning] = useState(false);
    const [startError, setStartError] = useState<string | null>(null);
    const [isDemo, setIsDemo] = useState(false);
    const [isSleepMode, setIsSleepMode] = useState(false);
    const [showEmotions, setShowEmotions] = useState(true);
    const [showDebug, setShowDebug] = useState(false);
    const [showConnectionDebug, setShowConnectionDebug] = useState(false);
    const [showSummary, setShowSummary] = useState(false);
    const [sessionRecord, setSessionRecord] = useState<SessionRecord | null>(null);
    const [emotionPanelCollapsed, setEmotionPanelCollapsed] = useState(false);

    // Session collector for recording data
    const sessionCollectorRef = useRef<SessionCollector | null>(null);

    const canvasRef = useRef<HTMLCanvasElement>(null);
    const demoIntervalRef = useRef<NodeJS.Timeout | null>(null);
    const demoTimeRef = useRef(0);
    const [demoAuto, setDemoAuto] = useState(true);
    const [demoScene, setDemoScene] = useState({ index: 0, secondsRemaining: DEMO_SCENE_SECONDS });

    const [simulatedStreamData, setSimulatedStreamData] = useState<{
        data: Record<string, unknown> | null;
        stream: string;
    } | null>(null);

    const activeStreamData = isRunning ? (isDemo ? simulatedStreamData : streamData) : null;

    // ZUSTAND STORE - Get data and actions (use stable function references)
    const setStoreSessionActive = useSessionStore(s => s.setSessionActive);
    const setStoreDemoMode = useSessionStore(s => s.setDemoMode);
    const receiveStreamPacket = useSessionStore(s => s.receiveStreamPacket);
    const updateEmotions = useSessionStore(s => s.updateEmotions);
    const updateBandPower = useSessionStore(s => s.updateBandPower);
    const resetSession = useSessionStore(s => s.resetSession);
    const storeTick = useSessionStore(s => s.tick);

    // Get state for ConnectionDebugOverlay (read-only)
    const sessionStoreState = useSessionStore();

    // LAYER A: Raw Stream (still needed for state machine)
    const { latestPOW, latestMET } = useEEGStream(activeStreamData);

    // LAYER A.1: EEG Quality (for QualityBadge popover details)
    const { quality: eegQuality } = useEEGQuality(
        activeStreamData,
        sessionActive || isDemo
    );

    // LAYER B: Inference (6.7Hz)
    const { candidates } = useInference(latestPOW, latestMET, isSleepMode);

    // LAYER C: Emotion Inference (5Hz)
    const emotionResult = useEmotionInference(latestPOW, latestMET);

    // LAYER D: STATE MACHINE
    const { output: stateMachine, debug, reset: resetStateMachine } = useStateMachine(candidates, emotionResult, isRunning);
    const modelRef = useRef(stateMachine);
    modelRef.current = stateMachine;
    const snapshotRef = useRef<ExperienceSnapshot>(null!);
    snapshotRef.current = { currentState: stateMachine.currentState, emotion: emotionResult, bandPowers: latestPOW, isConnected: isRunning && (isDemo || sessionActive), isDemo };
    // Publish on a bounded timer, not on every render (the state output is a fresh object).
    useEffect(() => {
        if (!onSnapshot) return;
        const publish = () => onSnapshot(snapshotRef.current);
        publish();
        const timer = setInterval(publish, 250);
        return () => clearInterval(timer);
    }, [onSnapshot]);

    // ================================
    // SYNC TO ZUSTAND STORE
    // ================================

    // Sync stream data to store
    useEffect(() => {
        if (activeStreamData?.data && activeStreamData.stream) {
            receiveStreamPacket(activeStreamData.stream, activeStreamData.data[activeStreamData.stream] ?? activeStreamData.data);
        }
    }, [activeStreamData, receiveStreamPacket]);

    useEffect(() => {
        if (isRunning) updateBandPower(latestPOW);
    }, [isRunning, latestPOW, updateBandPower]);

    // Sync session active state
    useEffect(() => {
        setStoreSessionActive(isRunning);
    }, [isRunning, setStoreSessionActive]);

    // Sync demo mode to store
    useEffect(() => {
        setStoreDemoMode(isDemo);
        return () => { setStoreDemoMode(false); };
    }, [isDemo, setStoreDemoMode]);

    // Sync emotions to store
    useEffect(() => {
        if (isRunning && emotionResult.axes && emotionResult.topEmotions) {
            updateEmotions(
                emotionResult.axes,
                emotionResult.topEmotions.map(e => ({ name: e.label, score: e.confidence }))
            );
        }
    }, [isRunning, emotionResult, updateEmotions]);

    // NOTE: Mind state is NOT synced to Zustand store to avoid infinite loops.
    // The state machine (useStateMachine) is the source of truth for mind state.
    // Use stateMachine.currentState and stateMachine.challenger directly in UI.

    // Store tick loop (runs every 500ms for stale detection)
    useEffect(() => {
        if (!isRunning) return;
        const interval = setInterval(() => {
            storeTick();
        }, 500);
        return () => clearInterval(interval);
    }, [isRunning, storeTick]);

    // ================================
    // KEYBOARD SHORTCUTS
    // ================================

    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            const target = e.target as HTMLElement;
            if (!isVisible || target.matches('input, textarea, select') || target.isContentEditable) return;
            if (e.key === 'd' || e.key === 'D') {
                setShowDebug(prev => !prev);
            }
            if (e.key === 'c' || e.key === 'C') {
                setShowConnectionDebug(prev => !prev);
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [isVisible]);

    // ================================
    // DEMO MODE SIMULATION
    // ================================

    useEffect(() => {
        if (!isDemo) {
            if (demoIntervalRef.current) {
                clearInterval(demoIntervalRef.current);
                demoIntervalRef.current = null;
            }
            return;
        }

        if (demoIntervalRef.current) return;

        // Feed synthetic scenarios through the same inference and transition path.
        // Live EEG scoring and its stability thresholds are unchanged.
        demoIntervalRef.current = setInterval(() => {
            if (demoAuto) demoTimeRef.current += 0.15;
            const scene = sampleDemoTour(demoTimeRef.current);
            setDemoScene({ index: scene.index, secondsRemaining: scene.secondsRemaining });
            setSimulatedStreamData({ data: { pow: scene.pow }, stream: 'pow' });
        }, 150);

        return () => {
            if (demoIntervalRef.current) {
                clearInterval(demoIntervalRef.current);
                demoIntervalRef.current = null;
            }
        };
    }, [isDemo, demoAuto]);

    // ================================
    // CANVAS ANIMATION
    // ================================

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas || !isVisible) return;

        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        let animationId: number;
        const particles: Particle[] = [];

        const resizeCanvas = () => {
            canvas.width = canvas.offsetWidth * window.devicePixelRatio;
            canvas.height = canvas.offsetHeight * window.devicePixelRatio;
            ctx.scale(window.devicePixelRatio, window.devicePixelRatio);
        };
        resizeCanvas();
        window.addEventListener('resize', resizeCanvas);

        for (let i = 0; i < 50; i++) {
            particles.push(new Particle(canvas.offsetWidth, canvas.offsetHeight));
        }

        const animate = () => {
            const w = canvas.offsetWidth;
            const h = canvas.offsetHeight;

            ctx.clearRect(0, 0, w, h);

            const color = modelRef.current.currentState.color;
            const confidence = modelRef.current.currentState.confidence / 100;
            const tier = modelRef.current.currentState.tier;
            const transitionStatus = tier === 'locked' ? 'STABILIZING' :
                tier === 'confirmed' ? 'TRANSITION' : 'HOLDING';

            drawBackground(ctx, w, h, color, confidence);
            drawWaves(ctx, w, h, color, confidence, transitionStatus);

            particles.forEach(p => {
                p.update(modelRef.current, w, h);
                p.draw(ctx, modelRef.current);
            });

            if (confidence > 0.35) {
                drawConnections(ctx, particles, modelRef.current);
            }

            drawCenterOrb(ctx, w / 2, h / 2, modelRef.current);

            animationId = requestAnimationFrame(animate);
        };

        animate();

        return () => {
            window.removeEventListener('resize', resizeCanvas);
            cancelAnimationFrame(animationId);
        };
    }, [isVisible]);

    // ================================
    // SESSION RECORDING
    // ================================

    useEffect(() => {
        if (!isRunning || !sessionCollectorRef.current) return;

        addStateSample(
            sessionCollectorRef.current,
            stateMachine.currentState.id,
            stateMachine.currentState.confidence,
            stateMachine.currentState.tier as 'candidate' | 'confirmed' | 'locked'
        );

        addEmotionSample(
            sessionCollectorRef.current,
            emotionResult.axes.valence,
            emotionResult.axes.arousal,
            emotionResult.axes.control,
            emotionResult.topEmotions
        );

        addBandPowerSample(
            sessionCollectorRef.current,
            latestPOW.theta,
            latestPOW.alpha,
            latestPOW.betaL,
            latestPOW.betaH,
            latestPOW.gamma
        );

        if (eegQuality.available) {
            const badSensorNames = eegQuality.perSensor
                ? Object.values(eegQuality.perSensor)
                    .filter(s => s.rawValue <= 1)
                    .map(s => s.name)
                : [];
            addEEGQualitySample(
                sessionCollectorRef.current,
                eegQuality.eegQualityPercent,
                eegQuality.badSensorsCount,
                badSensorNames
            );
        }
    }, [isRunning, stateMachine, emotionResult, latestPOW, eegQuality]);

    // ================================
    // HANDLERS
    // ================================

    const handleStart = useCallback(async () => {
        setStartError(null);
        resetStateMachine();
        if (sessionActive) {
            try {
                const streams: StreamType[] = ['pow', 'met', 'dev'];
                await startStreaming(streams);
                setIsRunning(true);
                setIsDemo(false);
            } catch (error) {
                setStartError(error instanceof Error ? error.message : 'Live stream could not start.');
                return;
            }
        } else {
            setIsDemo(true);
            setIsRunning(true);
            demoTimeRef.current = 0;
            setDemoAuto(true);
            setDemoScene({ index: 0, secondsRemaining: DEMO_SCENE_SECONDS });
            setIsSleepMode(false);
        }
        sessionCollectorRef.current = createSessionCollector();
    }, [sessionActive, startStreaming, resetStateMachine]);

    const handleStop = useCallback(async () => {
        if (!isDemo && isRunning) {
            try {
                const streams: StreamType[] = ['pow', 'met', 'dev'];
                await stopStreaming(streams);
            } catch {
                // Ignore stop errors
            }
        }

        if (sessionCollectorRef.current) {
            const record = finalizeSession(sessionCollectorRef.current);
            setSessionRecord(isDemo ? { ...record, participantLabel: 'SIMULATED DEMO', algorithmTag: 'simulated-demo' } : record);
            setShowSummary(true);
        }

        setIsRunning(false);
        setIsDemo(false);
        setSimulatedStreamData(null);

        // Reset store
        resetSession();
    }, [isDemo, isRunning, stopStreaming, resetSession]);

    // ================================
    // RENDER
    // ================================

    return (
        <div className={styles.container}>
            <canvas ref={canvasRef} className={styles.canvas} />

            {/* STABLE POW BAR - ALWAYS MOUNTED (from Zustand store) */}
            <StablePOWBar />

            <div className={styles.overlay}>
                {/* Top controls */}
                <div className={styles.topBar}>
                    <h2 className={styles.title}>DivineSight Experience</h2>
                    {!isRunning ? (
                        <button onClick={handleStart} className={styles.startBtn}>
                            {sessionActive ? '🧠 Start Analysis' : '✨ Demo Mode'}
                        </button>
                    ) : (
                        <div className={styles.controlsGroup}>
                            {/* EEG Status Badge - shows correct EEG/Battery/Signal from store */}
                            <EEGStatusBadge />

                            {/* Quality Badge with detailed popover */}
                            {!isDemo && <QualityBadge quality={eegQuality} />}

                            <button
                                onClick={() => setIsSleepMode(!isSleepMode)}
                                className={`${styles.sleepToggle} ${isSleepMode ? styles.sleepActive : ''}`}
                                title={isSleepMode ? 'Sleep mode enabled' : 'Awake mode'}
                            >
                                {isSleepMode ? '🌙 Sleep' : '☀️ Awake'}
                            </button>
                            <button onClick={handleStop} className={styles.stopBtn}>
                                ⏹ Stop
                            </button>
                            <button
                                onClick={() => setShowEmotions(!showEmotions)}
                                className={`${styles.emotionToggle} ${showEmotions ? styles.emotionActive : ''}`}
                                title={showEmotions ? 'Hide emotion overlay' : 'Show emotion overlay'}
                            >
                                {showEmotions ? '💭' : '◯'}
                            </button>
                        </div>
                    )}
                </div>

                {isDemo && isRunning && <div className={styles.demoTour}>
                    <div>
                        <strong>Demo tour · {demoScene.index + 1}/{DEMO_SCENES.length}: {DEMO_SCENES[demoScene.index].name}</strong>
                        <span>Scripted input · {demoAuto ? `next scene in ${demoScene.secondsRemaining}s` : 'holding this scene'} · transitions settle naturally</span>
                    </div>
                    <button onClick={() => setDemoAuto(value => !value)}>{demoAuto ? 'Hold scene' : 'Resume tour'}</button>
                    <button onClick={() => {
                        demoTimeRef.current = (Math.floor(demoTimeRef.current / DEMO_SCENE_SECONDS) + 1) * DEMO_SCENE_SECONDS + 2;
                    }}>Next scene →</button>
                </div>}

                {startError && <p role="alert" style={{ color: '#fca5a5', pointerEvents: 'auto' }}>{startError}</p>}
                {/* 3-Part Layout */}
                {isRunning && (
                    <StateMachineOrbArea model={stateMachine} />
                )}

                {!isRunning && (
                    <div className={styles.legend}>
                        <p>Explore how generated signal patterns change the visual experience</p>
                        <ul>
                            <li>Watch state labels settle as the simulated pattern changes</li>
                            <li>Hover over a state to read its description</li>
                            <li>Use Hold scene or Next scene to explore at your own pace</li>
                            <li>All input in this review is synthetic</li>
                        </ul>
                    </div>
                )}
            </div>

            {/* STABLE EMOTION PANEL - ALWAYS MOUNTED (from Zustand store) */}
            <StableEmotionPanel
                collapsed={emotionPanelCollapsed || !showEmotions || !isRunning}
                onToggle={() => { setShowEmotions(true); setEmotionPanelCollapsed(prev => !prev); }}
            />

            {/* Emotion Overlay - existing component for visual feedback */}
            <EmotionOverlay
                emotion={emotionResult}
                isVisible={isRunning && showEmotions}
                bandPowers={latestPOW}
            />

            {/* Frequency Reference */}
            {isRunning && <FrequencyReference />}

            {/* Debug Overlay - Press D to toggle */}
            <DebugOverlay debug={debug} visible={showDebug && isVisible} />

            {/* Connection Debug Overlay - Press C to toggle */}
            <ConnectionDebugOverlay
                connection={{
                    state: sessionStoreState.connectionState,
                    label: sessionStoreState.connectionLabel,
                    lastPacketAgeMs: sessionStoreState.lastPacketAt ? Date.now() - sessionStoreState.lastPacketAt : -1,
                    lastPacketAt: sessionStoreState.lastPacketAt,
                    isReceivingData: sessionStoreState.connectionState === 'connected',
                    packetRate: sessionStoreState.packetRate,
                    reconnectAttempts: 0,
                }}
                dataStore={{
                    bandPower: {
                        ...sessionStoreState.bandPower,
                        isStale: sessionStoreState.bandPowerStale,
                        lastUpdatedAt: sessionStoreState.bandPowerLastUpdate,
                        dominantBand: sessionStoreState.dominantBand,
                        dominantBandStable: sessionStoreState.dominantBand,
                    },
                    rawBandPower: sessionStoreState.rawBandPower,
                    metrics: {
                        stress: 0,
                        relaxation: 0,
                        engagement: 0,
                        focus: 0,
                        excitement: 0,
                        interest: 0,
                        isStale: sessionStoreState.emotionsStale,
                        lastUpdatedAt: sessionStoreState.emotionsLastUpdate,
                    },
                    quality: {
                        eegQualityPercent: sessionStoreState.device.eegQuality,
                        badSensorsCount: sessionStoreState.badSensorCount,
                        goodSensorsCount: sessionStoreState.goodSensorCount,
                        totalSensors: 14,
                        isStale: false,
                        lastUpdatedAt: Date.now(),
                        source: sessionStoreState.device.eegQuality !== null ? 'stream' : 'unavailable',
                    },
                    isDataStale: sessionStoreState.bandPowerStale || sessionStoreState.emotionsStale,
                    lastAnyUpdateAt: Math.max(sessionStoreState.bandPowerLastUpdate, sessionStoreState.emotionsLastUpdate),
                }}
                eegQualityRaw={eegQuality}
                isVisible={showConnectionDebug && isVisible}
                onToggle={() => setShowConnectionDebug(prev => !prev)}
            />

            {/* Session Summary Modal */}
            {showSummary && sessionRecord && (
                <SessionSummaryModal
                    record={sessionRecord}
                    onSave={() => {
                        setShowSummary(false);
                        setSessionRecord(null);
                        sessionCollectorRef.current = null;
                    }}
                    onDiscard={() => {
                        setShowSummary(false);
                        setSessionRecord(null);
                        sessionCollectorRef.current = null;
                    }}
                    onViewRecords={() => {
                        setShowSummary(false);
                        onViewRecords?.();
                    }}
                />
            )}
        </div>
    );
}

// ================================
// STATE MACHINE ORB AREA
// ================================

interface StateMachineOrbAreaProps {
    model: StateMachineOutput;
}

function StateMachineOrbArea({ model }: StateMachineOrbAreaProps) {
    const { currentState, challenger } = model;

    return (
        <div className={styles.orbArea}>
            {/* LEFT: Current State */}
            <div className={styles.leftCard}>
                <SMCurrentStateCard state={currentState} />
            </div>

            {/* CENTER */}
            <div className={styles.centerArea}>
                <SMTransitionBadge state={currentState} />
                <div className={styles.orbPlaceholder} />
                <div className={styles.dominantBands}>
                    {currentState.dominantBands.map((band: string) => (
                        <span key={band} className={styles.bandTag}>{band}</span>
                    ))}
                </div>
            </div>

            {/* RIGHT: Challenger */}
            <div className={styles.rightCard}>
                <SMChallengerCard challenger={challenger} />
            </div>
        </div>
    );
}

// ================================
// STATE MACHINE CURRENT STATE CARD
// ================================

interface SMCurrentStateCardProps {
    state: DisplayState;
}

function SMCurrentStateCard({ state }: SMCurrentStateCardProps) {
    const info = getStateInfo(state.id);
    const tierProgress = getTierProgress(state.tier, state.durationMs);
    const { color, progressColor } = getTierStyles(state.tier);

    return (
        <StatePopover stateInfo={info} confidence={state.confidence}
            lockedSince={state.lockedDurationMs > 0 ? Date.now() - state.lockedDurationMs : undefined}
            status={state.tier === 'locked' ? 'locked' : 'candidate'}>
        <div className={styles.stateCard} style={{ borderColor: state.color }}>
                <div className={styles.stateCardHeader}>
                    <span className={styles.stateCardEmoji}>🧠</span>
                    <div className={styles.stateCardInfo}>
                        <span className={styles.stateCardName}>{info.name}</span>
                        <span className={styles.stateCardDesc} style={{ color: state.color }}>
                            {state.confidence.toFixed(0)}% confidence
                        </span>
                    </div>
                </div>

            {/* Circular progress ring */}
            <div className={styles.confidenceRing}>
                <svg viewBox="0 0 36 36" className={styles.ringCircle}>
                    <circle className={styles.ringBg} cx="18" cy="18" r="15.9" />
                    <circle
                        className={styles.ringFill}
                        cx="18" cy="18" r="15.9"
                        style={{
                            stroke: state.color,
                            strokeDasharray: `${state.confidence}, 100`
                        }}
                    />
                </svg>
                <span className={styles.ringValue}>{state.confidence.toFixed(0)}</span>
            </div>

            {/* Tier badge */}
            <div className={styles.lockedBadge} style={{ background: color, color: progressColor }}>
                {state.tier === 'locked' ? '🔒 LOCKED' :
                    state.tier === 'confirmed' ? '✓ CONFIRMED' : state.tier === 'candidate' ? '○ CANDIDATE' : '◌ DETECTED'}
            </div>

            {/* Duration (only source of time) */}
            <div className={styles.durationBox}>
                <span className={styles.durationValue}>
                    {formatDuration(state.durationMs)}
                </span>
                <span className={styles.durationLabel}>in state</span>
            </div>

            {/* Tier progress bar */}
            <div className={styles.tierProgress}>
                <div className={styles.tierProgressBar}>
                    <div
                        className={styles.tierProgressFill}
                        style={{ width: `${tierProgress * 100}%`, background: progressColor }}
                    />
                </div>
                <span className={styles.tierProgressLabel}>
                    {getNextTierLabel(state.tier, state.durationMs)}
                </span>
            </div>
        </div>
        </StatePopover>
    );
}

// ================================
// STATE MACHINE TRANSITION BADGE
// ================================

function SMTransitionBadge({ state }: { state: DisplayState }) {
    const { icon, label, color } = getStatusBadge(state.tier, state.durationMs);

    return (
        <div className={styles.transitionBadge} style={{ background: color }}>
            <span className={styles.badgeEmoji}>{icon}</span>
            <span className={styles.badgeLabel}>{label}</span>
        </div>
    );
}

// ================================
// STATE MACHINE CHALLENGER CARD
// ================================

interface SMChallengerCardProps {
    challenger: ChallengerDisplay | null;
}

function SMChallengerCard({ challenger }: SMChallengerCardProps) {
    if (!challenger) {
        return (
            <div className={styles.stateCard + ' ' + styles.noChallenger}>
                <div className={styles.noChallengerContent}>
                    <span className={styles.noChallengerIcon}>—</span>
                    <span className={styles.noChallengerText}>No challenger</span>
                    <span className={styles.challengerHint}>
                        Another state will appear here when competing for dominance
                    </span>
                </div>
            </div>
        );
    }

    const info = getStateInfo(challenger.id);

    return (
        <StatePopover stateInfo={info} confidence={challenger.confidence} status="challenger">
        <div
            className={styles.stateCard}
            style={{ borderColor: challenger.color, opacity: 0.85 }}
        >
                <div className={styles.stateCardHeader}>
                    <span className={styles.stateCardEmoji}>🧠</span>
                    <div className={styles.stateCardInfo}>
                        <span className={styles.stateCardName}>{info.name}</span>
                        <span className={styles.stateCardDesc} style={{ color: challenger.color }}>
                            Challenger
                        </span>
                    </div>
                </div>

            <div className={styles.confidenceRing}>
                <svg viewBox="0 0 36 36" className={styles.ringCircle}>
                    <circle className={styles.ringBg} cx="18" cy="18" r="15.9" />
                    <circle
                        className={styles.ringFill}
                        cx="18" cy="18" r="15.9"
                        style={{
                            stroke: challenger.color,
                            strokeDasharray: `${challenger.confidence}, 100`
                        }}
                    />
                </svg>
                <span className={styles.ringValue}>{challenger.confidence.toFixed(0)}</span>
            </div>

            <div className={styles.challengerConfidence}>
                <span>{challenger.confidence.toFixed(0)}% confidence</span>
            </div>

            <div className={styles.challengerGap}>
                Lead: {(challenger.leadDurationMs / 1000).toFixed(1)}s
            </div>

            {challenger.isCandidate && (
                <div className={styles.contendingBadge}>
                    ⚡ Candidate
                </div>
            )}
        </div>
        </StatePopover>
    );
}

// ================================
// HELPER FUNCTIONS
// ================================

function formatDuration(ms: number): string {
    const seconds = Math.floor(ms / 1000);
    if (seconds < 60) return `${seconds}s`;
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}m ${secs}s`;
}

function getTierProgress(tier: string, durationMs: number): number {
    const { candidate, confirmed, locked } = STATE_TIER_TIMING;
    const progress = tier === 'locked' ? 1 : tier === 'confirmed'
        ? (durationMs - confirmed) / (locked - confirmed)
        : tier === 'candidate' ? (durationMs - candidate) / (confirmed - candidate)
        : durationMs / candidate;
    return Math.max(0, Math.min(1, progress));
}

function getTierStyles(tier: string): { color: string; progressColor: string } {
    switch (tier) {
        case 'locked':
            return { color: 'rgba(34, 197, 94, 0.25)', progressColor: '#22c55e' };
        case 'confirmed':
            return { color: 'rgba(234, 179, 8, 0.25)', progressColor: '#eab308' };
        default:
            return { color: 'rgba(255, 255, 255, 0.1)', progressColor: '#888' };
    }
}

function getNextTierLabel(tier: string, durationMs: number): string {
    if (tier === 'locked') return '🔒 Fully Locked';
    const target = tier === 'confirmed' ? STATE_TIER_TIMING.locked
        : tier === 'candidate' ? STATE_TIER_TIMING.confirmed : STATE_TIER_TIMING.candidate;
    const label = tier === 'confirmed' ? 'Locked' : tier === 'candidate' ? 'Confirmed' : 'Candidate';
    const remaining = Math.max(0, Math.ceil((target - durationMs) / 1000));
    return remaining > 0 ? `${label} in ${remaining}s` : 'Waiting for stable signal';
}

function getStatusBadge(tier: string, durationMs: number): { icon: string; label: string; color: string } {
    if (tier === 'locked') {
        return { icon: '🔒', label: 'STABLE', color: 'rgba(34, 197, 94, 0.3)' };
    }
    if (tier === 'confirmed') {
        return { icon: '✓', label: 'CONFIRMING', color: 'rgba(234, 179, 8, 0.3)' };
    }
    if (durationMs > 3000) {
        return { icon: '○', label: 'DETECTING', color: 'rgba(255, 255, 255, 0.15)' };
    }
    return { icon: '◌', label: 'SENSING', color: 'rgba(255, 255, 255, 0.1)' };
}

// ================================
// CANVAS DRAWING FUNCTIONS
// ================================

function hexToHSL(hex: string): { h: number; s: number; l: number } {
    const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
    if (!result) return { h: 220, s: 50, l: 20 };

    const r = parseInt(result[1], 16) / 255;
    const g = parseInt(result[2], 16) / 255;
    const b = parseInt(result[3], 16) / 255;

    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    let h = 0, s = 0;
    const l = (max + min) / 2;

    if (max !== min) {
        const d = max - min;
        s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
        switch (max) {
            case r: h = ((g - b) / d + (g < b ? 6 : 0)) / 6; break;
            case g: h = ((b - r) / d + 2) / 6; break;
            case b: h = ((r - g) / d + 4) / 6; break;
        }
    }

    return { h: h * 360, s: s * 100, l: l * 100 };
}

function drawBackground(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    color: string,
    confidence: number
) {
    const hsl = hexToHSL(color);
    const gradient = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w * 0.7);

    const sat = 10 + confidence * 18;
    const light = 5 + confidence * 7;

    gradient.addColorStop(0, `hsl(${hsl.h}, ${sat}%, ${light + 4}%)`);
    gradient.addColorStop(0.5, `hsl(${hsl.h + 12}, ${sat - 4}%, ${light}%)`);
    gradient.addColorStop(1, `hsl(${hsl.h + 25}, ${sat - 8}%, ${light - 2}%)`);

    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, w, h);
}

function drawWaves(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    color: string,
    confidence: number,
    status: string // 'STABILIZING' | 'TRANSITION' | 'HOLDING'
) {
    const time = Date.now() / 1000;
    const hsl = hexToHSL(color);

    ctx.globalAlpha = status === 'STABILIZING' ? 0.12 : 0.06 + confidence * 0.06;

    for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.strokeStyle = `hsla(${hsl.h + i * 12}, 45%, 50%, ${0.1 + confidence * 0.06})`;
        ctx.lineWidth = status === 'STABILIZING' ? 1.5 : 1;

        const amplitude = 12 + i * 10 + confidence * 20;
        const frequency = 0.25 + i * 0.12;
        const speed = status === 'STABILIZING' ? 0.12 : 0.25 + confidence * 0.15;
        const yOffset = h * 0.22 + i * (h * 0.18);

        for (let x = 0; x < w; x += 4) {
            const y = yOffset + Math.sin((x / w) * Math.PI * frequency * 4 + time * speed + i) * amplitude;
            if (x === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
        }
        ctx.stroke();
    }

    ctx.globalAlpha = 1;
}

function drawCenterOrb(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    model: StateMachineOutput
) {
    const time = Date.now() / 1000;
    const color = model.currentState.color;
    const hsl = hexToHSL(color);
    const confidence = model.currentState.confidence / 100;
    const tier = model.currentState.tier;

    // Map tier to status for animation
    const isStabilizing = tier === 'locked';
    const isTransition = tier === 'confirmed' || tier === 'candidate';

    let baseRadius = 45 + confidence * 25;
    let pulseSpeed = 0.8;
    let pulseAmount = 8;

    if (isTransition) { pulseSpeed = 1.5; pulseAmount = 12; }
    if (isStabilizing) { baseRadius += 15; pulseSpeed = 0.35; pulseAmount = 6; }
    if (tier === 'detected') { pulseSpeed = 2; pulseAmount = 5; }

    const pulse = Math.sin(time * pulseSpeed) * pulseAmount * confidence;
    const radius = baseRadius + pulse;

    const glowLayers = isStabilizing ? 4 : 2;
    for (let i = glowLayers; i > 0; i--) {
        const glowRadius = radius * (1 + i * 0.3);
        const gradient = ctx.createRadialGradient(x, y, 0, x, y, glowRadius);
        gradient.addColorStop(0, `hsla(${hsl.h}, ${hsl.s}%, ${hsl.l}%, ${0.18 / i})`);
        gradient.addColorStop(1, 'transparent');

        ctx.beginPath();
        ctx.arc(x, y, glowRadius, 0, Math.PI * 2);
        ctx.fillStyle = gradient;
        ctx.fill();
    }

    const coreGradient = ctx.createRadialGradient(x - radius * 0.18, y - radius * 0.18, 0, x, y, radius);
    coreGradient.addColorStop(0, `hsla(${hsl.h}, 75%, 78%, 1)`);
    coreGradient.addColorStop(0.5, `hsla(${hsl.h}, ${hsl.s}%, ${hsl.l}%, 0.85)`);
    coreGradient.addColorStop(1, `hsla(${hsl.h + 12}, ${hsl.s - 18}%, ${hsl.l - 12}%, 0.55)`);

    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fillStyle = coreGradient;
    ctx.fill();
}

function drawConnections(
    ctx: CanvasRenderingContext2D,
    particles: Particle[],
    model: StateMachineOutput
) {
    const confidence = model.currentState.confidence / 100;
    const maxDist = 45 + confidence * 30;
    const hsl = hexToHSL(model.currentState.color);
    const isStabilizing = model.currentState.tier === 'locked';

    ctx.lineWidth = isStabilizing ? 0.8 : 0.4;

    for (let i = 0; i < particles.length; i++) {
        for (let j = i + 1; j < particles.length; j++) {
            const dx = particles[i].x - particles[j].x;
            const dy = particles[i].y - particles[j].y;
            const dist = Math.sqrt(dx * dx + dy * dy);

            if (dist < maxDist) {
                const alpha = (1 - dist / maxDist) * 0.06 * confidence;
                ctx.strokeStyle = `hsla(${hsl.h}, 38%, 52%, ${alpha})`;
                ctx.beginPath();
                ctx.moveTo(particles[i].x, particles[i].y);
                ctx.lineTo(particles[j].x, particles[j].y);
                ctx.stroke();
            }
        }
    }
}

// ================================
// PARTICLE CLASS
// ================================

class Particle {
    x: number;
    y: number;
    vx: number;
    vy: number;
    radius: number;
    hueOffset: number;

    constructor(w: number, h: number) {
        this.x = Math.random() * w;
        this.y = Math.random() * h;
        this.vx = (Math.random() - 0.5) * 1;
        this.vy = (Math.random() - 0.5) * 1;
        this.radius = Math.random() * 2 + 0.8;
        this.hueOffset = Math.random() * 25 - 12;
    }

    update(model: StateMachineOutput, w: number, h: number) {
        const tier = model.currentState.tier;
        const isStabilizing = tier === 'locked';
        const isTransition = tier === 'confirmed' || tier === 'candidate';

        let speed = 0.3;
        let chaos = 0.008;

        if (isTransition) { speed = 0.45; chaos = 0.018; }
        if (isStabilizing) {
            speed = 0.18;
            chaos = 0.004;
            const cx = w / 2, cy = h / 2;
            const dx = cx - this.x, dy = cy - this.y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            if (dist > 60) {
                this.vx += (dx / dist) * 0.006;
                this.vy += (dy / dist) * 0.006;
            }
        }
        if (tier === 'detected') { speed = 0.15; chaos = 0.003; }

        this.vx += (Math.random() - 0.5) * chaos;
        this.vy += (Math.random() - 0.5) * chaos;
        this.vx *= 0.98;
        this.vy *= 0.98;
        this.x += this.vx * speed;
        this.y += this.vy * speed;

        if (this.x < 0) this.x = w;
        if (this.x > w) this.x = 0;
        if (this.y < 0) this.y = h;
        if (this.y > h) this.y = 0;
    }

    draw(ctx: CanvasRenderingContext2D, model: StateMachineOutput) {
        const color = model.currentState.color;
        const hsl = hexToHSL(color);
        const confidence = model.currentState.confidence / 100;
        const isStabilizing = model.currentState.tier === 'locked';

        const hue = hsl.h + this.hueOffset;
        const size = this.radius * (0.75 + confidence * 0.3);
        const alpha = isStabilizing ? 0.35 + confidence * 0.3 : 0.18 + confidence * 0.22;

        ctx.beginPath();
        ctx.arc(this.x, this.y, size, 0, Math.PI * 2);
        ctx.fillStyle = `hsla(${hue}, 45%, 52%, ${alpha})`;
        ctx.fill();
    }
}
