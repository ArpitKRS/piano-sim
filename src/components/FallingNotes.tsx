import { useEffect, useMemo, useRef } from 'react';
import { bindingLabel } from '../input/keyLabels';
import { isBlack, noteName } from '../notes';
import { KEY_GEOM } from '../pianoLayout';
import { learn, lowerBound } from '../songs/session';
import type { Song, SongNote } from '../songs/song';
import { useLearnPrefs, useSettings } from '../state/store';

/** How many seconds of music are visible above the keys at 100% speed. Faster speed = faster fall. */
const VISIBLE_SECONDS = 3.2;
/** Number row and Q row: the right hand's side of the two-hand layout. */
const TOP_ROWS = /^(Digit\d|Key[QWERTYUIOP]|BracketLeft|BracketRight|Minus|Equal|Backslash)$/;
const COLORS = {
  R: { top: '#f6dfa6', bottom: '#c99a4e', text: '#3a2a10', glow: 'rgba(240, 205, 130, 0.9)' },
  L: { top: '#93e6d8', bottom: '#3c9d90', text: '#0d302b', glow: 'rgba(120, 220, 200, 0.9)' },
};

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

export function FallingNotes() {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const bindings = useSettings((s) => s.bindings);
  const octave = useSettings((s) => s.octave);

  // Computer-key label for each piano key and hand, shown on the falling bars. When a key is reachable from
  // both hands' rows (around middle C), the right hand gets its top-row key and the left hand its lower-row key.
  const labels = useMemo(() => {
    const map = new Map<string, string>();
    for (const b of bindings) {
      const v = b.note + octave * 12;
      const hand = TOP_ROWS.test(b.code) ? 'R' : 'L';
      if (!map.has(`${hand}${v}`)) map.set(`${hand}${v}`, bindingLabel(b));
    }
    for (const b of bindings) {
      const v = b.note + octave * 12;
      for (const hand of ['R', 'L']) if (!map.has(`${hand}${v}`)) map.set(`${hand}${v}`, bindingLabel(b));
    }
    return map;
  }, [bindings, octave]);
  const labelsRef = useRef(labels);
  labelsRef.current = labels;

  useEffect(() => {
    const canvas = canvasRef.current!;
    const wrap = wrapRef.current!;
    const ctx = canvas.getContext('2d')!;
    let W = 0;
    let H = 0;
    let dpr = 1;
    let keysLeft = 0;
    let keysWidth = 0;
    let raf = 0;
    let maxDurFor: Song | null = null;
    let maxDur = 1;

    const measure = () => {
      const r = wrap.getBoundingClientRect();
      dpr = window.devicePixelRatio || 1;
      W = r.width;
      H = r.height;
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      const keys = document.querySelector('.keys')?.getBoundingClientRect();
      keysLeft = keys ? keys.left - r.left : 0;
      keysWidth = keys ? keys.width : W;
    };
    const ro = new ResizeObserver(measure);
    ro.observe(wrap);
    window.addEventListener('resize', measure);
    measure();

    const drawNote = (n: SongNote, beat: number, ppb: number) => {
      const g = KEY_GEOM.get(n.midi);
      if (!g) return;
      const x = keysLeft + (g.left / 100) * keysWidth;
      const w = (g.width / 100) * keysWidth;
      const bottom = H - (n.start - beat) * ppb;
      const top = H - (n.start + n.dur - beat) * ppb;
      if (top > H || bottom < 0) return;
      const practice = learn.isPractice(n);
      const status = learn.statusOf(n);
      const c = COLORS[n.hand];
      const h = Math.max(4, bottom - top - 2);

      ctx.save();
      // Notes the song plays for you are dimmed, unless you're only listening.
      ctx.globalAlpha = practice || useLearnPrefs.getState().mode === 'listen' ? 1 : 0.36;
      if (status === 'hit') {
        ctx.shadowColor = c.glow;
        ctx.shadowBlur = 16;
      }
      const grad = ctx.createLinearGradient(0, top, 0, top + h);
      if (status === 'missed') {
        grad.addColorStop(0, '#e08a7c');
        grad.addColorStop(1, '#8e3b31');
      } else {
        grad.addColorStop(0, c.top);
        grad.addColorStop(1, c.bottom);
      }
      roundRect(ctx, x + 1.5, top, w - 3, h, 5);
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.lineWidth = 1;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
      ctx.stroke();

      if (practice && w >= 12 && h >= 16) {
        const label = labelsRef.current.get(`${n.hand}${n.midi}`) ?? noteName(n.midi);
        ctx.fillStyle = status === 'missed' ? '#fff' : c.text;
        ctx.font = `600 ${Math.min(12, w * 0.5)}px Inter, system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.fillText(label, x + w / 2, top + h - 4);
      }
      ctx.restore();
    };

    const draw = () => {
      raf = requestAnimationFrame(draw);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      const song = learn.current;
      if (!song || !W || !H) return;
      if (maxDurFor !== song) {
        maxDurFor = song;
        maxDur = song.notes.reduce((m, n) => Math.max(m, n.dur), 1);
      }
      const beat = learn.beat();
      const visible = (VISIBLE_SECONDS * song.bpm) / 60;
      const ppb = H / visible;

      // Lanes behind each C, and bar / beat lines.
      ctx.fillStyle = 'rgba(255, 238, 214, 0.025)';
      for (const [note, g] of KEY_GEOM) {
        if (note % 12 === 0) ctx.fillRect(keysLeft + (g.left / 100) * keysWidth, 0, 1, H);
      }
      for (let b = Math.ceil(beat); b <= beat + visible; b++) {
        const y = H - (b - beat) * ppb;
        const bar = b % song.beatsPerBar === 0;
        ctx.fillStyle = bar ? 'rgba(232, 204, 144, 0.16)' : 'rgba(255, 238, 214, 0.05)';
        ctx.fillRect(keysLeft, Math.round(y), keysWidth, 1);
      }

      // Notes: white-key notes first so black-key bars sit on top, like the keys themselves.
      const from = lowerBound(song.notes, beat - maxDur);
      for (const pass of [false, true]) {
        for (let i = from; i < song.notes.length && song.notes[i].start <= beat + visible; i++) {
          const n = song.notes[i];
          if (isBlack(n.midi) === pass) drawNote(n, beat, ppb);
        }
      }

      // Count-in.
      if (beat < learn.startBeat) {
        const left = Math.ceil(learn.startBeat - beat);
        ctx.fillStyle = 'rgba(232, 204, 144, 0.85)';
        ctx.font = `500 ${Math.min(120, H * 0.4)}px Fraunces, Georgia, serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(left), W / 2, H / 2);
      }

      // The line where notes meet the keys.
      const line = ctx.createLinearGradient(0, H - 10, 0, H);
      line.addColorStop(0, 'rgba(232, 204, 144, 0)');
      line.addColorStop(1, 'rgba(232, 204, 144, 0.45)');
      ctx.fillStyle = line;
      ctx.fillRect(keysLeft, H - 10, keysWidth, 10);
    };
    raf = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, []);

  return (
    <div className="falling" ref={wrapRef}>
      <canvas ref={canvasRef} aria-label="Falling notes" />
    </div>
  );
}
