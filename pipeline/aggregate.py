"""Turn the local round cache into aggregate JSON for the web app.

Input : .cache/rounds/*.json.gz (from extract.py, local only), research/valapi/{maps,agents}.json
Output: web/public/data/meta.json and web/public/data/teams/<teamId>.json

Everything written is a count over grid cells, callouts, time buckets or rounds. No per-round or per-event
records leave the local machine, so the published app ships aggregate results only (see README "Data licence").
"""
from __future__ import annotations

import csv
import gzip
import json
import math
import os
import re
import sys
from collections import Counter, defaultdict
from datetime import datetime
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from catalog import CATEGORY_ORDER, CLEARS, category  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
CACHE = ROOT / ".cache" / "rounds"
DATA = Path(os.environ.get("STL_DATA_DIR", ROOT.parent / "research" / "stl-hackathon-2026-grid-starter"))
VALAPI = Path(os.environ.get("VALAPI_DIR", ROOT.parent / "research" / "valapi"))
OUT = ROOT / "web" / "public" / "data"

GRID = 48
PGRID = 32                                 # coarser grid for whole-team presence heat maps
TB_EDGES = [0, 10, 20, 30, 40, 60]           # bucket 0 = buy phase (t < 0), then [0,10), [10,20) ... [60, end]
TB_LABELS = ["Buy phase", "0-10s", "10-20s", "20-30s", "30-40s", "40-60s", "60s+"]
MIN_TEAM_GAMES = 3
AGGRESSIVE_SHARE = 0.35                     # a defender cell is "forward" when attackers fill >= 35% of early samples there
FORWARD_MIN_SAMPLES = 50
FORWARD_MIN_SECONDS = 2                    # forward in a phase needs >= 2 position samples in forward cells (samples arrive about every 3 s), so one teleport or pass-through is not enough
BIG_GUNS = ("operator", "odin", "outlaw", "marshal")                   # ... over at least this many early position samples (all teams)


def tb(t: float) -> int:
    if t < 0:
        return 0
    for i, edge in enumerate(TB_EDGES[1:], start=1):
        if t < edge:
            return i
    return len(TB_EDGES)


