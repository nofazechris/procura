# Handoff: moving Procura to a Mac

Written 13 December 2026. It holds no passwords or keys.

## Start here

Procura is a safe AI buyer: research, you confirm, it pays from a capped Kite Passport session, and it can
call a seller. All code is on `main` at https://github.com/nofazechris/procura. Nothing is uncommitted on
the Windows PC apart from this brief until it is pushed.

## Before leaving the Windows PC

Git does not carry these. Move them yourself (USB drive or a password manager, not chat or email):

| What | Where it is | Needed? |
|---|---|---|
| `.env` | repo root | **Yes.** It has the database, auth and SERV keys. Never commit it |
| `procura-demo.mp4` | `video/out/` (about 150 MB with the voice preview) | If you want the video without rebuilding it |

Not needed: `.data/` (throwaway local database), `.kite-passport/` (sign in again instead), and the
`.agents`, `.claude`, `.cline`, `.cursor`, `agent-data` and `workspace` folders (Kite's installer recreates them).

## Set up the Mac

```bash
brew install node pnpm git jq
git clone https://github.com/nofazechris/procura.git
cd procura
pnpm install
curl -fsSL https://cli.gokite.ai/install.sh | bash
```

Node 22 or newer is required. Copy `.env` into the `procura` folder, then change these two lines to Mac paths
(use your own user name; `pwd` shows the folder):

```text
KPASS_BIN=/Users/YOU/.kpass/bin/kpass
PASSPORT_HOME=/Users/YOU/procura
```

Sign in to Kite from the `procura` folder. The code arrives by email:

```bash
~/.kpass/bin/kpass login init --email YOUR_KITE_EMAIL --client agent
```

```bash
~/.kpass/bin/kpass login verify --login-id LOGIN_ID --code THE_CODE
```

Check it works:

```bash
pnpm typecheck
```

```bash
pnpm test
```

```bash
pnpm dev
```

`pnpm test` should report 294 passing tests. `pnpm dev` serves http://localhost:3000 and uses the Neon
database named in `.env`. If the app asks you to register the agent again, do it: that is stored per computer.

## Where things stand

| Item | State |
|---|---|
| Electric Capital registration | Merged 7 December (PR 3177 in `electric-capital/open-dev-data`) |
| December rewards: feature on `main`, public repo, MIT licence | Done |
| December rewards: X post every 2 weeks | **Not done** |
| December rewards: claim form | **Not done.** OpenServ sends the link at month end |
| Seller risk with a SERV Graph | Built, 294 tests, run against the real graph with made-up sellers |
| Real Kite seller check | **Never run.** Its reply parsers have not seen a real answer |
| Real Amazon purchase and real phone call | **Never run** |
| Live site, https://procura-buyer.onrender.com | **Check it.** Render showed the 10 December deploy as live, but it timed out from the Windows PC on 10 and 13 December |

## What to do next, in order

1. **Post on X** with `brand/serv-graph-screenshot.jpg`, your stack, `@openservai` and `@GoKiteAI`. Post again
   around 24 December.
2. **Check the live site** from the Mac and from your phone on mobile data. If it does not load, redeploy it
   from the Render dashboard (service `procura-buyer`, auto-deploy is off).
3. **Send Henry (`@henrayly` on Telegram) the PR link** if you have not, for the $10 in KITE offered for merged
   registrations: https://github.com/electric-capital/open-dev-data/pull/3177
4. **Run one real seller check** (about $0.015): sign in to Procura, add a real company with its country code
   and public email, approve a spending session with your passkey, press *Pay and run 3 checks*, then
   *Rate this seller*. Fix whatever the real replies break, and post the result.
5. **By 31 December:** fill in the claim form. It asks for the repo, the registry PR, commit links, X post
   links, one line about what shipped and your wallet address.
6. **January and February:** ship one real feature, fix or test each month and keep posting, for the streak
   bonus. README-only changes do not count.

## Rewards in short

5 USDC each month you qualify, 15 USDC once for all three months, and 100 (runner-up 50) USDC each month for
the Best Improvement, judged on how deeply Kite and SERV work together, usefulness and code quality.
Full rules: https://gokite.community/online/kite-serv-builder-rewards-2026-12

## Good to know

- **Hosting:** Render free plan. It sleeps when idle and cannot keep a Kite login, so search, payments, seller
  checks and calls are off on the live site. A paid plan with a disk turns them on: see [deploy.md](deploy.md).
- **Kite:** one command-line login serves one account. Only the business in `PASSPORT_BUSINESS_ID` can spend.
- **SERV:** the graph "Procura seller risk" is at https://console.openserv.ai/graphs. Its id is in `.env`
  (`SERV_RISK_GRAPH_ID`) and on Render. See [serv-graph.md](serv-graph.md).
- **Database:** Neon. See [neon-setup.md](neon-setup.md) for every setting by name.
- **Video:** built from `video/`, see [its README](../video/README.md). On the Mac it also needs
  `brew install ffmpeg python` and `pip install numpy pillow playwright edge-tts`, then
  `playwright install chromium`. The Windows voice fallback (`tts.ps1`) does not run on a Mac.
- **Rest of the design:** [architecture.md](architecture.md).

## How we have been working

Tell a new assistant these, since its memory does not move with the code:

- Neon, not Supabase. Next.js and Better Auth.
- No em dashes in copy. Light-first interface. No demo dashboard: a signup prompt and a setup modal instead.
- Say honestly what has and has not been run for real.
- Never commit or push any env file, not even an example one.
- Commit and push only when asked.

## To continue with Claude Code on the Mac

Open the `procura` folder and send:

> Read docs/handoff.md and README.md, check that the tests pass, then tell me what is left for this month.
