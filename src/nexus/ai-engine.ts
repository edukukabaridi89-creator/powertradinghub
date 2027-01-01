import { observable, runInAction } from 'mobx';
import { scan, WINDOW, type Market, type Mode, type Reading } from './ai-logic';
import type { Risk } from './bot-risk';
import { SYMBOLS, symbolName } from './config';
import { dispatch } from './dispatcher';
import { limitHit, showLimit } from './limit-popup';
import { nexus } from './store';
import { hub } from './ticks-hub';

export const ai = observable({
    open: false,
    running: false,
    status: '',
    total: 0,
    wins: 0,
    losses: 0,
    title: '',
    board: [] as Reading[],
    trading: '', // market of the open trade
    scans: 0,
});

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
const cents = (n: number) => Math.round(n * 100) / 100;
let session = 0;

const markets = (): Market[] =>
    SYMBOLS.filter(s => !hub.isUnavailable(s.id)).flatMap(s => {
        const f = hub.feed(s.id);
        return f ? [{ symbol: s.id, digits: f.digits, prices: f.prices }] : [];
    });

/** Writes to the Journal tab, and keeps the same line as the scanner's status. */
const journal = (message: string) => {
    runInAction(() => (ai.status = message));
    nexus.root?.journal?.pushMessage?.(`AI: ${message}`, 'notify', 'journal__text');
};
const describe = (r: Reading) => `${symbolName(r.symbol)} ${r.label} at ${r.pct.toFixed(0)}% (needs ${r.need}%)`;

export const stopAi = (status = 'Stopped') => {
    session++;
    runInAction(() => {
        ai.running = false;
        ai.trading = '';
        ai.status = status;
        nexus.autoOn = false;
    });
};

/** Scans every market, trades only when one qualifies, keeps scanning while the trade is open, until a limit or Stop. */
export const startAiRun = async (mode: Mode, title: string, margin: number, risk: Risk) => {
    if (ai.running) return;
    const mine = ++session;
    runInAction(() => {
        Object.assign(ai, { running: true, status: 'Reading the markets…', total: 0, wins: 0, losses: 0, title, board: [], trading: '', scans: 0 });
        nexus.autoOn = true;
    });
    hub.watchAll();
    nexus.root?.run_panel?.setActiveTabIndex?.(1); // Transactions

    let stake = risk.stake;
    let market: string | undefined;
    const look = () => {
        const result = scan(mode, markets(), margin, market);
        runInAction(() => {
            ai.board = result.board;
            ai.scans++;
        });
        return result;
    };
    const finish = (total: number, kind: 'profit' | 'loss') => {
        journal(`${kind === 'profit' ? 'Target profit' : 'Stop loss'} hit. Session ${total.toFixed(2)}. Stopped.`);
        stopAi(kind === 'profit' ? 'Target profit hit' : 'Stop loss hit');
        showLimit({ kind, total, limit: kind === 'profit' ? risk.takeProfit : risk.stopLoss, bot: `AI Scanner (${title})`, currency: nexus.root?.client?.currency || 'USD' });
    };

    let empty = 0;
    let noted = 0;
    while (mine === session) {
        const { board, pick, closest } = look();
        if (!board.length) {
            if (++empty > 40) return stopAi('Market ticks did not load. Check your connection and try again.');
            await sleep(750);
            continue;
        }
        if (!pick) {
            if (Date.now() - noted > 4000) {
                noted = Date.now();
                journal(`Scanned ${board.length} markets (last ${WINDOW} ticks). Closest: ${describe(closest!)}. Not trading yet.`);
            }
            await sleep(750);
            continue;
        }
        const moved = market && market !== pick.symbol ? `Moving from ${symbolName(market)} after the scan. ` : '';
        market = pick.symbol;
        runInAction(() => (ai.trading = pick.symbol));
        journal(`${moved}Entering ${describe(pick)}, stake ${stake.toFixed(2)}.`);

        const watching = setInterval(() => mine === session && look(), 750); // scan goes on while the trade is open
        const r = await dispatch({ symbol: pick.symbol, contract_type: pick.contract_type, barrier: pick.barrier, duration: pick.duration, stake, source: 'ai' });
        clearInterval(watching);
        if (mine !== session) return; // stopped while the trade was open
        runInAction(() => (ai.trading = ''));
        if (r.error) {
            journal(r.error);
            return stopAi(r.error);
        }

        const profit = r.profit ?? 0;
        const total = cents(ai.total + profit);
        runInAction(() => {
            ai.total = total;
            if (r.won) ai.wins++;
            else ai.losses++;
        });
        stake = r.won ? risk.stake : cents(stake * risk.martingale);
        journal(`${r.won ? 'Won' : 'Lost'} ${Math.abs(profit).toFixed(2)}. Session ${total.toFixed(2)}. Next stake ${stake.toFixed(2)}.`);
        const hit = limitHit(total, risk);
        if (hit) return finish(total, hit.kind);
        // never place a stake that could carry the session past the stop loss
        if (cents(total - stake) < -risk.stopLoss) return finish(total, 'loss');
        await sleep(1000);
    }
};