def kebab(s: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")


def circuit(event: str) -> str:
    if event.startswith("Game Changers"):
        name = event.split(" - ")[0].replace("Game Changers", "GC").strip()
        return name
    if event.startswith("VCT Americas"):
        return "VCT Americas"
    if event.startswith("VALORANT Masters"):
        return "Masters"
    return event.split(" - ")[0]


def display_name(raw: str, events: list[str]) -> str:
    base = re.sub(r" \(\d\)$", "", raw)
    if base != raw and any(circuit(e).startswith("GC") for e in events) and "GC" not in base.split():
        base += " GC"
    return base


def forward_cells(att_share: list[float | None], cell_callout: list[int | None], callouts: list[dict]) -> set[int]:
    fw = set()
    for c, sh in enumerate(att_share):
        if sh is None or sh < AGGRESSIVE_SHARE:
            continue
        co = callouts[cell_callout[c]] if cell_callout[c] is not None else None
        if co and (co["super"] == "Defender Side" or co["name"].endswith(" Site")):
            continue
        fw.add(c)
    return fw


class MapInfo:
    def __init__(self, m: dict):
        self.name = m["displayName"].lower()
        self.xm, self.ym = m["xMultiplier"], m["yMultiplier"]
        self.xa, self.ya = m["xScalarToAdd"], m["yScalarToAdd"]
        self.callouts = []
        for c in m.get("callouts") or []:
            u, v = self.uv(c["location"]["x"], c["location"]["y"])
            self.callouts.append({"name": f"{c['superRegionName']} {c['regionName']}".replace("Attacker Side ", "Attacker ")
                                  .replace("Defender Side ", "Defender "), "super": c["superRegionName"],
                                  "u": round(u, 4), "v": round(v, 4)})
        # nearest callout for every grid cell
        self.cell_callout = []
        for cy in range(GRID):
            for cx in range(GRID):
                u, v = (cx + 0.5) / GRID, (cy + 0.5) / GRID
                best = min(range(len(self.callouts)),
                           key=lambda i: (self.callouts[i]["u"] - u) ** 2 + (self.callouts[i]["v"] - v) ** 2)
                self.cell_callout.append(best)

    def uv(self, x: float, y: float) -> tuple[float, float]:
        return y * self.xm + self.xa, x * self.ym + self.ya

    def cell(self, x: float, y: float) -> int | None:
        u, v = self.uv(x, y)
        if not (0 <= u < 1 and 0 <= v < 1):
            return None
        return int(v * GRID) * GRID + int(u * GRID)

    def pcell(self, x: float, y: float) -> int | None:
        u, v = self.uv(x, y)
        if not (0 <= u < 1 and 0 <= v < 1):
            return None
        return int(v * PGRID) * PGRID + int(u * PGRID)

    def dir_uv(self, vx: float, vy: float) -> tuple[float, float]:
        du, dv = vy * self.xm, vx * self.ym
        n = math.hypot(du, dv) or 1.0
        return du / n, dv / n


def main() -> None:
    maps = {}
    for m in json.loads((VALAPI / "maps.json").read_text())["data"]:
        if m.get("xMultiplier") and m.get("callouts"):
            maps[m["displayName"].lower()] = MapInfo(m)
    ability_names: dict[str, dict] = {}
    for a in json.loads((VALAPI / "agents.json").read_text())["data"]:
        for ab in a["abilities"]:
            ability_names[kebab(ab["displayName"])] = {"name": ab["displayName"], "agent": kebab(a["displayName"]),
                                                       "slot": ab["slot"]}
    agent_names = {kebab(a["displayName"]): a["displayName"]
                   for a in json.loads((VALAPI / "agents.json").read_text())["data"]}
    with (DATA / "val" / "series.csv").open(newline="", encoding="utf-8") as f:
        series = {r["series_id"]: r for r in csv.DictReader(f)}
    with (DATA / "meta" / "games.csv").open(newline="", encoding="utf-8") as f:
        valid_games = {r["game_id"] for r in csv.DictReader(f) if r["title"] == "val" and r["session_valid"] == "True"}

    # -------- pass 1: per-map attacker share per cell in the first 20 s (used to call a defender spot "aggressive")
    att_cell: dict[str, Counter] = defaultdict(Counter)
    all_cell: dict[str, Counter] = defaultdict(Counter)

    def iter_games():
        for path in sorted(CACHE.glob("*.json.gz")):
            sid = path.name.split(".")[0]
            s = series.get(sid)
            if not s:
                continue
            for g in json.load(gzip.open(path, "rt", encoding="utf-8")):
                if g["game_id"] not in valid_games or g["map"] not in maps or len(g["teams"]) != 2:
                    continue
                g["_event"], g["_date"] = s["event"], s["scheduled_start"][:10]
                yield g

    summary = {"games": 0, "rounds": 0, "dates": []}
    for g in iter_games():
        summary["games"] += 1
        summary["rounds"] += len(g["rounds"])
        summary["dates"].append(g["_date"])
        mi = maps[g["map"]]
        for r in g["rounds"]:
            for pid, samples in r["pos"].items():
                team = g["players"].get(pid, {}).get("team")
                side = r["sides"].get(team)
                for t, x, y in samples:
                    if 0 <= t < 20:
                        c = mi.cell(x, y)
                        if c is not None:
                            all_cell[g["map"]][c] += 1
                            if side == "attacker":
                                att_cell[g["map"]][c] += 1
    print(summary["games"], "valid games", file=sys.stderr)

    att_share = {}
    for name in maps:
        att_share[name] = [(att_cell[name][c] / all_cell[name][c]) if all_cell[name][c] >= FORWARD_MIN_SAMPLES else None
                           for c in range(GRID * GRID)]

    # forward cells: attackers own them early, and they are not the defenders' own spawn or a bomb site
    forward = {}
    for name, mi in maps.items():
        forward[name] = forward_cells(att_share[name], mi.cell_callout, mi.callouts)

    # -------- pass 2: per-team aggregates
    T = defaultdict(lambda: {
        "rounds": Counter(), "roundsWon": Counter(), "games": Counter(), "players": {},
        "playerRounds": Counter(), "agentRounds": Counter(),
        "cast": Counter(), "castRounds": Counter(), "aim": defaultdict(lambda: [0.0, 0.0, 0]),
        "pres": Counter(), "presRounds": Counter(),
        "op": Counter(), "opPres": Counter(), "opPresRounds": Counter(), "castAny": Counter(), "castRegion": Counter(), "abilityRounds": Counter(), "opPhase": Counter(), "opPhaseAny": Counter(),
        "opPhaseAgg": Counter(), "opFwd": Counter(), "gun": Counter(), "opSeq": Counter(), "opSwitch": Counter(), "opKills": Counter(), "opOpen": Counter(),
        "opHolder": Counter(), "firstDeath": Counter(), "firstKill": Counter(), "plant": Counter(),
        "matches": [], "name": None, "events": Counter(), "lastDate": "",
    })
    for g in iter_games():
        mi = maps[g["map"]]
        ev = g["_event"]
        for team_id, team_name in g["teams"].items():
            D = T[team_id]
            D["name"] = team_name.strip()
            D["events"][ev] += 1
            D["lastDate"] = max(D["lastDate"], g["_date"])
            D["games"][(ev, g["map"])] += 1
            opp = next((n for i, n in g["teams"].items() if i != team_id), "?")
            won = sum(1 for r in g["rounds"] if r["winner"] == team_id)
            lost = sum(1 for r in g["rounds"] if r["winner"] and r["winner"] != team_id)
            D["matches"].append([g["_date"], ev, g["map"], opp.strip(), won, lost])
            mine = {pid for pid, p in g["players"].items() if p.get("team") == team_id}
            for pid in mine:
                p = g["players"][pid]
                D["players"].setdefault(pid, {"name": (p.get("name") or "?").strip(), "agents": Counter()})
            prev_holders = {}
            for r in sorted(g["rounds"], key=lambda r: r["n"]):
                side = r["sides"].get(team_id)
                if side not in ("attacker", "defender"):
                    continue
                key = (ev, g["map"], side)
                D["rounds"][key] += 1
                if r["winner"] == team_id:
                    D["roundsWon"][key] += 1
                # op holder at the end of the buy phase
                holders = [pid for pid in mine if (r["loadout"].get(pid) or [None])[0] == "operator"]
                for pid in mine:
                    agent = g["players"][pid].get("agent") or "?"
                    D["players"][pid]["agents"][agent] += 1
                    D["playerRounds"][(ev, g["map"], side, pid)] += 1
                    D["agentRounds"][(ev, g["map"], side, pid, agent)] += 1
                    if pid in holders:
                        D["op"][(ev, g["map"], side, pid)] += 1
                D["opHolder"][(ev, g["map"], side, len(holders))] += 1
                for pid in mine:
                    w = (r["loadout"].get(pid) or [None])[0]
                    if w in BIG_GUNS:
                        D["gun"][(ev, g["map"], side, pid, w)] += 1
                # Operator hand-offs: consecutive Operator rounds of this team on this side, and how often the holder changed
                if holders:
                    ph_ = prev_holders.get(side)
                    if ph_:
                        D["opSeq"][(ev, g["map"], side)] += 1
                        if set(ph_) != set(holders):
                            D["opSwitch"][(ev, g["map"], side)] += 1
                    prev_holders[side] = holders
                # casts
                seen_cast_rounds = set()
                seen_cast_any = set()
                for c in r["casts"]:
                    t, pid, ability, slot, x, y, z, vx, vy, vz, q, ingrid = c
                    if pid not in mine or not ability:
                        continue
                    cell = mi.cell(x, y)
                    if cell is None:
                        continue
                    b = tb(t)
                    D["cast"][(ev, g["map"], side, pid, ability, b, cell)] += 1
                    co = mi.cell_callout[cell]
                    seen_cast_rounds.add((ev, g["map"], side, pid, ability, b, co))
                    seen_cast_any.add((ev, g["map"], side, pid, ability, co))
                    if category(ability) not in ("placeable", "recon"):
                        continue
                    du, dv = mi.dir_uv(vx, vy)
                    a = D["aim"][(g["map"], side, ability, cell)]
                    a[0] += du
                    a[1] += dv
                    a[2] += 1
                for k in seen_cast_rounds:
                    D["castRounds"][k] += 1
                for k in seen_cast_any:
                    D["castAny"][k] += 1
                for k in {k[:5] for k in seen_cast_any}:
                    D["abilityRounds"][k] += 1
                for k in {k[:5] + (mi.callouts[k[5]]["super"],) for k in seen_cast_any}:
                    D["castRegion"][k] += 1
                # positions
                seen_pres = set()
                seen_op = set()
                seen_phase = set()
                seen_phase_any = set()
                fwd_n = defaultdict(Counter)
                fwd_cells = forward[g["map"]]
                for pid, samples in r["pos"].items():
                    if pid not in mine:
                        continue
                    is_op = pid in holders
                    for t, x, y in samples:
                        if r.get("dur") is not None and t > r["dur"]:
                            continue
                        cell = mi.cell(x, y)
                        if cell is None:
                            continue
                        b = tb(t)
                        co = mi.cell_callout[cell]
                        D["pres"][(ev, g["map"], side, b, mi.pcell(x, y))] += 1
                        seen_pres.add((ev, g["map"], side, pid, b, co))
                        if is_op:
                            D["opPres"][(ev, g["map"], side, pid, b, cell)] += 1
                            seen_op.add((ev, g["map"], side, pid, b, co))
                            if t >= 0:
                                ph = 0 if t < 20 else 1 if t < 40 else 2
                                seen_phase.add((ev, g["map"], side, pid, ph, co))
                                seen_phase_any.add((ev, g["map"], side, pid, ph))
                                if side == "defender" and cell in fwd_cells:
                                    fwd_n[(ev, g["map"], side, pid, ph)][co] += 1
                for k in seen_pres:
                    D["presRounds"][k] += 1
                for k in seen_op:
                    D["opPresRounds"][k] += 1
                for k in seen_phase:
                    D["opPhase"][k] += 1
                for k in seen_phase_any:
                    D["opPhaseAny"][k] += 1
                for k, per in fwd_n.items():
                    if sum(per.values()) >= FORWARD_MIN_SECONDS:
                        D["opPhaseAgg"][k] += 1
                        D["opFwd"][k + (per.most_common(1)[0][0],)] += 1
                # kills
                first = True
                for k in sorted(r["kills"], key=lambda k: k[0]):
                    t, killer, victim, weapon, kpos, vpos = k
                    if killer in mine and weapon == "operator" and kpos:
                        cell = mi.cell(*kpos)
                        if cell is not None:
                            D["opKills"][(ev, g["map"], side, killer, tb(t), mi.cell_callout[cell])] += 1
                            if first:
                                D["opOpen"][(ev, g["map"], side, killer)] += 1
                    if first:
                        if killer in mine and kpos:
                            cell = mi.cell(*kpos)
                            if cell is not None:
                                D["firstKill"][(ev, g["map"], side, killer, mi.cell_callout[cell])] += 1
                        if victim in mine and vpos:
                            cell = mi.cell(*vpos)
                            if cell is not None:
                                D["firstDeath"][(ev, g["map"], side, victim, mi.cell_callout[cell])] += 1
                    first = False
                if r.get("plant") and side == "attacker" and r["plant"][1] is not None:
                    cell = mi.cell(r["plant"][1], r["plant"][2])
                    if cell is not None:
                        site = mi.callouts[mi.cell_callout[cell]]["super"]
                        D["plant"][(ev, g["map"], site, tb(r["plant"][0]))] += 1

    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "teams").mkdir(exist_ok=True)
    teams_meta = []
    abilities_used: set[str] = set()
    # GRID marks sister teams of one org as "Name (1)" / "Name (2)"; show "Name" and "Name GC" instead
    display = {}
    for D in T.values():
        raw = D["name"] or ""
        display[raw] = display_name(raw, list(D["events"]))
    clean = lambda n: display.get(n, re.sub(r" \(\d\)$", "", n or ""))
    for team_id, D in T.items():
        n_games = sum(D["games"].values())
        if n_games < MIN_TEAM_GAMES:
            continue
        events = sorted(D["events"])
        maps_used = sorted({k[1] for k in D["games"]})
        players = sorted(D["players"].items(), key=lambda kv: -sum(kv[1]["agents"].values()))
        pidx = {pid: i for i, (pid, _) in enumerate(players)}
        abil = sorted({k[4] for k in D["cast"]})
        abilities_used.update(abil)
        aidx = {a: i for i, a in enumerate(abil)}
        eidx = {e: i for i, e in enumerate(events)}
        midx = {m: i for i, m in enumerate(maps_used)}
        sidx = {"attacker": 0, "defender": 1}

        def K(ev, m, side):
            return [eidx[ev], midx[m], sidx[side]]
        out = {
            "id": team_id, "name": clean(D["name"]), "lastDate": D["lastDate"], "events": events, "maps": maps_used,
            "players": [{"id": pid, "name": p["name"], "agents": dict(p["agents"].most_common())} for pid, p in players],
            "abilities": abil,
            "cols": {
                "rounds": ["event", "map", "side", "rounds", "won"],
                "games": ["event", "map", "games"],
                "playerRounds": ["event", "map", "side", "player", "rounds"],
                "agentRounds": ["event", "map", "side", "player", "agent", "rounds"],
                "cast": ["event", "map", "side", "player", "ability", "bucket", "cell", "casts"],
                "castRounds": ["event", "map", "side", "player", "ability", "bucket", "callout", "rounds"],
                "aim": ["map", "side", "ability", "cell", "du", "dv", "n"],
                "pres": ["event", "map", "side", "bucket", "cell", "samples"],
                "presRounds": ["event", "map", "side", "player", "bucket", "callout", "rounds"],
                "op": ["event", "map", "side", "player", "rounds"],
                "opHolders": ["event", "map", "side", "holders", "rounds"],
                "opPres": ["event", "map", "side", "player", "bucket", "cell", "samples"],
                "opPresRounds": ["event", "map", "side", "player", "bucket", "callout", "rounds"],
                "castAny": ["event", "map", "side", "player", "ability", "callout", "rounds"],
                "castRegion": ["event", "map", "side", "player", "ability", "region", "rounds"],
                "abilityRounds": ["event", "map", "side", "player", "ability", "rounds"],
                "opPhase": ["event", "map", "side", "player", "phase", "callout", "rounds"],
                "opPhaseAny": ["event", "map", "side", "player", "phase", "rounds"],
                "opPhaseAgg": ["event", "map", "side", "player", "phase", "rounds"],
                "opFwd": ["event", "map", "side", "player", "phase", "callout", "rounds"],
                "gun": ["event", "map", "side", "player", "weapon", "rounds"],
                "opSeq": ["event", "map", "side", "rounds"],
                "opSwitch": ["event", "map", "side", "rounds"],
                "opKills": ["event", "map", "side", "player", "bucket", "callout", "kills"],
                "opOpen": ["event", "map", "side", "player", "openingKills"],
                "firstKill": ["event", "map", "side", "player", "callout", "n"],
                "firstDeath": ["event", "map", "side", "player", "callout", "n"],
                "plant": ["event", "map", "site", "bucket", "n"],
                "matches": ["date", "event", "map", "opponent", "roundsWon", "roundsLost"],
            },
            "rounds": [K(*k) + [n, D["roundsWon"][k]] for k, n in D["rounds"].items()],
            "games": [[eidx[e], midx[m], n] for (e, m), n in D["games"].items()],
            "playerRounds": [K(e, m, s) + [pidx[p], n] for (e, m, s, p), n in D["playerRounds"].items()],
            "agentRounds": [K(e, m, s) + [pidx[p], a, n] for (e, m, s, p, a), n in D["agentRounds"].items()],
            "cast": [K(e, m, s) + [pidx[p], aidx[a], b, c, n] for (e, m, s, p, a, b, c), n in D["cast"].items()],
            "castRounds": [K(e, m, s) + [pidx[p], aidx[a], b, co, n]
                           for (e, m, s, p, a, b, co), n in D["castRounds"].items()],
            "aim": [[midx[m], sidx[s], aidx[a], c, round(v[0] / v[2], 2), round(v[1] / v[2], 2), v[2]]
                    for (m, s, a, c), v in D["aim"].items() if v[2] >= 2],
            "pres": [K(e, m, s) + [b, c, n] for (e, m, s, b, c), n in D["pres"].items()],
            "presRounds": [K(e, m, s) + [pidx[p], b, co, n] for (e, m, s, p, b, co), n in D["presRounds"].items()],
            "op": [K(e, m, s) + [pidx[p], n] for (e, m, s, p), n in D["op"].items()],
            "opHolders": [K(e, m, s) + [h, n] for (e, m, s, h), n in D["opHolder"].items()],
            "opPres": [K(e, m, s) + [pidx[p], b, c, n] for (e, m, s, p, b, c), n in D["opPres"].items()],
            "opPresRounds": [K(e, m, s) + [pidx[p], b, co, n] for (e, m, s, p, b, co), n in D["opPresRounds"].items()],
            "abilityRounds": [K(e, m, s) + [pidx[p], aidx[a], n] for (e, m, s, p, a), n in D["abilityRounds"].items()],
            "castAny": [K(e, m, s) + [pidx[p], aidx[a], co, n] for (e, m, s, p, a, co), n in D["castAny"].items()],
            "castRegion": [K(e, m, s) + [pidx[p], aidx[a], rg, n] for (e, m, s, p, a, rg), n in D["castRegion"].items()],
            "opPhase": [K(e, m, s) + [pidx[p], ph, co, n] for (e, m, s, p, ph, co), n in D["opPhase"].items()],
            "opPhaseAny": [K(e, m, s) + [pidx[p], ph, n] for (e, m, s, p, ph), n in D["opPhaseAny"].items()],
            "opPhaseAgg": [K(e, m, s) + [pidx[p], ph, n] for (e, m, s, p, ph), n in D["opPhaseAgg"].items()],
            "opFwd": [K(e, m, s) + [pidx[p], ph, co, n] for (e, m, s, p, ph, co), n in D["opFwd"].items()],
            "gun": [K(e, m, s) + [pidx[p], w, n] for (e, m, s, p, w), n in D["gun"].items()],
            "opSeq": [K(e, m, s) + [n] for (e, m, s), n in D["opSeq"].items()],
            "opSwitch": [K(e, m, s) + [n] for (e, m, s), n in D["opSwitch"].items()],
            "opKills": [K(e, m, s) + [pidx[p], b, co, n] for (e, m, s, p, b, co), n in D["opKills"].items()],
            "opOpen": [K(e, m, s) + [pidx[p], n] for (e, m, s, p), n in D["opOpen"].items()],
            "firstKill": [K(e, m, s) + [pidx[p], co, n] for (e, m, s, p, co), n in D["firstKill"].items()],
            "firstDeath": [K(e, m, s) + [pidx[p], co, n] for (e, m, s, p, co), n in D["firstDeath"].items()],
            "plant": [[eidx[e], midx[m], site, b, n] for (e, m, site, b), n in D["plant"].items()],
            "matches": sorted(([*m[:3], clean(m[3]), *m[4:]] for m in D["matches"]), reverse=True),
        }
        (OUT / "teams" / f"{team_id}.json").write_text(json.dumps(out, separators=(",", ":")), encoding="utf-8")
        teams_meta.append({"id": team_id, "name": clean(D["name"]), "games": n_games, "lastDate": D["lastDate"],
                           "circuits": sorted({circuit(e) for e in events}), "events": events, "maps": maps_used})
    maps_meta = {}
    for name, mi in maps.items():
        share = []
        for c in range(GRID * GRID):
            tot = all_cell[name][c]
            share.append(round(att_cell[name][c] / tot, 2) if tot >= FORWARD_MIN_SAMPLES else None)
        maps_meta[name] = {"callouts": mi.callouts, "cellCallout": mi.cell_callout, "attackerShare": share, "forward": sorted(forward[name]),
                           "image": f"maps/{name}.png"}
    meta = {
        "built": datetime.now().strftime("%Y-%m-%d"),
        "source": "GRID official esports data (Sky's The Limit 2026 hackathon starter) and ability supplement, aggregated",
        "games": summary["games"],
        "rounds": summary["rounds"],
        "dateRange": [min(summary["dates"]), max(summary["dates"])],
        "grid": GRID, "presenceGrid": PGRID, "aggressiveShare": AGGRESSIVE_SHARE, "forwardMinSamples": FORWARD_MIN_SAMPLES, "forwardMinSeconds": FORWARD_MIN_SECONDS, "opPhases": ["0-20s", "20-40s", "40s+"], "buckets": TB_LABELS,
        "teams": sorted(teams_meta, key=lambda t: (t["circuits"][0], t["name"])),
        "maps": maps_meta,
        "abilities": {a: {**ability_names.get(a, {"name": a.replace("-", " ").title(), "agent": None, "slot": None}),
                          "category": category(a), "clears": CLEARS.get(a)} for a in sorted(abilities_used | set(CLEARS))},
        "agents": agent_names,
        "categories": CATEGORY_ORDER,
    }
    (OUT / "meta.json").write_text(json.dumps(meta, separators=(",", ":")), encoding="utf-8")
    print(len(teams_meta), "team files;", meta["games"], "games;", meta["rounds"], "rounds", file=sys.stderr)


if __name__ == "__main__":
    main()
