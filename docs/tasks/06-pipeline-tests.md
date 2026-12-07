# Task 06: unit tests for the Python pipeline

Read `.junie/guidelines.md`, `docs/DATA.md` (sections on time buckets and forward cells) and `pipeline/aggregate.py` first.

## Goal
The pipeline has no tests. Add stdlib `unittest` tests (no pytest, no new dependencies) in `pipeline/tests/`, runnable with
`python3.14 -m unittest discover -s pipeline/tests` from the repo root. Python 3.14 is at
`~/.local/share/uv/python/cpython-3.14.3-linux-x86_64-gnu/bin/python3.14`. Tests must use small synthetic inputs only, never the GRID data.

## Refactor allowed (behaviour must not change)
Move two pieces of inline logic in `aggregate.py` into small pure module-level functions so they can be tested:
- `display_name(raw: str, events: list[str]) -> str` - the "Name (1)" / "Name (2)" clean-up (add " GC" for Game Changers teams).
- `forward_cells(att_share: list[float | None], cell_callout: list[int | None], callouts: list[dict]) -> set[int]` - the forward cell rule
  (share >= AGGRESSIVE_SHARE, not defender side, not a bomb site).
Use them from `main()` exactly where the inline code was.

## Tests to write
- `tb()`: buy phase (negative), each bucket edge (0, 10, 20, 30, 40, 60) and a late time.
- `circuit()`: a VCT, a Game Changers and a Masters event name.
- `MapInfo.cell` / `uv` with a fake map (xMultiplier etc.): a point inside, a point outside the image.
- `display_name`: "MIBR (1)" with a VCT event, "GIANTX (2)" with a GC event, a name without suffix, a name already containing "GC".
- `forward_cells`: a cell over the threshold, under it, `None` share, defender side, a bomb site.
- `category()` and `CLEARS` in `catalog.py`: Cyber Cage is a smoke, Trapwire is placeable, Haunt and Recon Bolt are not in `CLEARS`.

## Check that behaviour did not change
Before the refactor, save `sha256sum web/public/data/meta.json`. After it, rerun `python3.14 pipeline/aggregate.py` (about 40 s; it reads
local GRID data that is already on disk) and compare: `meta.json` must be identical except the `built` date. Report the comparison.

## Scope
`pipeline/aggregate.py` (only the two extractions), new files under `pipeline/tests/`. Nothing in `web/`.
