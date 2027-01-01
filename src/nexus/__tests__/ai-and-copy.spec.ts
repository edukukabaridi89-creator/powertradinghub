import { botNeedsResults } from '../speed';
import { MODES, scan } from '../ai-logic';
import { copyParameters } from '../copy-params';

const market = (symbol: string, digit: (i: number) => number) => {
    const digits = Array.from({ length: 400 }, (_, i) => digit(i));
    return { symbol, digits, prices: digits.map((d, i) => 100 + i * 0.1 + d / 1000) };
};
const flat = market('R_10', i => i % 10);
const evens = market('R_25', i => (i % 5) * 2);

it('trades only when a market reaches the required share', () => {
    const quiet = scan('evenodd', [flat], 8);
    expect(quiet.pick).toBeNull();
    expect(quiet.closest).toMatchObject({ pct: 50, need: 58 });
    expect(scan('evenodd', [flat, evens], 8).pick).toMatchObject({ symbol: 'R_25', contract_type: 'DIGITEVEN', pct: 100 });
    MODES.forEach(m => expect(scan(m.id, [flat, evens], m.margin).board).toHaveLength(2));
});

it('keeps the current market unless the scan finds a clearly stronger one', () => {
    const also = market('R_50', i => (i % 5) * 2);
    expect(scan('evenodd', [evens, also], 8, 'R_50').pick?.symbol).toBe('R_50');
    expect(scan('evenodd', [flat, evens], 0, 'R_10').pick?.symbol).toBe('R_25');
});

it('never lets a bot that reads results run ahead of them in Turbo', () => {
    const set = (types: string[]) => ((globalThis as any).Blockly = { derivWorkspace: { getAllBlocks: () => types.map(type => ({ type })) } });
    set(['purchase', 'contract_check_result']);
    expect(botNeedsResults()).toBe(true);
    set(['purchase', 'trade_again']);
    expect(botNeedsResults()).toBe(false);
    delete (globalThis as any).Blockly;
    expect(botNeedsResults()).toBe(true);
});

it('sends followers a clean order, including martingale stakes and a new market', () => {
    expect(
        copyParameters({ amount: 0.35 * 2.1, contract_type: 'DIGITOVER', barrier: 4, selected_tick: 4, multiplier: undefined, underlying_symbol: 'R_50' }, 'USD')
    ).toEqual({ amount: 0.73, contract_type: 'DIGITOVER', barrier: '4', underlying_symbol: 'R_50', currency: 'USD' });
});
