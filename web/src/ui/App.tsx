import { useEffect, useMemo, useState } from 'react';
import { loadMeta, loadTeam } from '../lib/load';
import {
  operatorHeat,
  operatorProfile,
  opHolders,
  presenceHeat,
  roundsPlayed,
  utilityFindings,
  utilityHeat,
  type OpPlayer,
  type UtilityFinding,
} from '../lib/query';
import { clearOptions } from '../lib/counter';
import { setupSpots } from '../lib/setup';
import { forwardSpots, type ForwardSpot } from '../lib/operator';
import { interval, isLowSample } from '../lib/evidence';
import { regionShare } from '../lib/region';
import { latestYear, latestYearEvents } from '../lib/period';
import type { Category, Filters, Meta, Side, TeamData } from '../lib/types';
import { MapView, type Arrow, type Pin } from './MapView';
import { Clock } from './Clock';
import { TeamPicker } from './TeamPicker';
import { plural, pct, sideWord } from './format';

type Lens = 'utility' | 'operator' | 'setup';
const US_DEFAULT = '79'; // Cloud9 (VCT Americas)
const US_GC = '3429'; // Cloud9 GC (Game Changers NA)
// Placed utility that damage can destroy (from ability descriptions). Anything else gets spot/suppress answers only.
const DESTROYABLE = new Set(['trapwire', 'spycam', 'alarmbot', 'turret', 'nanoswarm', 'arc-rose', 'trademark', 'sonic-sensor', 'barrier-mesh', 'barrier-orb']);
const CATS: { id: Category | 'all'; label: string }[] = [
  { id: 'all', label: 'All utility' },
  { id: 'placeable', label: 'Placeable' },
  { id: 'recon', label: 'Recon' },
  { id: 'smoke', label: 'Smokes' },
  { id: 'stall', label: 'Stall' },
  { id: 'flash', label: 'Flashes' },
];

interface UrlState {
  team?: string;
  map?: string;
  side?: Side;
  lens?: Lens;
  period?: 'recent' | 'all';
}

function readHash(): UrlState {
  const q = new URLSearchParams(location.hash.slice(1));
  const side = q.get('side');
  return {
    team: q.get('team') ?? undefined,
    map: q.get('map') ?? undefined,
    side: side === 'attack' ? 0 : side === 'defense' ? 1 : undefined,
    lens: (q.get('lens') as Lens | null) ?? undefined,
    period: (q.get('period') as 'recent' | 'all' | null) ?? undefined,
  };
}

