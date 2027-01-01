import { observable, runInAction } from 'mobx';
import { bestPick, type Market, type Mode } from './ai-logic';
import type { Risk } from './bot-risk';
import { SYMBOLS, symbolName } from './config';
import { dispatch } from './dispatcher';
import { limitHit, showLimit } from './limit-popup';
import { nexus } from './store';
import { hub } from './ticks-hub';

export const ai = observable({ running: false, status: '', total: 0, wins: 0, losses: 0, title: '' });

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
const cents = (n: number) => Math.round(n * 100) / 100;
const say = (status: string) => runInAction(() => (ai.status = status));
let session = 0;

const markets = (): Market[] =>
    SYMBOLS.filter(s => !hub.isUnavailable(s.id)).flatMap(s => {
        const f = hub.feed(s.id);
        return f ? [{ symbol: s.id, digits: f.digits, prices: f.prices }] : [];
    });

export const stopAi = (status = 'Stopped') => {
    session++;
    runInAction(() => {
        ai.running = false;
        ai.status = status;
        nexus.autoOn = false;
    });
};

/** Scans, trades, waits for the result and repeats until a limit is hit or Stop is pressed. */
export const startAiRun = async (mode: Mode, title: string, risk: Risk) => {
    if (ai.running) return;
    const mine = ++session;
    runInAction(() => {
        Object.assign(ai, { running: true, status: 'Reading the markets…', total: 0, wins: 0, losses: 0, title });
        nexus.autoOn = true;
    });
    hub.watchAll();
    const panel = nexus.root?.run_panel;
    panel?.setActiveTabIndex?.(1); // Transactions

    let stake = risk.stake;
    let avoid: string | undefined;
    const finish = (total: number, kind: 'profit' | 'loss') => {
        stopAi(kind === 'profit' ? 'Target profit hit' : 'Stop loss hit');
        showLimit({ kind, total, limit: kind === 'profit' ? risk.takeProfit : risk.stopLoss, bot: `AI Scanner (${title})`, currency: nexus.root?.client?.currency || 'USD' });
    };

    let waited = 0;
    while (mine === session) {
        const pick = bestPick(mode, markets(), avoid);
        if (!pick) {
            if ((waited += 1) > 30) return stopAi('Market ticks did not load. Check your connection and try again.');
            await sleep(1000);
            continue;
        }
        say(`${symbolName(pick.symbol)}: ${pick.label}, stake ${stake.toFixed(2)}`);
        const r = await dispatch({ symbol: pick.symbol, contract_type: pick.contract_type, barrier: pick.barrier, duration: pick.duration, stake, source: 'ai' });
        if (mine !== session) return; // stopped while the trade was open
        if (r.error) return stopAi(r.error);

        const profit = r.profit ?? 0;
        const total = cents(ai.total + profit);
        runInAction(() => {
            ai.total = total;
            if (r.won) ai.wins++;
            else ai.losses++;
        });
        const hit = limitHit(total, risk);
        if (hit) return finish(total, hit.kind);

        stake = r.won ? risk.stake : cents(stake * risk.martingale);
        avoid = r.won ? undefined : pick.symbol;
        // never place a stake that could carry the session past the stop loss
        if (cents(total - stake) < -risk.stopLoss) return finish(total, 'loss');
        await sleep(1000);
    }
};
