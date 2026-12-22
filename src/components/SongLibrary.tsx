import { useMemo, useRef, useState } from 'react';
import { noteName } from '../notes';
import { BUILTIN_FAMILIES, deleteImportedSong, importedEntries, importMidiFile, type SongEntry } from '../songs/library';
import { learn } from '../songs/session';
import { LEVELS, type Genre, type Level, type Song } from '../songs/song';
import { useSettings, useUi } from '../state/store';

const TABS: { value: Genre | 'all'; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'jazz', label: 'Jazz & ragtime' },
  { value: 'ghibli-style', label: 'Ghibli-style' },
  { value: 'imported', label: 'My MIDI files' },
];

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;
const levelLabel = (level: Level | undefined) => LEVELS.find((l) => l.value === level)?.label ?? 'Play';

export function SongLibrary() {
  const open = useUi((s) => s.libraryOpen);
  const patch = useUi((s) => s.patch);
  const bindings = useSettings((s) => s.bindings);
  const octave = useSettings((s) => s.octave);
  const [tab, setTab] = useState<Genre | 'all'>('all');
  const [imported, setImported] = useState(importedEntries);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  // Keys reachable from the computer keyboard right now.
  const reach = useMemo(() => {
    const notes = bindings.map((b) => b.note + octave * 12);
    return notes.length ? [Math.min(...notes), Math.max(...notes)] : [0, -1];
  }, [bindings, octave]);

  if (!open) return null;

  const start = (song: Song) => {
    learn.load(song);
    patch({ libraryOpen: false, learnOpen: true, panel: 'none' });
  };

  const choose = async (entry: SongEntry) => {
    setBusy(entry.id);
    setError(null);
    try {
      start(await entry.load());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not open that song.');
    } finally {
      setBusy(null);
    }
  };

  const onImport = async (file: File | undefined) => {
    if (!file) return;
    setBusy('import');
    setError(null);
    try {
      const song = await importMidiFile(file);
      setImported(importedEntries());
      start(song);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not import that file.');
    } finally {
      setBusy(null);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const families = tab === 'all' ? BUILTIN_FAMILIES : BUILTIN_FAMILIES.filter((f) => f.genre === tab);
  const mine = tab === 'all' || tab === 'imported' ? imported : [];
  const fitsKeys = (range: [number, number]) => range[0] >= reach[0] && range[1] <= reach[1];
  const fitBadge = (range: [number, number]) => {
    const fits = fitsKeys(range);
    return (
      <span className={`fit ${fits ? 'yes' : ''}`} title={`Notes ${noteName(range[0])}–${noteName(range[1])}`}>
        {fits ? 'Fits your keys' : 'Mouse / MIDI'}
      </span>
    );
  };
  const dots = (difficulty: number) => (
    <span className="difficulty" title={`Difficulty ${difficulty} of 5`}>
      {[1, 2, 3, 4, 5].map((d) => <i key={d} className={d <= difficulty ? 'on' : ''} />)}
    </span>
  );

  return (
    <div className="modal-backdrop" onClick={() => patch({ libraryOpen: false })}>
      <div className="modal library" role="dialog" aria-modal aria-label="Song library" onClick={(e) => e.stopPropagation()}>
        <header className="modal-head">
          <h2>Song library</h2>
          <button type="button" className="link" onClick={() => patch({ libraryOpen: false })}>Close</button>
        </header>

        <div className="library-tools">
          <div className="segmented compact" role="tablist">
            {TABS.map((t) => (
              <button key={t.value} type="button" role="tab" aria-selected={tab === t.value} className={tab === t.value ? 'on' : ''} onClick={() => setTab(t.value)}>
                {t.label}
              </button>
            ))}
          </div>
          <button type="button" className="primary" disabled={busy === 'import'} onClick={() => fileRef.current?.click()}>
            {busy === 'import' ? 'Importing…' : 'Import MIDI file'}
          </button>
          <input ref={fileRef} type="file" accept=".mid,.midi,audio/midi" hidden onChange={(e) => onImport(e.target.files?.[0])} />
        </div>

        {error && <p className="library-error">{error}</p>}

        <ul className="song-list">
          {families.map((f) => (
            <li key={f.id} className="song-family">
              <div className="song-row static">
                <span className={`genre-dot ${f.genre}`} aria-hidden />
                <span className="song-main">
                  <span className="song-title">{f.title}</span>
                  <span className="song-sub">{f.composer} · {f.source}</span>
                </span>
                <span className="song-meta">{fitBadge(f.range)}</span>
              </div>
              <div className="levels" role="group" aria-label={`${f.title} arrangements`}>
                {f.versions.map((v) => (
                  <button key={v.id} type="button" className="level-btn" disabled={busy !== null} onClick={() => choose(v)}>
                    <span className="level-name">{busy === v.id ? 'Loading…' : levelLabel(v.level)}</span>
                    <span className="level-meta">
                      {dots(v.difficulty)}
                      <span>{fmt(v.seconds)}</span>
                    </span>
                  </button>
                ))}
              </div>
            </li>
          ))}
          {mine.map((e) => (
            <li key={e.id}>
              <button type="button" className="song-row" disabled={busy !== null} onClick={() => choose(e)}>
                <span className={`genre-dot ${e.genre}`} aria-hidden />
                <span className="song-main">
                  <span className="song-title">{busy === e.id ? 'Loading…' : e.title}</span>
                  <span className="song-sub">{e.composer} · {e.source}</span>
                </span>
                <span className="song-meta">
                  {dots(e.difficulty)}
                  <span>{fmt(e.seconds)}</span>
                  {fitBadge(e.range)}
                </span>
              </button>
              <button type="button" className="link danger" aria-label={`Delete ${e.title}`} onClick={() => { deleteImportedSong(e.id); setImported(importedEntries()); }}>
                Delete
              </button>
            </li>
          ))}
          {families.length + mine.length === 0 && <li className="muted empty">No songs here yet — import a MIDI file.</li>}
        </ul>

        <p className="library-note">
          Every built-in song comes in three arrangements, and all of them stay between C3 and C5, so they fit the computer keyboard.
          Studio Ghibli scores are still under copyright, so they aren’t bundled. Have a Ghibli MIDI file (from sheet music you own or a site
          that shares them)? Import it — it stays in this browser. The two Ghibli-style pieces here are originals; the jazz pieces are public domain.
        </p>
      </div>
    </div>
  );
}
