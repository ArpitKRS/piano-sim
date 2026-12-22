import { useCallback, useEffect, useRef } from 'react';
import { EditBanner } from './components/EditBanner';
import { LearnPanel } from './components/LearnPanel';
import { SongLibrary } from './components/SongLibrary';
import { NowPlaying } from './components/NowPlaying';
import { Piano } from './components/Piano';
import { SettingsPanel } from './components/SettingsPanel';
import { StartOverlay } from './components/StartOverlay';
import { TopBar } from './components/TopBar';
import { attachKeyboard } from './input/keyboard';
import { loadKeyboardLayout } from './input/keyLabels';
import { attachMidi } from './input/midi';
import { engine, piano, SAMPLE_BASE_URL } from './instance';
import { useUi } from './state/store';

export default function App() {
  const started = useUi((s) => s.started);
  const panel = useUi((s) => s.panel);
  const learnOpen = useUi((s) => s.learnOpen);
  const patch = useUi((s) => s.patch);
  const cleanups = useRef<(() => void)[]>([]);

  useEffect(() => {
    engine
      .load(SAMPLE_BASE_URL, (n, total) => patch({ loadProgress: n / total }))
      .then(() => patch({ loadProgress: 1 }))
      .catch((err: unknown) => patch({ loadError: err instanceof Error ? err.message : 'Could not load the piano samples.' }));
  }, [patch]);

  const start = useCallback(() => {
    if (useUi.getState().started) return;
    void engine.resume();
    patch({ started: true });
    void loadKeyboardLayout();
    cleanups.current.push(attachKeyboard(piano));
    void attachMidi(piano, (midi) => patch({ midi })).then((off) => cleanups.current.push(off));
  }, [patch]);

  useEffect(() => () => cleanups.current.splice(0).forEach((fn) => fn()), []);

  return (
    <div className="app">
      <TopBar />
      <main className={`stage ${learnOpen && panel !== 'settings' ? 'learning' : ''}`}>
        {panel === 'settings' ? <SettingsPanel /> : learnOpen ? <LearnPanel /> : <NowPlaying />}
      </main>
      <EditBanner />
      <Piano />
      <SongLibrary />
      {!started && <StartOverlay onStart={start} />}
    </div>
  );
}
