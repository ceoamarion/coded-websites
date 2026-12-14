// Scripted synthetic inputs for presenting the UI, not measured brain states.
// Order matches the POW stream: theta, alpha, betaL, betaH, gamma.
export const DEMO_SCENE_SECONDS = 24;
export const DEMO_SCENES = [
    { name: 'Ordinary Waking', pow: [0.03, 0.15, 0.95, 1, 0.08] },
    { name: 'Deep Relaxation', pow: [0.94, 1, 0.05, 0.05, 0.12] },
    { name: 'Bliss / Ecstatic', pow: [0.15, 1, 0.35, 0.02, 0.98] },
    { name: 'Dreamlike Awareness', pow: [1, 0.03, 0.18, 0.15, 0.98] },
] as const;

export function sampleDemoTour(seconds: number) {
    const step = Math.floor(seconds / DEMO_SCENE_SECONDS);
    const index = step % DEMO_SCENES.length;
    const elapsed = seconds % DEMO_SCENE_SECONDS;
    const previous = DEMO_SCENES[step === 0 ? 0 : (index + DEMO_SCENES.length - 1) % DEMO_SCENES.length];
    const current = DEMO_SCENES[index];
    const blend = Math.min(1, elapsed / 2);
    const pow = current.pow.map((target, band) => {
        const value = previous.pow[band] + (target - previous.pow[band]) * blend;
        return Math.max(0.01, value + Math.sin(seconds * 1.7 + band) * 0.003);
    });
    return { index, secondsRemaining: Math.ceil(DEMO_SCENE_SECONDS - elapsed), pow };
}
