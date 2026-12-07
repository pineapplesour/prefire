# Prefire

**VALORANT scouting for Cloud9 coaches: where an opponent puts its utility, how its Operator player plays the first 40 seconds, and how much evidence sits behind each number.**

Built for the Cloud9 x JetBrains "Sky's The Limit" 2026 hackathon, **Category 1: Tactical Scouting, Utility Placement & Operator Profiler**.

- Live demo: https://prefire-c9.pages.dev
- Demo video (under 3 minutes): see the Devpost page
- How it was built with Junie: [docs/AI_WORKFLOW.md](docs/AI_WORKFLOW.md)

![Prefire, Sentinels on Lotus defense](docs/screens/desktop-utility.png)

## What a coach sees

Pick an opponent, a map and a side. Prefire answers in one sentence, shows it on the minimap and puts the sample size next to it.

> **Zellsis uses Razorvine from C Site** - 66 of 137 defense rounds on Vyse (95% CI 40-56%); **anywhere on the C side in 104 of 137 (68-82%)** (Sentinels, Lotus, 2025).
>
> **JAWGEMO plays the Operator forward in 39% of rounds at 0-20s, 15% at 20-40s** - 11 of 28 vs 4 of 26 Operator rounds, forward most often at C Main (G2 Esports, Lotus defense, all data).

| Lens | Question it answers | What is on the map |
| --- | --- | --- |
| **Utility** | Which repeatable utility does this team set up, by whom, from where, and when? How often on that side of the map at all? | Cast heat map, numbered spots, aim arrows |
| **Operator** | Who holds the Operator, where are they at 0-20 s, 20-40 s and 40 s+, where do they play forward, does it change hands, who buys an Odin, Outlaw or Marshal instead? | Operator presence heat map, one pin per phase, a "Fwd" pin |
| **Positions** | Where is the team at a given moment of the round? | Team presence heat map for the selected time bucket |

The **round clock** under the map is the main control. Scrub it (or press play) and the heat map, the findings and the timing bars all move through Buy phase, 0-10 s, 10-20 s, ... 60 s+.

Every screen also has:

- **"How Cloud9 can answer"**: an anti-strat hint, answered by the Cloud9 roster of the opponent's circuit (Cloud9 GC for Game Changers opponents, Cloud9 for VCT). For a utility setup it lists Cloud9 players whose own utility can destroy it (Raze's Paint Shells, Tejo's Guided Salvo, Sova's Shock Bolt ...), spot it (drones) or suppress it (KAY/O), counted only in rounds where they cast it in the same part of the map (A, B, C or Mid). Player-only reveals such as Recon Bolt or Haunt are deliberately left out: they show players, not traps. "Destroys" is only offered against utility that can actually be destroyed (trapwires, cameras, alarm bots, turrets, Arc Rose ...); for the rest Prefire says so and offers only ways to see or suppress it. For the Operator it names the forward spot and the timing ("forward in 11 of 28 rounds in the first 20 s, most often at C Main; after 20 s only 4 of 26"). When the forward spot rests on fewer than 8 rounds it says so and calls it a lead to check on VOD, not a rule.
- **Evidence box**: maps, rounds, rounds won, events in the sample, and the list of matches behind the numbers.
- **Self-scout**: pick Cloud9 itself in the team picker to see what opponents can read about you.
- **Filters**: side, period (latest year of matches or all data), individual events (a rough patch filter: tap an event to leave it out), player, utility type (placeables first, then recon, smokes, stall, flashes). Casts from spawn (buy-phase setup) are hidden by default and one click away.
- **Uncertainty**: headline rates carry a 95% Wilson interval, and samples under 20 rounds get a "low sample" badge.

The layout works on a 390 px phone as well as on a desk monitor.

| Operator profiler (G2, Lotus) | Anti-strat (MIBR, Haven) | Phone |
| --- | --- | --- |
| ![Operator](docs/screens/desktop-operator.png) | ![Anti-strat](docs/screens/desktop-anti-strat.png) | ![Phone](docs/screens/mobile.png) |

## Data and method

Source: the GRID VALORANT data from the hackathon starter kit (`val` series feeds plus the ability supplement). It covers 1,971 maps and 40,380 rounds from 2025-01-16 to 2026-09-02. Teams with at least 3 maps get their own scouting file (152 teams).

The pipeline in `pipeline/` is Python 3.14 with the standard library only.

