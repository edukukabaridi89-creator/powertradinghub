# Using this project for a new client site

Copy the project, then change only these:

| What | Where |
| --- | --- |
| Deriv app ID, site name, sign-up (referral) link | `.env.production` |
| Site name used by the build | `brand.config.json` |
| Default name, welcome message, colours, demo accounts without a limit | `src/nexus/config.ts` |
| Demo accounts without a limit (build default) | `rsbuild.config.ts` |
| Logo (wide) and shield icon (phones, browser tab) | `public/logo.png`, `public/favicon.png` |
| Bot pictures | `public/bots/` |

Build with `npm ci` then `npm run build`; the site is in `dist/`.
Environment variables set on the host override the defaults in `config.ts`.
