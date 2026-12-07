import { useEffect, useRef } from 'react';
import { paintHeat } from './heat';
import { mapImage } from '../lib/load';
import type { MapMeta } from '../lib/types';

export interface Pin {
  u: number;
  v: number;
  label: string;
  strong?: boolean;
}

export interface Arrow {
  u: number;
  v: number;
  du: number;
  dv: number;
  weight: number;
}

interface Props {
  mapName: string;
  map: MapMeta;
  heat: Float32Array | null;
  grid: number;
  pins: Pin[];
  arrows?: Arrow[];
  highlightCallout?: number | null;
  caption?: string;
}

const ACCENT: [number, number, number] = [0, 132, 222];
const SIZE = 1024;

export function MapView({ mapName, map, heat, grid, pins, arrows = [], highlightCallout, caption }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (!canvas.current) return;
    if (!heat) {
      canvas.current.getContext('2d')?.clearRect(0, 0, SIZE, SIZE);
      return;
    }
    paintHeat(canvas.current, heat, grid, ACCENT);
  }, [heat, grid]);

  const hl = highlightCallout != null ? map.callouts[highlightCallout] : null;
  // nudge pins that sit on top of each other, then draw the highlighted one last
  const placed: Pin[] = [];
  for (const p of pins) {
    let { u, v } = p;
    for (let k = 0; k < 8 && placed.some((q) => Math.hypot(q.u - u, q.v - v) < 0.05); k++) {
      const a = (k * Math.PI) / 4 + Math.PI / 4;
      u = p.u + Math.cos(a) * 0.055;
      v = p.v + Math.sin(a) * 0.055;
    }
    placed.push({ ...p, u, v });
  }
  placed.sort((a, b) => Number(!!a.strong) - Number(!!b.strong));
  pins = placed;
  return (
    <figure className="map" aria-label={`${mapName} minimap`}>
      <img className="map-img" src={mapImage(mapName)} alt="" draggable={false} />
      <canvas ref={canvas} className="map-heat" width={SIZE} height={SIZE} />
      <svg className="map-svg" viewBox="0 0 1000 1000" aria-hidden="true">
        {map.callouts.map((c, i) => (
          <text key={i} x={c.u * 1000} y={c.v * 1000} className={`callout${hl === c ? ' callout-on' : ''}`}>
            {c.name}
          </text>
        ))}
        {arrows.map((a, i) => (
          <line
            key={`a${i}`}
            x1={a.u * 1000}
            y1={a.v * 1000}
            x2={a.u * 1000 + a.du * (24 + 10 * Math.min(4, a.weight))}
            y2={a.v * 1000 + a.dv * (24 + 10 * Math.min(4, a.weight))}
            className="aim"
            markerEnd="url(#tip)"
          />
        ))}
        <defs>
          <marker id="tip" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="5" markerHeight="5" orient="auto">
            <path d="M0,0 L10,5 L0,10 z" className="aim-tip" />
          </marker>
        </defs>
        {pins.map((p, i) => (
          <g key={`p${i}`} transform={`translate(${p.u * 1000} ${p.v * 1000})`} className={p.strong ? 'pin pin-on' : 'pin'}>
            <circle r={Math.max(p.strong ? 22 : 17, 6 + p.label.length * 6.5)} />
            <text dy="6">{p.label}</text>
          </g>
        ))}
      </svg>
      {caption && <figcaption>{caption}</figcaption>}
    </figure>
  );
}
