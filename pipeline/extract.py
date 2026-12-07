"""Stream every VALORANT GRID series feed (plus its ability supplement) once and cache compact round records.

Input : $STL_DATA_DIR (default ../research/stl-hackathon-2026-grid-starter), read-only.
Output: .cache/rounds/<seriesId>.json.gz  (local only and git-ignored, because it is derived from licensed data)

One record per game (map) with its rounds. Per round we keep:
  - sides, winner, win type, plant (time, position)
  - each player's loadout at the end of the buy phase (primary weapon, armor, credits)
  - player positions sampled at most once per second from the start of the buy phase to the end of the round
  - kills (time, killer, victim, weapon, both positions)
  - ability casts from the supplement (time, precise 3D position, aim vector, quality)
Times are seconds relative to the end of the buy phase (round time 0 = barriers drop). Buy-phase casts are negative.

Python 3.14+ (compression.zstd). No third-party packages.
"""
from __future__ import annotations

import csv
import gzip
import json
import os
import sys
import time
from compression import zstd
from concurrent.futures import ProcessPoolExecutor
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = Path(os.environ.get("STL_DATA_DIR", ROOT.parent / "research" / "stl-hackathon-2026-grid-starter"))
OUT = ROOT / ".cache" / "rounds"

PRIMARY_ORDER = ["operator", "odin", "outlaw", "marshal", "vandal", "phantom", "guardian", "bulldog", "ares",
                 "judge", "bucky", "spectre", "stinger", "sheriff", "ghost", "frenzy", "shorty", "bandit", "classic"]


def ts(s: str) -> float:
    return datetime.fromisoformat(s.replace("Z", "+00:00")).timestamp()


def primary(items: list[dict]) -> tuple[str | None, str | None]:
    names = {i.get("id") or (i.get("name") or "").lower() for i in items}
    weapon = next((w for w in PRIMARY_ORDER if w in names), None)
    armor = "heavy" if "heavyshield" in names or "heavyShield" in names else \
        "light" if "lightshield" in names or "lightShield" in names else \
        "regen" if any("regen" in (n or "").lower() for n in names) else None
    return weapon, armor