export function App() {
  const initial = useMemo(readHash, []);
  const [meta, setMeta] = useState<Meta | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [teamId, setTeamId] = useState<string | null>(initial.team ?? null);
  const [team, setTeam] = useState<TeamData | null>(null);
  const [us, setUs] = useState<TeamData | null>(null);
  const [usGc, setUsGc] = useState<TeamData | null>(null);
  const [mapName, setMapName] = useState<string | null>(initial.map ?? null);
  const [side, setSide] = useState<Side>(initial.side ?? 1);
  const [lens, setLens] = useState<Lens>(initial.lens ?? 'utility');
  const [period, setPeriod] = useState<'recent' | 'all'>(initial.period ?? 'recent');
  const [player, setPlayer] = useState<string | null>(null);
  const [cat, setCat] = useState<Category | 'all'>('placeable');
  const [bucket, setBucket] = useState<number | null>(null);
  const [picked, setPicked] = useState<number>(0);
  const [picker, setPicker] = useState(false);
  const [showMatches, setShowMatches] = useState(false);

  useEffect(() => {
    loadMeta().then(setMeta, (e: Error) => setError(e.message));
    loadTeam(US_DEFAULT).then(setUs, () => setUs(null));
    loadTeam(US_GC).then(setUsGc, () => setUsGc(null));
  }, []);

  // default opponent: Cloud9's most frequent recent opponent that has its own file
  useEffect(() => {
    if (!meta || teamId || !us) return;
    const counts = new Map<string, number>();
    for (const m of us.matches.slice(0, 40)) counts.set(m[3], (counts.get(m[3]) ?? 0) + 1);
    // most frequent opponent, ties broken by how much data the opponent has; skip thin samples
    const ranked = [...counts.entries()]
      .map(([name, n]) => ({ n, t: meta.teams.find((t) => t.name === name) }))
      .filter((x) => x.t && x.t.games >= 20)
      .sort((a, b) => b.n - a.n || b.t!.games - a.t!.games);
    const hit = ranked[0]?.t;
    setTeamId(hit?.id ?? meta.teams[0].id);
  }, [meta, us, teamId]);

  useEffect(() => {
    if (!teamId) return;
    setTeam(null);
    loadTeam(teamId).then(setTeam, (e: Error) => setError(e.message));
  }, [teamId]);

  const periodEvents = useMemo(() => (team ? (period === 'recent' ? latestYearEvents(team) : team.events) : []), [team, period]);
  // events a coach switched off (a rough patch filter: events are a few weeks long)
  const [offEvents, setOffEvents] = useState<string[]>([]);
  useEffect(() => setOffEvents([]), [team, period]);
  const events = useMemo(() => periodEvents.filter((e) => !offEvents.includes(e)), [periodEvents, offEvents]);

  // maps ordered by games in the period
  const mapsRanked = useMemo(() => {
    if (!team) return [];
    const g = new Map<string, number>();
    for (const [e, m, n] of team.games) {
      if (!events.includes(team.events[e])) continue;
      const name = team.maps[m];
      g.set(name, (g.get(name) ?? 0) + n);
    }
    return [...g.entries()].sort((a, b) => b[1] - a[1]);
  }, [team, events]);

  useEffect(() => {
    if (!team || !mapsRanked.length) return;
    if (!mapName || !mapsRanked.some(([m]) => m === mapName)) setMapName(mapsRanked[0][0]);
  }, [team, mapsRanked, mapName]);

  useEffect(() => {
    setPicked(0);
  }, [teamId, mapName, side, lens, period, player, cat]);
  useEffect(() => {
    setPlayer(null);
  }, [teamId]);

  useEffect(() => {
    if (!teamId || !mapName) return;
    const q = new URLSearchParams({ team: teamId, map: mapName, side: side ? 'defense' : 'attack', lens, period });
    history.replaceState(null, '', `#${q.toString()}`);
  }, [teamId, mapName, side, lens, period]);

  const filters: Filters | null = useMemo(
    () =>
      mapName
        ? {
            map: mapName,
            side,
            events,
            players: player ? [player] : [],
            buckets: bucket == null ? [] : [bucket],
            categories: cat === 'all' ? [] : [cat],
          }
        : null,
    [mapName, side, events, player, bucket, cat],
  );

  if (error) return <div className="state">Could not load data: {error}</div>;
  if (!meta || !team || !filters || !mapName) return <div className="state">Loading scouting data...</div>;
  const played = roundsPlayed(team, { ...filters, players: [] });
  const isUs = team.id === us?.id || team.id === usGc?.id;
  // answer as the Cloud9 roster that plays in the opponent's circuit: Game Changers opponents get Cloud9 GC
  const teamMeta = meta.teams.find((t) => t.id === team.id);
  const isGc = !!teamMeta && teamMeta.circuits.every((c) => c.startsWith('GC'));
  const answer = isGc ? usGc : us;

  return (
    <div className="app">
      <header className="top">
        <div className="brand">
          Prefire<span>for Cloud9</span>
        </div>
        <button className="team-btn" onClick={() => setPicker(true)} aria-label="Change team">
          <span className="team-kicker">{isUs ? 'Self-scout' : 'Opponent'}</span>
          <span className="team-name">{team.name}</span>
          <span className="chev" aria-hidden="true">
            ▾
          </span>
        </button>
        <div className="top-right">
          <div className="seg" role="tablist" aria-label="Period">
            <button className={period === 'recent' ? 'on' : ''} onClick={() => setPeriod('recent')}>
              {latestYear(team) ?? 'Latest'}
            </button>
            <button className={period === 'all' ? 'on' : ''} onClick={() => setPeriod('all')}>
              All data
            </button>
          </div>
        </div>
      </header>

      <nav className="maps" aria-label="Maps">
        {mapsRanked.map(([m, n]) => (
          <button key={m} className={m === mapName ? 'chip on' : 'chip'} onClick={() => setMapName(m)}>
            {m[0].toUpperCase() + m.slice(1)} <span className="chip-n">{n}</span>
          </button>
        ))}
      </nav>

      <main className="body">
        <section className="left">
          <LensMap
            meta={meta}
            team={team}
            filters={filters}
            lens={lens}
            bucket={bucket}
            picked={picked}
            player={player}
          />
          <Clock
            buckets={meta.buckets}
            value={lens === 'setup' ? (bucket ?? 2) : bucket}
            onChange={setBucket}
            allowAll={lens !== 'setup'}
          />
        </section>

        <section className="right">
          <div className="row-between">
            <div className="seg big" role="tablist" aria-label="Side">
              <button className={side === 1 ? 'on' : ''} onClick={() => setSide(1)}>
                Defense
              </button>
              <button className={side === 0 ? 'on' : ''} onClick={() => setSide(0)}>
                Attack
              </button>
            </div>
            <div className="tabs" role="tablist" aria-label="Lens">
              {(['utility', 'operator', 'setup'] as Lens[]).map((l) => (
                <button key={l} role="tab" aria-selected={lens === l} className={lens === l ? 'on' : ''} onClick={() => setLens(l)}>
                  {l === 'utility' ? 'Utility' : l === 'operator' ? 'Operator' : 'Positions'}
                </button>
              ))}
            </div>
          </div>

          <div className="chips" aria-label="Player">
            <button className={!player ? 'chip on' : 'chip'} onClick={() => setPlayer(null)}>
              Everyone
            </button>
            {team.players
              .filter((p) => roundsPlayed(team, { ...filters, players: [p.id] }).rounds > 0)
              .map((p) => (
                <button key={p.id} className={player === p.id ? 'chip on' : 'chip'} onClick={() => setPlayer(p.id)}>
                  {p.name}
                </button>
              ))}
          </div>

          {lens === 'utility' && (
            <UtilityPanel meta={meta} team={team} us={isUs ? null : answer} filters={filters} cat={cat} setCat={setCat} picked={picked} setPicked={setPicked} />
          )}
          {lens === 'operator' && <OperatorPanel meta={meta} team={team} filters={filters} picked={picked} setPicked={setPicked} />}
          {lens === 'setup' && <SetupPanel meta={meta} team={team} filters={filters} bucket={bucket ?? 2} />}

          <footer className="evidence">
            <div className="kv">
              <span>Sample</span>
              <b>
                {played.maps} maps · {played.rounds} {sideWord(side)} rounds
              </b>
            </div>
            <div className="kv">
              <span>Won</span>
              <b>
                {played.won} of {played.rounds} ({pct(played.won, played.rounds)})
              </b>
            </div>
            <p className="ev-label">Events in this view (tap to leave one out)</p>
            <div className="chips small ev-chips">
              {periodEvents.map((e) => {
                const on = !offEvents.includes(e);
                return (
                  <button
                    key={e}
                    className={on ? 'chip on' : 'chip'}
                    aria-pressed={on}
                    onClick={() =>
                      setOffEvents((o) => (o.includes(e) ? o.filter((x) => x !== e) : events.length > 1 ? [...o, e] : o))
                    }
                  >
                    {e.replace('VALORANT Champions Tour', 'VCT').replace('Game Changers', 'GC')}
                  </button>
                );
              })}
            </div>
            <button className="link" onClick={() => setShowMatches((v) => !v)}>
              {showMatches ? 'Hide the maps behind these numbers' : 'Show the maps behind these numbers'}
            </button>
            {showMatches && (
              <ul className="matches">
                {team.matches
                  .filter((m) => m[2] === mapName && events.includes(m[1]))
                  .map((m, i) => (
                    <li key={i}>
                      <span>{m[0]}</span>
                      <span>vs {m[3]}</span>
                      <span>
                        {m[4]}-{m[5]}
                      </span>
                    </li>
                  ))}
              </ul>
            )}
          </footer>
        </section>
      </main>

      {picker && (
        <TeamPicker
          meta={meta}
          ours={[us, usGc].filter((x): x is TeamData => !!x)}
          current={team.id}
          onPick={(id) => {
            setTeamId(id);
            setPicker(false);
          }}
          onClose={() => setPicker(false)}
        />
      )}
      <p className="credit">
        Data: GRID official esports data ({meta.dateRange[0]} to {meta.dateRange[1]}), aggregated. Map images and callouts: valorant-api.com. VALORANT © Riot Games. Not endorsed by Riot Games.
      </p>
    </div>
  );
}

