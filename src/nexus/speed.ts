// Dependency-free so the vendored trade engine can import it without circular imports.
export type SpeedMode = 'NORMAL' | 'SKIP_TICK' | 'TURBO';
export const speedState: { mode: SpeedMode } = { mode: (localStorage.getItem('nexus_speed') as SpeedMode) || 'NORMAL' };
export const SPEED_MODES: { id: SpeedMode; label: string; hint: string }[] = [
    { id: 'NORMAL', label: 'Normal', hint: 'Wait for each contract to settle before the next trade' },
    { id: 'SKIP_TICK', label: 'Fast', hint: 'Skip 1 tick after every executed trade' },
    { id: 'TURBO', label: 'Turbo', hint: 'Trade on every tick at the same stake (no martingale)' },
];

export type RunStake = { base?: number; flat?: boolean };
/**
 * Turbo buys on every tick, before the last result is known, so it always uses the run's starting stake. A run that has
 * used Turbo stays flat until it is stopped: the bot's own martingale figure has been counting without real results.
 */
export const stakeFor = (run: RunStake, amount: number, mode: SpeedMode): number => {
    run.base ??= amount;
    if (mode === 'TURBO') run.flat = true;
    return run.flat ? run.base : amount;
};
