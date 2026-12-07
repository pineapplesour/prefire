import { useEffect, useMemo, useState } from 'react';
import type { Meta, TeamData } from '../lib/types';

interface Props {
  meta: Meta;
  ours: TeamData[];
  current: string;
  onPick: (id: string) => void;
  onClose: () => void;
}

export function TeamPicker({ meta, ours, current, onPick, onClose }: Props) {
  const us = ours[0] ?? null;
  const [q, setQ] = useState('');
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);
  const recent = useMemo(() => {
    if (!us) return [];
    const seen: string[] = [];
    for (const m of us.matches) {
      const t = meta.teams.find((x) => x.name === m[3]);
      if (t && !seen.includes(t.id)) seen.push(t.id);
      if (seen.length >= 6) break;
    }
    return seen.map((id) => meta.teams.find((t) => t.id === id)!);
  }, [us, meta]);
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return meta.teams
      .filter((t) => !s || t.name.toLowerCase().includes(s) || t.circuits.some((c) => c.toLowerCase().includes(s)))
      .sort((a, b) => b.lastDate.localeCompare(a.lastDate));
  }, [q, meta]);
  return (
    <div className="sheet-bg" onClick={onClose}>
      <div className="sheet" role="dialog" aria-label="Choose a team" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <h2>Who are you scouting?</h2>
          <button className="x" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>
        <input
          autoFocus
          className="search"
          placeholder="Team or league, for example GC NA"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing && list[0]) {
              e.preventDefault();
              onPick(list[0].id);
            }
          }}
        />
        <div className="rows">
          {!q && us && (
            <>
              <p className="sheet-label">Your teams</p>
              {ours.map((t) => (
                <button key={t.id} className={current === t.id ? 'row on' : 'row'} onClick={() => onPick(t.id)}>
                  <b>{t.name}</b>
                  <span>Self-scout: what opponents could read from your matches up to {t.lastDate}</span>
                </button>
              ))}
              <p className="sheet-label">Recent opponents</p>
              {recent.map((t) => (
                <button key={t.id} className={current === t.id ? 'row on' : 'row'} onClick={() => onPick(t.id)}>
                  <b>{t.name}</b>
                  <span>
                    {t.circuits.join(', ')} · {t.games} maps
                  </span>
                </button>
              ))}
              <p className="sheet-label">All teams</p>
            </>
          )}
          {list.map((t) => (
            <button key={t.id} className={current === t.id ? 'row on' : 'row'} onClick={() => onPick(t.id)}>
              <b>{t.name}</b>
              <span>
                {t.circuits.join(', ')} · {t.games} maps · last {t.lastDate}
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
