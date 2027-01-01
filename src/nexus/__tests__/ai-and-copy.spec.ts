import { bestPick, MODES } from '../ai-logic';
import { copyParameters } from '../copy-params';

const market = (symbol: string, digit: (i: number) => number) => {
    const digits = Array.from({ length: 400 }, (_, i) => digit(i));
    return { symbol, digits, prices: digits.map((d, i) => 100 + i * 0.1 + d / 1000) };
};
const flat = market('R_10', i => i % 10);
const evens = market('R_25', i => (i % 5) * 2);

it('picks the market and side that stand out, and can skip the one that just lost', () => {
    expect(bestPick('evenodd', [flat, evens])).toMatchObject({ symbol: 'R_25', contract_type: 'DIGITEVEN' });
    expect(bestPick('evenodd', [flat, evens], 'R_25')?.symbol).toBe('R_10');
    expect(bestPick('evenodd', [evens], 'R_25')?.symbol).toBe('R_25');
    expect(bestPick('differs', [evens])?.barrier! % 2).toBe(1);
    expect(bestPick('risefall', [flat])?.contract_type).toBe('CALL');
    MODES.forEach(m => expect(bestPick(m.id, [flat, evens])).not.toBeNull());
});

it('sends followers a clean order, including martingale stakes and a new market', () => {
    expect(
        copyParameters({ amount: 0.35 * 2.1, contract_type: 'DIGITOVER', barrier: 4, selected_tick: 4, multiplier: undefined, underlying_symbol: 'R_50' }, 'USD')
    ).toEqual({ amount: 0.73, contract_type: 'DIGITOVER', barrier: '4', underlying_symbol: 'R_50', currency: 'USD' });
});