function LensMap(props: {
  meta: Meta;
  team: TeamData;
  filters: Filters;
  lens: Lens;
  bucket: number | null;
  picked: number;
  player: string | null;
}) {
  const { meta, team, filters, lens, bucket, picked } = props;
  const mapMeta = meta.maps[filters.map];
  const model = useMemo(() => {
    if (lens === 'utility') {
      const findings = utilityFindings(team, meta, { ...filters, buckets: [] }, { limit: 6 });
      const f = findings[picked];
      const heatFilters: Filters = f ? { ...filters, abilities: [f.ability], players: [team.players[f.player].id] } : filters;
      const heat = utilityHeat(team, meta, heatFilters);
      const pins: Pin[] = findings.map((x, i) => ({ u: x.u, v: x.v, label: String(i + 1), strong: i === picked }));
      const ai = f ? team.abilities.indexOf(f.ability) : -1;
      const mi = team.maps.indexOf(filters.map);
      const arrows: Arrow[] = f
        ? team.aim
            .filter((a) => a[0] === mi && a[1] === filters.side && a[2] === ai && a[6] >= 2)
            .sort((a, b) => b[6] - a[6])
            .slice(0, 14)
            .map((a) => {
              const row = Math.floor(a[3] / meta.grid);
              const col = a[3] % meta.grid;
              return { u: (col + 0.5) / meta.grid, v: (row + 0.5) / meta.grid, du: a[4], dv: a[5], weight: a[6] };
            })
        : [];
      const caption = f
        ? `Where ${f.playerName} casts ${f.abilityName}${bucket != null ? ` (${meta.buckets[bucket]})` : ''}. Arrows: aim direction.`
        : 'No utility in this selection.';
      return { heat, grid: meta.grid, pins, arrows, caption, hl: f?.callout ?? null };
    }
    if (lens === 'operator') {
      const ops = operatorProfile(team, meta, filters);
      const op = ops[picked];
      const heat = op ? operatorHeat(team, meta, filters, op.player) : null;
      const caption = op
        ? `${op.playerName} with the Operator${bucket != null ? `, ${meta.buckets[bucket]}` : ''}: where they were seen. Pins: most seen spot per phase${filters.side === 1 ? ', Fwd = most common forward spot at 0-20s' : ''}.`
        : 'Nobody on this team held the Operator here.';
      const pins: Pin[] = op
        ? op.phases.flatMap((ph) => ph.top.slice(0, 1).map((t) => ({ u: mapMeta.callouts[t.callout].u, v: mapMeta.callouts[t.callout].v, label: ph.label.replace('s', '') })))
        : [];
      if (op && filters.side === 1) {
        const fw = forwardSpots(team, meta, filters, op.player, 0, 1)[0];
        if (fw) pins.push({ u: fw.u, v: fw.v, label: 'Fwd', strong: true });
      }
      return { heat, grid: meta.grid, pins, arrows: [], caption, hl: null };
    }
    const b = bucket ?? 2;
    const heat = presenceHeat(team, meta, filters, b);
    const spots = setupSpots(team, meta, filters, b, 5);
    const pins: Pin[] = spots.map((s, i) => ({ u: s.u, v: s.v, label: String(i + 1), strong: i === 0 }));
    return { heat, grid: meta.presenceGrid, pins, arrows: [], caption: `Where the team is at ${meta.buckets[b]}. Drag the round clock.`, hl: null };
  }, [meta, team, filters, lens, picked, bucket, mapMeta]);
  return (
    <MapView
      mapName={filters.map}
      map={mapMeta}
      heat={model.heat}
      grid={model.grid}
      pins={model.pins}
      arrows={model.arrows}
      highlightCallout={model.hl}
      caption={model.caption}
    />
  );
}

