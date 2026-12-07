import { useEffect, useState } from 'react';

interface Props {
  buckets: string[];
  value: number | null;
  onChange: (b: number | null) => void;
  /** Offer "Whole round" as a choice (off for lenses that need one moment of the round). */
  allowAll?: boolean;
}

/** The round clock: pick a moment of the round, or play through it. */
export function Clock({ buckets, value, onChange, allowAll = true }: Props) {
  const offset = allowAll ? 1 : 0;
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => {
      onChange(value == null || value >= buckets.length - 1 ? 0 : value + 1);
    }, 1100);
    return () => window.clearInterval(id);
  }, [playing, value, buckets.length, onChange]);
  return (
    <div className="clock" aria-label="Round clock">
      <button
        className={playing ? 'play on' : 'play'}
        onClick={() => {
          if (!playing && value == null) onChange(0);
          setPlaying((p) => !p);
        }}
        aria-label={playing ? 'Pause' : 'Play through the round'}
      >
        {playing ? '❚❚' : '▶'}
      </button>
      <div
        className="clock-track"
        role="radiogroup"
        aria-label="Round clock"
        onKeyDown={(e) => {
          if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
          const ticks = Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="radio"]'));
          const current = ticks.indexOf(e.target as HTMLButtonElement);
          if (current < 0) return;
          e.preventDefault();
          const next = current + (e.key === 'ArrowRight' ? 1 : -1);
          if (next < 0 || next >= ticks.length) return;
          setPlaying(false);
          onChange(next - offset < 0 ? null : next - offset);
          ticks[next].focus();
        }}
      >
        {allowAll && (<button
          className={value == null ? 'tick all on' : 'tick all'}
          role="radio"
          aria-checked={value == null}
          tabIndex={value == null ? 0 : -1}
          onClick={() => {
            setPlaying(false);
            onChange(null);
          }}
        >
          Whole round
        </button>)}
        {buckets.map((b, i) => (
          <button
            key={b}
            className={value === i ? 'tick on' : 'tick'}
            role="radio"
            aria-checked={value === i}
            tabIndex={value === i ? 0 : -1}
            onClick={() => {
              setPlaying(false);
              onChange(i);
            }}
          >
            {b.replace(' phase', '')}
          </button>
        ))}
      </div>
    </div>
  );
}
