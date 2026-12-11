'use client';

import { useEffect, useRef } from 'react';

export type OrbState = 'idle' | 'listening' | 'thinking' | 'speaking';

/**
 * The "brain": a rotating sphere of nodes joined by glowing links.
 * idle = slow breathing, listening = reacts, thinking = fast spin with signals racing through the links,
 * speaking = calm pulse while the reply is typed. The state prop is the only input, so a future
 * voice feature can drive it (or add an audio level) without touching the drawing code.
 */
const N = 150;
const LAV = [181, 138, 232];
const AQUA = [120, 196, 206];
const PINK = [255, 150, 210];

const mix = (a: number[], b: number[], t: number) => a.map((v, i) => Math.round(v + (b[i] - v) * t));

export default function AiOrb({ state, level = 0 }: { state: OrbState; level?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const live = useRef({ state, level });
  live.current = { state, level };

  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    const S = 420;
    cv.width = S;
    cv.height = S;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // nodes on a sphere (fibonacci) and each node's 3 nearest neighbours
    const pts = Array.from({ length: N }, (_, i) => {
      const y = 1 - (i / (N - 1)) * 2;
      const r = Math.sqrt(1 - y * y);
      const th = i * 2.399963;
      return { x: Math.cos(th) * r, y, z: Math.sin(th) * r };
    });
    const edges: [number, number][] = [];
    pts.forEach((p, i) => {
      pts
        .map((q, j) => ({ j, d: (p.x - q.x) ** 2 + (p.y - q.y) ** 2 + (p.z - q.z) ** 2 }))
        .filter((o) => o.j !== i)
        .sort((a, b) => a.d - b.d)
        .slice(0, 3)
        .forEach((o) => !edges.some(([a, b]) => (a === i && b === o.j) || (a === o.j && b === i)) && edges.push([i, o.j]));
    });

    let raf = 0, t = 0, rot = 0, energy = 0.25, hue = 0;
    const draw = () => {
      const { state: st, level: lv } = live.current;
      const target = st === 'thinking' ? 1 : st === 'listening' ? 0.55 + Math.min(0.4, lv) : st === 'speaking' ? 0.45 : 0.22;
      energy += (target - energy) * 0.06;
      hue += ((st === 'thinking' ? 1 : st === 'listening' ? 0.5 : 0) - hue) * 0.05; // 0 calm, 1 hot
      const col = mix(mix(LAV, AQUA, st === 'listening' ? 0.8 : 0.35), PINK, hue * 0.55);
      t += 0.016;
      rot += 0.003 + energy * 0.022;
      const cx = S / 2, cy = S / 2;
      const breathe = 1 + Math.sin(t * (1.2 + energy * 3)) * (0.025 + energy * 0.04);
      const R = S * 0.3 * breathe;
      ctx.clearRect(0, 0, S, S);

      // core glow
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, R * 1.9);
      g.addColorStop(0, `rgba(${col},${0.35 + energy * 0.35})`);
      g.addColorStop(0.45, `rgba(${col},${0.12 + energy * 0.1})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, S, S);

      // rotate + project
      const cr = Math.cos(rot), sr = Math.sin(rot), tilt = 0.45, ct = Math.cos(tilt), stl = Math.sin(tilt);
      const P = pts.map((p) => {
        const wob = 1 + Math.sin(t * 2.2 + p.x * 5 + p.y * 3) * 0.035 * energy;
        let x = p.x * cr + p.z * sr, z = -p.x * sr + p.z * cr, y = p.y;
        const y2 = y * ct - z * stl, z2 = y * stl + z * ct;
        const k = 1 / (1.7 - z2 * 0.5);
        return { x: cx + x * R * wob * k * 1.7, y: cy + y2 * R * wob * k * 1.7, z: z2, ys: y };
      });

      // links, with signals travelling through them while thinking
      ctx.lineWidth = 1;
      for (let e = 0; e < edges.length; e++) {
        const a = P[edges[e][0]], b = P[edges[e][1]];
        const depth = (a.z + b.z) / 2;
        const base = 0.1 + (depth + 1) * 0.16;
        const wave = (Math.sin(a.ys * 5 - t * (3 + energy * 5)) + 1) / 2;
        const pulse = st === 'thinking' ? Math.pow(wave, 6) * 0.9 : st === 'listening' ? Math.pow(wave, 8) * 0.5 * (0.4 + lv) : Math.pow(wave, 12) * 0.25;
        ctx.strokeStyle = `rgba(${pulse > 0.2 ? mix(col, [255, 255, 255], Math.min(1, pulse)) : col},${Math.min(1, base + pulse)})`;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
      // nodes
      for (const p of P) {
        const a = 0.35 + (p.z + 1) * 0.3;
        ctx.fillStyle = `rgba(${mix(col, [255, 255, 255], 0.4)},${a})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 1.1 + (p.z + 1) * 0.9, 0, 6.283);
        ctx.fill();
      }

      // orbit rings
      for (let r = 0; r < 3; r++) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(t * (0.25 + r * 0.18) * (r % 2 ? -1 : 1) * (0.6 + energy * 1.6) + r * 1.2);
        ctx.scale(1, 0.34 + r * 0.1);
        ctx.strokeStyle = `rgba(${col},${0.14 + energy * 0.2})`;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        const arc = st === 'thinking' ? 4.2 : 6.283;
        ctx.arc(0, 0, R * (1.35 + r * 0.16), 0, arc);
        ctx.stroke();
        // a bright bead riding the ring
        const ang = t * (1.4 + energy * 2.5) * (r % 2 ? -1 : 1) + r * 2;
        ctx.fillStyle = `rgba(${mix(col, [255, 255, 255], 0.6)},0.95)`;
        ctx.beginPath();
        ctx.arc(Math.cos(ang) * R * (1.35 + r * 0.16), Math.sin(ang) * R * (1.35 + r * 0.16), 2.6, 0, 6.283);
        ctx.fill();
        ctx.restore();
      }
      if (!reduce) raf = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, []);

  return <canvas ref={ref} className="aiorb" aria-hidden="true" />;
}