1. **`extract.py`** streams every series feed and its ability supplement (no full decompression to disk). For each map it keeps team sides, loadouts, player positions (one sample per second), kills, the plant, the round winner and every ability cast, with times measured from the barrier drop. Only the first session of each game is kept and rolled-back games are dropped.
2. **`aggregate.py`** turns that into counts only, per team, map, side and time bucket:
   - **Utility**: rounds in which a player cast an ability from a 48 x 48 map cell, against the rounds that player played that agent on that map and side. Aim direction is the average view vector of placeable and recon casts.
   - **Operator**: rounds with an Operator in the loadout, the holder's position per phase (0-20 s, 20-40 s, 40 s+), and whether the position is *forward*. A cell counts as forward when, across all teams, attackers make up at least 35% of its position samples in the first 20 s (over at least 50 samples), and it is neither on the defender side nor on a bomb site. A player counts as forward in a phase only with at least two position samples in forward cells (samples arrive about every 3 s), so a teleport or a quick pass-through does not count. The forward callouts per phase are kept too, so the app can say *where* the aggressive angle is.
   - **Positions**: team presence on a 32 x 32 grid per time bucket.
   - Callouts come from the official map callout points; a cell takes the name of the nearest one.
3. **`fetch_assets.py`** downloads minimaps, callouts and the world-to-minimap transform from valorant-api.com.

The web app (`web/`, Vite + React + TypeScript) loads `meta.json` plus one file per team and does all filtering in the browser. Pure query logic lives in `web/src/lib/` with Vitest tests.

### Honest limits

- A cast position is where the player stood when they used the ability, not where a thrown ability landed. The UI says "from" and shows the aim direction for that reason.
- Spots and rates come from the selected period only. The period switch defaults to the team's latest year; small samples are labelled with their round count rather than hidden.
- A utility finding needs at least 8 rounds of that player on that agent, map and side, so a 3 of 3 spot never outranks 66 of 137.
- The VCT Americas data in the starter kit ends on 2025-08-30, so the Cloud9 self-scout and the anti-strat lists reflect Cloud9's 2025 roster. Game Changers data runs to 2026-09-02.
- "Forward" is learned from where attackers stand early across all teams; it is a map-level definition, not a per-team one.
- The 95% intervals treat rounds as independent. Rounds of the same map are correlated, so the real uncertainty is somewhat wider; the interval is a floor, not a guarantee.
- Players often re-place a setup during the buy phase or move it at the start of the round, so one setup can show up under two neighbouring callouts. The "anywhere on the C side" line counts each round once.

### Data licence

The GRID data is licensed for this hackathon and is **not** in this repository. Only the code that reads it is. The deployed demo serves aggregate counts produced by the pipeline (no per-round records). To rebuild:

```bash
export STL_DATA_DIR=/path/to/stl-hackathon-2026-grid-starter   # val/, val-ability-supplements/, meta/
python3.14 pipeline/fetch_assets.py
python3.14 pipeline/extract.py        # about 5 minutes with 3 workers
python3.14 pipeline/aggregate.py      # writes web/public/data/
python3.14 -m unittest discover -s pipeline/tests   # pipeline rule tests
cd web && npm install && npm test && npm run dev
```

## JetBrains tools

- **Junie (CLI 26.11.4)** ran six tasks from written specs in [`docs/tasks/`](docs/tasks/): the query library and its tests (01), anti-strat/position tests and keyboard support (02), the fix for the latest-year period filter with regression tests (03), the spawn filter plus the 95% interval helpers (04), the region-level share of a setup with tests (05), and unit tests for the Python pipeline rules (06). Project rules for agents live in [`.junie/guidelines.md`](.junie/guidelines.md). The full Junie transcripts are in [`docs/ai-workflow/`](docs/ai-workflow/).
- See [docs/AI_WORKFLOW.md](docs/AI_WORKFLOW.md) for how the work was split between human-written pipeline code, specs and Junie runs, and what was checked after each run.

## Repository

```
pipeline/      extract.py, aggregate.py, catalog.py, fetch_assets.py, tests/
web/src/lib/   types, data loading, queries (+ tests), anti-strat and setup helpers
web/src/ui/    App, MapView (minimap + heat canvas + SVG overlay), Clock, TeamPicker
docs/          DATA.md (every aggregate table), tasks/ (Junie specs), ai-workflow/
.junie/        guidelines for Junie
```

## Author

Hyeongbin Park, Biomedical Engineering, Yonsei University.

VALORANT and its map art belong to Riot Games. Prefire is not endorsed by Riot Games or Cloud9. Map images and callouts: valorant-api.com.
