/** What the AI Scanner looks for: the market and contract whose recent ticks are furthest above pure chance. */
export type Mode = 'evenodd' | 'overunder' | 'differs' | 'risefall' | 'hotdigit' | 'signal';
export const MODES: { id: Mode; title: string; note: string }[] = [
    { id: 'evenodd', title: 'Even / Odd', note: 'Scan for even or odd digits running high' },
    { id: 'overunder', title: 'Over / Under', note: 'Scan over and under barriers' },
    { id: 'differs', title: 'Differs', note: 'Trade against the digit seen least' },
    { id: 'risefall', title: 'Rise / Fall', note: 'Scan for upward or downward ticks' },
    { id: 'hotdigit', title: 'Hot Digit', note: 'Match the digit seen most' },
    { id: 'signal', title: 'Signal AI', note: 'Checks all of the above except Hot Digit' },
];

export type Market = { symbol: string; digits: number[]; prices: number[] };
export type Pick = { symbol: string; contract_type: string; barrier?: number; duration: number; label: string; score: number };

const WINDOW = 200;
type Rule = { contract_type: string; barrier?: number; p: number; label: string; wins: (digit: number) => boolean };

const DIGITS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
const RULES: Record<Exclude<Mode, 'signal' | 'risefall'>, Rule[]> = {
    evenodd: [
        { contract_type: 'DIGITEVEN', p: 0.5, label: 'Even', wins: d => d % 2 === 0 },
        { contract_type: 'DIGITODD', p: 0.5, label: 'Odd', wins: d => d % 2 === 1 },
    ],
    overunder: [1, 2, 3, 4].flatMap(n => [
        { contract_type: 'DIGITOVER', barrier: n, p: (9 - n) / 10, label: `Over ${n}`, wins: (d: number) => d > n },
        { contract_type: 'DIGITUNDER', barrier: 9 - n, p: (9 - n) / 10, label: `Under ${9 - n}`, wins: (d: number) => d < 9 - n },
    ]),
    differs: DIGITS.map(n => ({ contract_type: 'DIGITDIFF', barrier: n, p: 0.9, label: `Differs ${n}`, wins: d => d !== n })),
    hotdigit: DIGITS.map(n => ({ contract_type: 'DIGITMATCH', barrier: n, p: 0.1, label: `Matches ${n}`, wins: d => d === n })),
};

const score = (hits: number, n: number, p: number) => (hits / n - p) / Math.sqrt((p * (1 - p)) / n);

const picksFor = (mode: Exclude<Mode, 'signal'>, m: Market): Pick[] => {
    if (mode === 'risefall') {
        const prices = m.prices.slice(-WINDOW - 1);
        const n = prices.length - 1;
        const up = prices.filter((x, i) => i && x > prices[i - 1]).length;
        const down = prices.filter((x, i) => i && x < prices[i - 1]).length;
        return [
            { symbol: m.symbol, contract_type: 'CALL', duration: 5, label: 'Rise', score: score(up, n, 0.5) },
            { symbol: m.symbol, contract_type: 'PUT', duration: 5, label: 'Fall', score: score(down, n, 0.5) },
        ];
    }
    const digits = m.digits.slice(-WINDOW);
    return RULES[mode].map(r => ({
        symbol: m.symbol,
        contract_type: r.contract_type,
        barrier: r.barrier,
        duration: 1,
        label: r.label,
        score: score(digits.filter(r.wins).length, digits.length, r.p),
    }));
};

/** Best opportunity across the markets. `avoid` is the market that just lost, skipped when there is another one. */
export const bestPick = (mode: Mode, markets: Market[], avoid?: string): Pick | null => {
    const usable = markets.filter(m => m.digits.length >= WINDOW && m.prices.length > WINDOW);
    const others = usable.filter(m => m.symbol !== avoid);
    const modes = mode === 'signal' ? (['evenodd', 'overunder', 'differs', 'risefall'] as const) : [mode];
    const all = (others.length ? others : usable).flatMap(m => modes.flatMap(x => picksFor(x, m)));
    return all.reduce<Pick | null>((best, p) => (!best || p.score > best.score ? p : best), null);
};