def extract_series(sid: str, feed: Path, supp: Path | None) -> list[dict]:
    games: dict[str, dict] = {}
    rolled_back: set[str] = set()
    cur_game: str | None = None
    cur_round: dict | None = None
    session = 0
    last_sample: dict[str, float] = {}

    def round_rel(t: float) -> float:
        return t  # absolute for now, converted to round time once the buy phase end is known

    for line in zstd.open(feed, "rt", encoding="utf-8"):
        env = json.loads(line)
        t_abs = ts(env["occurredAt"])
        for ev in env["events"]:
            typ = ev["type"]
            if typ == "grid-started-feed":
                session += 1
            if session > 1:
                continue
            ss = ev.get("seriesState") or {}
            gl = ss.get("games") or []
            if gl:
                cur_game = gl[-1].get("id") or cur_game
            if typ == "series-!started-game":
                rolled_back.add(gl[-1]["id"] if gl else cur_game)
                continue
            if cur_game is None:
                continue
            g = games.setdefault(cur_game, {"game_id": cur_game, "series_id": sid, "rounds": [], "players": {},
                                            "teams": {}, "map": None, "patch": None})
            if typ == "game-started-round":
                st = ev["actor"].get("state") or {}
                if st.get("map"):
                    g["map"] = st["map"]["name"]
                    g["bounds"] = st["map"].get("bounds")
                if st.get("titleVersion"):
                    g["patch"] = st["titleVersion"].get("name")
                seg = (ev["actor"].get("stateDelta") or {}).get("segments") or [{}]
                n = seg[-1].get("sequenceNumber")
                cur_round = {"n": n, "_tbuy": t_abs, "_t0": None, "sides": {}, "loadout": {}, "pos": {},
                             "kills": [], "plant": None, "winner": None, "winType": None, "casts": []}
                # a round that restarts (technical) replaces the earlier copy
                g["rounds"] = [r for r in g["rounds"] if r["n"] != n]
                g["rounds"].append(cur_round)
                last_sample.clear()
                for team in st.get("teams") or []:
                    g["teams"][team["id"]] = team.get("name")
                    cur_round["sides"][team["id"]] = team.get("side")
                    for p in team.get("players") or []:
                        info = g["players"].setdefault(p["id"], {"name": p.get("name"), "team": team["id"]})
                        if p.get("character"):
                            info["agent"] = p["character"].get("id") or p["character"].get("name")
            elif typ == "round-ended-freezetime" and cur_round is not None:
                cur_round["_t0"] = t_abs
                games_full = ss.get("games") or []
                for team in (games_full[-1].get("teams") if games_full else []) or []:
                    cur_round["sides"][team["id"]] = team.get("side")
                    for p in team.get("players") or []:
                        inv = (p.get("inventory") or {}).get("items") or []
                        weapon, armor = primary(inv)
                        cur_round["loadout"][p["id"]] = [weapon, armor, p.get("money"), p.get("loadoutValue")]
                        if p.get("character"):
                            g["players"].setdefault(p["id"], {"name": p.get("name"), "team": team["id"]})["agent"] = \
                                p["character"].get("id")
            elif typ == "player-killed-player" and cur_round is not None:
                a, tg = ev.get("actor") or {}, ev.get("target") or {}
                ap = ((a.get("state") or {}).get("game") or {}).get("position")
                tp = ((tg.get("state") or {}).get("game") or {}).get("position")
                wk = ((a.get("stateDelta") or {}).get("round") or {}).get("weaponKills") or {}
                weapon = next(iter(wk), None)
                cur_round["kills"].append([round_rel(t_abs), a.get("id"), tg.get("id"), weapon,
                                           [round(ap["x"]), round(ap["y"])] if ap else None,
                                           [round(tp["x"]), round(tp["y"])] if tp else None])
            elif typ == "player-completed-plantBomb" and cur_round is not None:
                pos = (((ev.get("actor") or {}).get("state") or {}).get("game") or {}).get("position")
                cur_round["plant"] = [round_rel(t_abs), round(pos["x"]) if pos else None, round(pos["y"]) if pos else None,
                                      (ev.get("actor") or {}).get("id")]
            elif typ == "team-won-round" and cur_round is not None:
                cur_round["winner"] = ev["actor"]["id"]
                cur_round["winType"] = (((ev["actor"].get("stateDelta") or {}).get("round")) or {}).get("winType")
                cur_round["_tend"] = t_abs
            # position samples: every event carrying the current game's teams
            if cur_round is not None and gl and gl[-1].get("teams") and cur_round.get("winner") is None:
                rel = round_rel(t_abs)
                for team in gl[-1]["teams"]:
                    for p in team.get("players") or []:
                        pos = p.get("position")
                        if not pos:
                            continue
                        if t_abs - last_sample.get(p["id"], 0) >= 1.0:
                            last_sample[p["id"]] = t_abs
                            cur_round["pos"].setdefault(p["id"], []).append([rel, round(pos["x"]), round(pos["y"])])
    for gid in rolled_back:
        games.pop(gid, None)
    # supplement casts
    if supp and supp.exists():
        windows = []
        for g in games.values():
            for r in g["rounds"]:
                windows.append((r["_tbuy"], r.get("_tend") or r["_tbuy"] + 200, g["game_id"], r))
        for line in zstd.open(supp, "rt", encoding="utf-8"):
            c = json.loads(line)
            g = games.get(c["game_id"])
            if not g:
                continue
            t = ts(c["occurred_at"])
            r = next((w[3] for w in windows if w[2] == c["game_id"] and w[0] <= t <= w[1] + 3), None)
            if r is None:
                continue
            q = c.get("quality")
            src = c.get("interpolated")
            if q == "gap_exceeded":
                fb, fa = c.get("frame_before"), c.get("frame_after")
                src = min([f for f in (fb, fa) if f], key=lambda f: abs(f["offset_ms"]), default=None)
            if not src:
                continue
            p, v = src["position"], src["view"]
            r["casts"].append([t, c["player_id"], c["ability"], c["slot"],
                               round(p["x"]), round(p["y"]), round(p["z"]),
                               round(v["x"], 3), round(v["y"], 3), round(v["z"], 3), q, 1 if c["in_grid"] else 0])
    out = []
    for g in games.values():
        if not g["rounds"] or not g["map"]:
            continue
        for r in g["rounds"]:
            base = r.get("_t0") or r["_tbuy"]
            for k in r["kills"]:
                k[0] = round(k[0] - base, 1)
            if r["plant"]:
                r["plant"][0] = round(r["plant"][0] - base, 1)
            for c in r["casts"]:
                c[0] = round(c[0] - base, 1)
            r["casts"].sort(key=lambda c: c[0])
            for samples in r["pos"].values():
                for smp in samples:
                    smp[0] = round(smp[0] - base, 1)
            r["buy"] = round((r["_t0"] - r["_tbuy"]), 1) if r.get("_t0") else None
            r["dur"] = round(r["_tend"] - (r.get("_t0") or r["_tbuy"]), 1) if r.get("_tend") else None
            for k in ("_tbuy", "_t0", "_tend"):
                r.pop(k, None)
        g["rounds"].sort(key=lambda r: r["n"])
        out.append(g)
    return out


def work(args: tuple[str, str, str | None]) -> tuple[str, int, int]:
    sid, feed, supp = args
    dest = OUT / f"{sid}.json.gz"
    if dest.exists():
        return sid, -1, 0
    games = extract_series(sid, DATA / feed, DATA / supp if supp else None)
    tmp = dest.with_suffix(".tmp")
    with gzip.open(tmp, "wt", encoding="utf-8") as f:
        json.dump(games, f, separators=(",", ":"))
    tmp.rename(dest)
    return sid, len(games), sum(len(g["rounds"]) for g in games)


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    with (DATA / "val" / "series.csv").open(newline="", encoding="utf-8") as f:
        rows = list(csv.DictReader(f))
    only = set(sys.argv[1:])
    jobs = [(r["series_id"], r["file"], r.get("ability_supplement") or None) for r in rows
            if not only or r["series_id"] in only]
    workers = int(os.environ.get("WORKERS", "3"))
    t0 = time.time()
    done = 0
    with ProcessPoolExecutor(max_workers=workers) as ex:
        for sid, ng, nr in ex.map(work, jobs, chunksize=1):
            done += 1
            if done % 25 == 0 or only:
                print(f"{done}/{len(jobs)} {sid} games={ng} rounds={nr} {time.time() - t0:.0f}s", file=sys.stderr)
    print(f"finished {done} series in {time.time() - t0:.0f}s", file=sys.stderr)


if __name__ == "__main__":
    main()
