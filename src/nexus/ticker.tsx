import React from 'react';
import '@/nexus/nexus.scss';

import { APP_NAME } from './config';

const TEXT = `⚡ Welcome to ${APP_NAME} · Bots, digit analysis and quick trading for Deriv indices · Powered by Deriv API · An independent third-party site · Trading carries risk: only trade what you can afford to lose`;

/** Red scrolling strip under the header. The text is written twice so the loop has no gap. */
export const Ticker = () => (
    <div className='nx-ticker'>
        <div>
            <span>{TEXT}</span>
            <span aria-hidden='true'>{TEXT}</span>
        </div>
    </div>
);
