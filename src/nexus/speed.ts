// Dependency-free so the vendored trade engine can import it without circular imports.
export type SpeedMode = 'NORMAL' | 'SKIP_TICK' | 'TURBO';
export const speedState: { mode: SpeedMode } = { mode: (localStorage.getItem('nexus_speed') as SpeedMode) || 'NORMAL' };
export const SPEED_MODES: { id: SpeedMode; label: string; hint: string }[] = [
    { id: 'NORMAL', label: 'Normal', hint: 'Wait for each contract to settle before the next trade' },
    { id: 'SKIP_TICK', label: 'Fast', hint: 'Skip 1 tick after every executed trade' },
    { id: 'TURBO', label: 'Turbo', hint: 'Trade on every tick. Bots that use each result (martingale, target profit, stop loss) still wait for it' },
];

const RESULT_BLOCKS = ['contract_check_result', 'read_details', 'total_profit'];
/**
 * True when the bot on the canvas decides anything from a trade's result (next stake, target profit, stop loss).
 * Such a bot must not run ahead of the result: it would read "no win" each time and apply martingale after wins too.
 */
export const botNeedsResults = (): boolean => {
    const workspace = (globalThis as any).Blockly?.derivWorkspace;
    if (!workspace?.getAllBlocks) return true; // unknown bot: wait, the safe choice
    return workspace.getAllBlocks().some((b: any) => RESULT_BLOCKS.includes(b.type) && !b.disabled);
};