function UtilityPanel(props: {
  meta: Meta;
  team: TeamData;
  us: TeamData | null;
  filters: Filters;
  cat: Category | 'all';
  setCat: (c: Category | 'all') => void;
  picked: number;
  setPicked: (i: number) => void;
}) {
  const { meta, team, us, filters, cat, setCat, picked, setPicked } = props;
  const [spawns, setSpawns] = useState(false);
  const findings: UtilityFinding[] = useMemo(
    () => utilityFindings(team, meta, { ...filters, buckets: [] }, { limit: 6, includeSpawns: spawns }),
    [team, meta, filters, spawns],
  );
  const top = findings[picked];
  const region = top ? (meta.maps[filters.map]?.callouts[top.callout]?.super ?? null) : null;
  const clears = useMemo(
    () =>
      us && filters.side === 1 && us.id !== team.id && top
        ? clearOptions(us, meta, filters.map, region, 3, (verb) => verb !== 'destroys' || DESTROYABLE.has(top.ability))
        : [],
    [us, team.id, meta, filters, region, top],
  );
  return (
    <>
      <div className="chips small" aria-label="Utility type">
        {CATS.map((c) => (
          <button key={c.id} className={cat === c.id ? 'chip on' : 'chip'} onClick={() => setCat(c.id)}>
            {c.label}
          </button>
        ))}
      </div>
      {top ? (
        <div className="headline">
          <p className="hl-kicker">
            {sideWord(filters.side, true)} · {cap(filters.map)}
          </p>
          <h1>
            {top.playerName} uses <em>{top.abilityName}</em> from {top.calloutName}
          </h1>
          <p className="hl-num">
            <b>{pct(top.rounds, top.of)}</b> of {sideWord(filters.side)} rounds on {agentName(meta, top.agent)} · {top.rounds} of {top.of}
            <Ci k={top.rounds} n={top.of} />
          </p>
          {(() => {
            const rs = region ? regionShare(team, meta, filters, team.players[top.player].id, top.ability, region) : null;
            if (!rs || rs.rounds <= top.rounds) return null;
            return (
              <p className="hl-num">
                Anywhere on the <b>{region}</b> side: {rs.rounds} of {rs.of} rounds
                <Ci k={rs.rounds} n={rs.of} /> · {rs.callouts.map((c) => `${c.name} ${c.rounds}`).join(', ')}
              </p>
            );
          })()}
          <Timing meta={meta} byBucket={top.byBucket} />
        </div>
      ) : (
        <div className="headline empty">
          <h1>No repeated utility spot here</h1>
          <p className="hl-num">Try another utility type, side or "All data". Spots need at least 8 rounds on the agent.</p>
        </div>
      )}
      <ol className="findings">
        {findings.map((f, i) => (
          <li key={`${f.player}-${f.ability}-${f.callout}`}>
            <button className={i === picked ? 'finding on' : 'finding'} onClick={() => setPicked(i)}>
              <span className="f-n">{i + 1}</span>
              <span className="f-text">
                <b>{f.playerName}</b> · {f.abilityName} from {f.calloutName}
              </span>
              <span className="f-num">
                {f.rounds}/{f.of}
              </span>
            </button>
          </li>
        ))}
      </ol>
      <button className="link" onClick={() => setSpawns((v) => !v)}>
        {spawns ? 'Hide casts from spawn' : 'Casts from spawn are hidden (buy-phase setup). Show them'}
      </button>
      {top && filters.side === 1 && top.category === 'placeable' && us?.id !== team.id && (
        <div className="counter">
          <p className="counter-title">How {us?.name ?? 'Cloud9'} can answer</p>
          <p>
            Expect {top.abilityName} around <b>{top.calloutName}</b> before you walk in.
            {!DESTROYABLE.has(top.ability) && ' It is not on our list of utility that damage destroys, so the answers below are ways to see or suppress it before you commit.'}
            {clears.length > 0
              ? ` Utility ${us?.name ?? 'Cloud9'} already casts on the ${region} side on attack here that can deal with it:`
              : ` ${us?.name ?? 'Cloud9'} has no logged utility on the ${region ?? 'same'} side of this map that ${DESTROYABLE.has(top.ability) ? 'destroys, spots or suppresses' : 'spots or suppresses'} it.`}
          </p>
          {clears.length > 0 && (
            <ul>
              {clears.map((c) => (
                <li key={c.playerName + c.ability}>
                  <b>{c.playerName}</b> · {c.abilityName} ({c.verb} it) · cast on the {region} side in {c.rounds} of {c.of} attack rounds on {agentName(meta, meta.abilities[c.ability]?.agent ?? null)}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </>
  );
}

function Timing({ meta, byBucket }: { meta: Meta; byBucket: number[] }) {
  const max = Math.max(1, ...byBucket);
  return (
    <div className="timing" aria-label="When in the round">
      {byBucket.map((n, i) => (
        <div key={i} className="t-col" title={`${meta.buckets[i]}: ${n} rounds`}>
          <div className="t-bar" style={{ height: `${(n / max) * 100}%` }} />
          <span>{meta.buckets[i].replace(' phase', '')}</span>
        </div>
      ))}
    </div>
  );
}

function OperatorPanel(props: { meta: Meta; team: TeamData; filters: Filters; picked: number; setPicked: (i: number) => void }) {
  const { meta, team, filters, picked, setPicked } = props;
  const ops: OpPlayer[] = useMemo(() => operatorProfile(team, meta, filters), [team, meta, filters]);
  const holders = useMemo(() => opHolders(team, filters), [team, filters]);
  const total = holders.none + holders.one + holders.twoPlus;
  const op = ops[picked];
  return (
    <>
      {op ? (
        <div className="headline">
          <p className="hl-kicker">
            {sideWord(filters.side, true)} · {cap(filters.map)} · Operator
          </p>
          <OpHeadline op={op} side={filters.side} />
          {filters.side === 1 && op.phases[0]?.rounds > 0 && (
            <p className="hl-num">
              Forward at 0-20s: {op.phases[0].forward} of {op.phases[0].rounds}
              <Ci k={op.phases[0].forward} n={op.phases[0].rounds} />
              {op.phases[1]?.rounds > 0 && (
                <>
                  {' '}· at 20-40s: {op.phases[1].forward} of {op.phases[1].rounds}
                  <Ci k={op.phases[1].forward} n={op.phases[1].rounds} />
                </>
              )}
            </p>
          )}
          <p className="hl-num">
            Holds the Operator in {op.opRounds} of {op.rounds} {sideWord(filters.side)} rounds ({pct(op.opRounds, op.rounds)}) ·{' '}
            {plural(op.kills, 'Operator kill')}, {op.openingKills} of them opening kills
          </p>
          <div className="phases">
            {op.phases.map((ph) => (
              <div key={ph.phase} className="phase">
                <span className="ph-label">{ph.label}</span>
                {ph.rounds > 0 ? (
                  <>
                    <b>{ph.top[0]?.name ?? '-'}</b>
                    <span className="ph-num">
                      {ph.top[0]?.rounds ?? 0} of {ph.rounds} rounds
                    </span>
                    {filters.side === 1 && (
                      <span className={ph.forward / ph.rounds >= 0.5 ? 'tag hot' : 'tag'}>
                        Forward {ph.forward} of {ph.rounds}
                        {ph.forward > 0 && forwardSpots(team, meta, filters, op.player, ph.phase, 1)[0]
                          ? ` · ${forwardSpots(team, meta, filters, op.player, ph.phase, 1)[0].name}`
                          : ''}
                      </span>
                    )}
                  </>
                ) : (
                  <span className="ph-num">Not seen</span>
                )}
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="headline empty">
          <h1>No Operator on this side</h1>
          <p className="hl-num">They did not buy an Operator in this selection.</p>
        </div>
      )}
      <ol className="findings">
        {ops.map((o, i) => (
          <li key={o.player}>
            <button className={i === picked ? 'finding on' : 'finding'} onClick={() => setPicked(i)}>
              <span className="f-n">{i + 1}</span>
              <span className="f-text">
                <b>{o.playerName}</b> · {agentName(meta, o.mainAgent)}
              </span>
              <span className="f-num">
                {o.opRounds}/{o.rounds}
              </span>
            </button>
          </li>
        ))}
      </ol>
      {total > 0 && (
        <div className="kvbox">
          <OpExtras team={team} filters={filters} />
          <div className="kv">
            <span>No Operator</span>
            <b>{plural(holders.none, 'round')}</b>
          </div>
          <div className="kv">
            <span>One Operator</span>
            <b>{plural(holders.one, 'round')}</b>
          </div>
          <div className="kv">
            <span>Two or more</span>
            <b>{plural(holders.twoPlus, 'round')}</b>
          </div>
        </div>
      )}
      {op && filters.side === 1 && <OpCounter op={op} fwd={forwardSpots(team, meta, filters, op.player, 0, 2)} />}
    </>
  );
}

/** Lead with the timing contrast when the data supports it; otherwise with how often they hold the Operator. */
function OpHeadline({ op, side }: { op: OpPlayer; side: number }) {
  const [early, mid] = op.phases;
  if (side === 1 && early && mid && early.rounds >= 8 && mid.rounds >= 5) {
    const er = early.forward / early.rounds;
    const mr = mid.forward / mid.rounds;
    if (er >= 0.3 && er - mr >= 0.15)
      return (
        <h1>
          {op.playerName} plays the <em>Operator forward</em> in {pct(early.forward, early.rounds)} of rounds at 0-20s, {pct(mid.forward, mid.rounds)} at 20-40s
        </h1>
      );
    if (er <= 0.2)
      return (
        <h1>
          {op.playerName} plays the <em>Operator</em> back early: forward in only {pct(early.forward, early.rounds)} of rounds at 0-20s
        </h1>
      );
  }
  return (
    <h1>
      {op.playerName} holds the <em>Operator</em> in {pct(op.opRounds, op.rounds)} of rounds
    </h1>
  );
}

function OpExtras({ team, filters }: { team: TeamData; filters: Filters }) {
  const mi = team.maps.indexOf(filters.map);
  const ok = (e: number, m: number, side: number) =>
    m === mi && side === filters.side && (!filters.events?.length || filters.events.includes(team.events[e]));
  const seq = (team.opSeq ?? []).filter(([e, m, sd]) => ok(e, m, sd)).reduce((a, r) => a + r[3], 0);
  const sw = (team.opSwitch ?? []).filter(([e, m, sd]) => ok(e, m, sd)).reduce((a, r) => a + r[3], 0);
  const guns = new Map<string, number>();
  for (const [e, m, sd, p, w, n] of team.gun ?? []) {
    if (!ok(e, m, sd) || w === 'operator') continue;
    const k = `${team.players[p].name}|${w}`;
    guns.set(k, (guns.get(k) ?? 0) + n);
  }
  const top = [...guns.entries()].sort((a, b) => b[1] - a[1]).slice(0, 2);
  return (
    <>
      {seq > 0 && (
        <div className="kv">
          <span>Operator changes hands</span>
          <b>
            {sw} of {seq} back-to-back Operator rounds
          </b>
        </div>
      )}
      {top.map(([k, n]) => {
        const [name, w] = k.split('|');
        return (
          <div className="kv" key={k}>
            <span>{cap(w)}</span>
            <b>
              {name} · {plural(n, 'round')}
            </b>
          </div>
        );
      })}
    </>
  );
}

function OpCounter({ op, fwd }: { op: OpPlayer; fwd: ForwardSpot[] }) {
  const [early, mid] = op.phases;
  if (!early || early.rounds < 3) return null;
  const rate = early.forward / early.rounds;
  // "forward" = at least two position samples (about 3 s apart) in cells attackers usually own early
  const where = fwd.map((f) => `${f.name} (${f.rounds})`).join(' and ');
  return (
    <div className="counter">
      <p className="counter-title">How Cloud9 can answer</p>
      {rate >= 0.3 && fwd.length > 0 ? (
        <p>
          {op.playerName} pushes forward with the Operator early: forward in {early.forward} of {early.rounds} rounds in the first 20 s, most often at{' '}
          <b>{where}</b>.{' '}
          {fwd[0].rounds >= 8
            ? `Clear ${fwd[0].name} with utility before 20 s instead of dry-peeking it`
            : `That is only ${plural(fwd[0].rounds, 'round')} at ${fwd[0].name}, so treat it as a lead to check on VOD before you plan around it`}
          {mid && mid.rounds > 0 ? `; after 20 s they are forward in only ${mid.forward} of ${mid.rounds} rounds, usually back at ${mid.top[0]?.name ?? 'site'}.` : '.'}
        </p>
      ) : (
        <p>
          {op.playerName} plays the Operator back early: forward in only {early.forward} of {early.rounds} rounds in the first 20 s, most often at{' '}
          <b>{early.top[0]?.name}</b>. Take early map control on the other lanes before 20 s
          {mid && mid.top[0] ? `; after 20 s they are most often at ${mid.top[0].name}.` : '.'}
        </p>
      )}
    </div>
  );
}

function SetupPanel({ meta, team, filters, bucket }: { meta: Meta; team: TeamData; filters: Filters; bucket: number }) {
  const spots = useMemo(() => setupSpots(team, meta, filters, bucket, 5), [team, meta, filters, bucket]);
  const played = roundsPlayed(team, { ...filters, players: [] });
  return (
    <>
      <div className="headline">
        <p className="hl-kicker">
          {sideWord(filters.side, true)} · {cap(filters.map)} · {meta.buckets[bucket]}
        </p>
        {spots[0] ? (
          <h1>
            At {meta.buckets[bucket]}, someone is at <em>{spots[0].name}</em> in {pct(spots[0].rounds, played.rounds)} of rounds
          </h1>
        ) : (
          <h1>No positions in this window</h1>
        )}
        <p className="hl-num">Drag the round clock under the map to see how the setup moves.</p>
      </div>
      <ol className="findings">
        {spots.map((s, i) => (
          <li key={s.callout}>
            <div className="finding static">
              <span className="f-n">{i + 1}</span>
              <span className="f-text">
                <b>{s.name}</b> · {s.players.slice(0, 2).map((p) => `${p.name} ${p.rounds}`).join(', ')}
              </span>
              <span className="f-num">
                {s.rounds}/{played.rounds}
              </span>
            </div>
          </li>
        ))}
      </ol>
    </>
  );
}

function cap(s: string): string {
  return s[0].toUpperCase() + s.slice(1);
}

/** 95% Wilson interval, plus a badge when the sample is small. */
function Ci({ k, n }: { k: number; n: number }) {
  if (n === 0) return null;
  const { low, high } = interval(k, n);
  return (
    <span className="ci">
      {' '}(95% CI {low}-{high}%){isLowSample(n) && <span className="low">low sample</span>}
    </span>
  );
}

function agentName(meta: Meta, id: string | null): string {
  if (!id) return '?';
  return meta.agents[id] ?? cap(id);
}
