import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { versionsOf } from '../songs/library';
import { learn } from '../songs/session';
import { LEVELS, type Level } from '../songs/song';
import { SPEED_MAX, SPEED_MIN, useLearnPrefs, useUi, type Hands, type LearnMode } from '../state/store';
import { FallingNotes } from './FallingNotes';

const MODES: { value: LearnMode; label: string; hint: string }[] = [
  { value: 'listen', label: 'Listen', hint: 'The piano plays the song for you' },
  { value: 'wait', label: 'Wait', hint: 'The song waits until you play the right keys' },
  { value: 'play', label: 'Play-along', hint: 'Keep time with the song and get scored' },
];
const HANDS: { value: Hands; label: string }[] = [
  { value: 'L', label: 'Left' },
  { value: 'both', label: 'Both' },
  { value: 'R', label: 'Right' },
];

function Seg<T extends string>({ value, options, onChange, label, disabled }: { value: T; options: { value: T; label: string; hint?: string }[]; onChange: (v: T) => void; label: string; disabled?: boolean }) {
  return (
    <div className={`segmented compact ${disabled ? 'disabled' : ''}`} role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={value === o.value} title={o.hint} disabled={disabled} className={value === o.value ? 'on' : ''} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

const IconPlay = <svg viewBox="0 0 24 24"><path d="M8 5.5v13l10.5-6.5z" fill="currentColor" stroke="none" /></svg>;
const IconPause = <svg viewBox="0 0 24 24"><path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" fill="currentColor" stroke="none" /></svg>;
const IconRestart = <svg viewBox="0 0 24 24"><path d="M6 5v14M19 6l-9 6 9 6z" /></svg>;

export function LearnPanel() {
  const st = useSyncExternalStore(learn.subscribe, learn.getState);
  const { mode, hands, speed, countIn, set } = useLearnPrefs();
  const patchUi = useUi((s) => s.patch);
  const progressRef = useRef<HTMLInputElement>(null);
  const barRef = useRef<HTMLSpanElement>(null);
  const dragging = useRef(false);
  const [loopStart, setLoopStart] = useState<number | null>(null);

  // Enter plays / pauses (it is never a piano key).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'Enter' || e.repeat || e.target instanceof HTMLButtonElement || e.target instanceof HTMLInputElement) return;
      e.preventDefault();
      learn.toggle();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Progress bar and bar counter follow the song every frame without re-rendering React.
  useEffect(() => {
    let raf = 0;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const song = learn.current;
      const el = progressRef.current;
      if (!song || !el) return;
      const beat = learn.beat();
      const start = learn.startBeat;
      const end = learn.endBeat;
      if (!dragging.current) {
        el.value = String(Math.max(start, beat));
        el.style.setProperty('--pct', `${(Math.max(0, beat - start) / Math.max(1, end - start)) * 100}%`);
      }
      if (barRef.current) {
        const bar = Math.max(1, Math.floor((beat - start) / song.beatsPerBar) + 1);
        const bars = Math.ceil((end - start) / song.beatsPerBar);
        barRef.current.textContent = `Bar ${Math.min(bar, bars)} / ${bars}`;
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  if (!st.song) {
    return (
      <div className="learn-empty">
        <p className="np-idle">Pick a song to learn.</p>
        <button type="button" className="start" onClick={() => patchUi({ libraryOpen: true })}>Open the song library</button>
      </div>
    );
  }

  const song = st.song;
  const start = learn.startBeat;
  const end = learn.endBeat;
  const span = Math.max(1, end - start);
  const { stats } = st;
  const accuracy = stats.hits + stats.misses ? Math.round((stats.hits / (stats.hits + stats.misses)) * 100) : 100;
  const versions = versionsOf(song);
  const switchLevel = (level: Level) => {
    const entry = versions.find((v) => v.level === level);
    if (!entry || level === song.level) return;
    setLoopStart(null);
    void entry.load().then((next) => learn.load(next));
  };
  const setSpeed = (v: number) => set({ speed: Math.round(Math.min(SPEED_MAX, Math.max(SPEED_MIN, v)) * 100) / 100 });

  const loopLabel = st.loop ? 'Loop on' : loopStart !== null ? 'Set loop end' : 'Loop bars';
  const onLoop = () => {
    if (st.loop) {
      learn.clearLoop();
      setLoopStart(null);
    } else if (loopStart === null) {
      setLoopStart(learn.beat());
    } else {
      learn.setLoop(Math.min(loopStart, learn.beat()), Math.max(loopStart, learn.beat()));
      setLoopStart(null);
    }
  };

  return (
    <div className="learn">
      <div className="learn-bar">
        <button type="button" className="song-pick" onClick={() => patchUi({ libraryOpen: true })} title="Choose another song">
          <span className="song-title">{song.title}</span>
          <span className="song-sub">{song.composer} · ♩ {Math.round(song.bpm * speed)} bpm</span>
        </button>

        <div className="transport">
          <button type="button" className="round" aria-label="Restart" title="Restart" onClick={() => learn.rewind()}>{IconRestart}</button>
          <button type="button" className="round big" aria-label={st.playing ? 'Pause' : 'Play'} title="Play / pause — Enter" onClick={() => learn.toggle()}>
            {st.playing ? IconPause : IconPlay}
          </button>
        </div>

        <div className="progress">
          <div className="progress-track">
            {st.loop && (
              <span className="loop-zone" style={{ left: `${((st.loop.a - start) / span) * 100}%`, width: `${((st.loop.b - st.loop.a) / span) * 100}%` }} />
            )}
            {loopStart !== null && <span className="loop-mark" style={{ left: `${((loopStart - start) / span) * 100}%` }} />}
            <input
              ref={progressRef}
              type="range"
              min={start}
              max={end}
              step={0.01}
              defaultValue={start}
              aria-label="Song position"
              onPointerDown={() => (dragging.current = true)}
              onPointerUp={() => (dragging.current = false)}
              onChange={(e) => learn.seek(Number(e.target.value))}
            />
          </div>
          <span className="bar-count" ref={barRef} />
        </div>

        <div className="speed" title="Speed of the song and the falling notes">
          <span className="ctl-label">Speed</span>
          <button type="button" onClick={() => setSpeed(speed - 0.05)} disabled={speed <= SPEED_MIN} aria-label="Slower">−</button>
          <input type="range" min={SPEED_MIN} max={SPEED_MAX} step={0.05} value={speed} aria-label="Speed" style={{ '--pct': `${((speed - SPEED_MIN) / (SPEED_MAX - SPEED_MIN)) * 100}%` } as React.CSSProperties} onChange={(e) => setSpeed(Number(e.target.value))} />
          <button type="button" onClick={() => setSpeed(speed + 0.05)} disabled={speed >= SPEED_MAX} aria-label="Faster">+</button>
          <output>{Math.round(speed * 100)}%</output>
        </div>
      </div>

      <div className="learn-bar secondary">
        {versions.length > 1 && song.level && (
          <div className="level-switch">
            <Seg label="Arrangement" value={song.level} options={LEVELS.filter((l) => versions.some((v) => v.level === l.value))} onChange={switchLevel} />
          </div>
        )}
        <Seg label="Mode" value={mode} options={MODES} onChange={(m) => set({ mode: m })} />
        <Seg label="Hands" value={hands} options={HANDS} onChange={(h) => set({ hands: h })} disabled={mode === 'listen'} />
        <button type="button" className={`pill ${st.loop || loopStart !== null ? 'on' : ''}`} onClick={onLoop} title="Click at the start and end of the passage to repeat; click again to stop">
          {loopLabel}
        </button>
        <label className="pill check">
          <input type="checkbox" checked={countIn} onChange={(e) => set({ countIn: e.target.checked })} /> Count-in
        </label>
        <div className="learn-stats" aria-live="polite">
          {mode === 'listen' && <span>Listening — keys light up as the song plays</span>}
          {mode === 'wait' && (
            <>
              {st.waiting && <span className="waiting">Your turn</span>}
              <span>{stats.hits} / {stats.total} notes</span>
            </>
          )}
          {mode === 'play' && (
            <>
              <span>Accuracy <b>{accuracy}%</b></span>
              <span>Streak <b>{stats.streak}</b></span>
              <span>Best <b>{stats.best}</b></span>
            </>
          )}
        </div>
        <button type="button" className="pill ghost" onClick={() => { learn.close(); patchUi({ learnOpen: false }); }}>Exit</button>
      </div>

      <div className="learn-stage">
        <FallingNotes />
        {st.finished && (
          <div className="summary">
            <div className="summary-card">
              <div className="summary-title">{mode === 'play' ? `${accuracy}%` : 'Well played'}</div>
              <p>{song.title}</p>
              {mode !== 'listen' && (
                <p className="muted">
                  {stats.hits} of {stats.total} notes · best streak {stats.best} · {stats.wrong} wrong keys
                </p>
              )}
              <div className="btn-row">
                <button type="button" className="primary" onClick={() => learn.play()}>Play again</button>
                <button type="button" onClick={() => patchUi({ libraryOpen: true })}>Another song</button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
