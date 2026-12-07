# Aggregate data format

`pipeline/aggregate.py` writes two kinds of files to `web/public/data/`. Both contain only counts.

## `meta.json`

| Key | Meaning |
|---|---|
| `games`, `rounds`, `dateRange` | Coverage of the whole build |
| `grid` | Cells per axis for utility and operator grids (48). Cell index = `row * grid + col`, row = `floor(v * grid)`, col = `floor(u * grid)` where `(u, v)` are minimap coordinates in `[0, 1)` (u to the right, v down). |
| `presenceGrid` | Cells per axis for whole-team presence heat (32), same indexing |
| `buckets` | Labels of time buckets: index 0 = buy phase (before barriers drop), then 0-10s, 10-20s, 20-30s, 30-40s, 40-60s, 60s+ after barriers drop |
| `opPhases` | Labels for operator phases 0-20s, 20-40s, 40s+ |
| `aggressiveShare` | Threshold used for "forward" operator positions (see `attackerShare`) |
| `teams[]` | `{id, name, games, lastDate, circuits[], events[], maps[]}` for every team with at least 3 maps |
| `maps[name]` | `{callouts[], cellCallout[], attackerShare[], image}` |
| `maps[name].callouts[]` | `{name, super, u, v}`; `super` is the site letter or "Mid", "Attacker Side", "Defender Side" |
| `maps[name].cellCallout[]` | For each cell of the 48 grid, the index of the nearest callout |
| `maps[name].attackerShare[]` | For each cell of the 48 grid, the share of all player position samples in the first 20 s that belong to attackers, or `null` when there are fewer than 8 samples (that cut only keeps the array small). The forward rule is stricter: a cell is forward only with a share of `aggressiveShare` or more over at least `forwardMinSamples` (50) samples, and never on the defender side or a site; `maps[name].forward` lists those cells. |
| `abilities[id]` | `{name, agent, slot, category, clears}`. `category` is one of `placeable, recon, smoke, stall, flash, other`. `clears` is a verb when the ability can find or destroy placed utility (`destroys`, `spots` or `suppresses`), else null. |
| `agents[id]` | Display name |

## `teams/<id>.json`

Header: `id, name, lastDate, events[], maps[], players[], abilities[]`.
`players[i] = {id, name, agents: {agentId: rounds}}`. Table rows refer to `events`, `maps`, `players` and
`abilities` by index. `side` is `0 = attacker, 1 = defender`. `cols` repeats the column names of every table.

| Table | Columns | One row counts |
|---|---|---|
| `rounds` | event, map, side, rounds, won | rounds played and won |
| `games` | event, map, games | maps played |
| `playerRounds` | event, map, side, player, rounds | rounds the player played |
| `agentRounds` | event, map, side, player, agent, rounds | rounds the player played on that agent (agent is an id string) |
| `cast` | event, map, side, player, ability, bucket, cell, casts | ability casts by the cast position cell (48 grid) |
| `castRounds` | event, map, side, player, ability, bucket, callout, rounds | rounds with at least one cast from that callout in that bucket |
| `castAny` | event, map, side, player, ability, callout, rounds | rounds with at least one cast from that callout at any time |
| `castRegion` | event, map, side, player, ability, region, rounds | rounds with at least one cast from a callout in that super region (A, B, C, Mid, ...) |
| `abilityRounds` | event, map, side, player, ability, rounds | rounds with at least one cast of the ability anywhere |
| `aim` | map, side, ability, cell, du, dv, n | mean aim direction (unit vector in minimap space) of placeable and recon casts from a cell |
| `pres` | event, map, side, bucket, cell, samples | whole-team position samples (at most 1 per player per second) on the 32 grid |
| `presRounds` | event, map, side, player, bucket, callout, rounds | rounds the player was seen in that callout during that bucket |
| `op` | event, map, side, player, rounds | rounds the player held an Operator when barriers dropped |
| `opHolders` | event, map, side, holders, rounds | rounds by number of Operators the team bought (0, 1, 2 ...) |
| `opPres` | event, map, side, player, bucket, cell, samples | position samples of the player in rounds they held the Operator (48 grid) |
| `opPresRounds` | event, map, side, player, bucket, callout, rounds | Operator rounds the player was seen in that callout during that bucket |
| `opPhase` | event, map, side, player, phase, callout, rounds | Operator rounds the player was seen in that callout during that phase |
| `opPhaseAny` | event, map, side, player, phase, rounds | Operator rounds with any position sample of the player in that phase (the denominator for `opPhase`) |
| `opPhaseAgg` | event, map, side, player, phase, rounds | Defense Operator rounds where the player was seen in a forward cell during that phase |
| `opFwd` | event, map, side, player, phase, callout, rounds | Defense Operator rounds where the player was seen in a forward cell of that callout during that phase |
| `gun` | event, map, side, player, weapon, rounds | rounds the player held a big gun (operator, odin, outlaw, marshal) when barriers dropped |
| `opSeq` | event, map, side, rounds | Operator rounds of the team that directly follow another Operator round on the same side of the same map |
| `opSwitch` | event, map, side, rounds | of those, rounds where the holder(s) differ from the previous Operator round |
| `opKills` | event, map, side, player, bucket, callout, kills | Operator kills by the killer's callout |
| `opOpen` | event, map, side, player, openingKills | first kills of the round made with the Operator |
| `firstKill` / `firstDeath` | event, map, side, player, callout, n | first kill / first death of the round by callout |
| `plant` | event, map, site, bucket, n | plants by site letter and time bucket |
| `matches` | date, event, map, opponent, roundsWon, roundsLost | the maps behind the numbers (evidence list) |

Denominators: for an ability, use the rounds the player spent on the ability's agent (`agentRounds` with
`abilities[id].agent`). For an Operator finding, use `op` (rounds holding the Operator) or `opPhaseAny`.

## Forward cells

A cell of the 48 grid is **forward** for a defender when, across every team in the data, attackers make up at least
35% (`aggressiveShare`) of the position samples in that cell during the first 20 s of a round, over at least 50
samples (`forwardMinSamples`). Cells whose nearest callout is on the defender side (for example Defender Spawn) or is a bomb
site (`A Site`, `B Site`, ...) never count as forward: standing on site is not an aggressive angle. The list is in
`meta.maps[map].forward`.

An Operator player counts as forward in a phase (`opPhaseAgg`, `opFwd`) only when at least `forwardMinSeconds` = 2 of their
position samples in that phase fall in forward cells. Position samples arrive about every 3 s (median 7 per player in the first
20 s), so one teleport or a quick pass-through is not enough. `opFwd` stores the forward callout with the most samples.
