import { useEffect } from 'react';
import { useUi } from '../state/store';

/** Browsers block audio until the user interacts; this screen loads the piano and waits for that first gesture. */
export function StartOverlay({ onStart }: { onStart: () => void }) {
  const { loadProgress, loadError } = useUi();
  const ready = loadProgress >= 1 && !loadError;

  useEffect(() => {
    if (!ready) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      e.preventDefault();
      onStart();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [ready, onStart]);

  return (
    <div className="overlay" onClick={ready ? onStart : undefined} role="dialog" aria-modal aria-label="Start the piano">
      <div className="overlay-card">
        <div className="overlay-title">Ivory</div>
        <div className="overlay-sub">A concert grand, under your fingers.</div>
        {loadError ? (
          <p className="overlay-error">{loadError}</p>
        ) : (
          <>
            <div className="progress" aria-label="Loading piano samples">
              <div style={{ width: `${Math.round(loadProgress * 100)}%` }} />
            </div>
            <button type="button" className="start" disabled={!ready} onClick={onStart}>
              {ready ? 'Click or press any key to play' : `Tuning the strings… ${Math.round(loadProgress * 100)}%`}
            </button>
          </>
        )}
        <p className="overlay-foot">Best with headphones. Plug in a MIDI keyboard any time.</p>
      </div>
    </div>
  );
}
