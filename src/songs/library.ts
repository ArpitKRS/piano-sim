import { Midi } from '@tonejs/midi';
import { SONG_FAMILIES } from './builtins';
import { songFromMidi } from './midiImport';
import { noteRange, parseSong, songSeconds, type Genre, type Level, type Song } from './song';

export interface SongEntry {
  id: string;
  title: string;
  composer: string;
  genre: Genre;
  difficulty: number;
  source: string;
  license: string;
  level?: Level;
  /** Approximate length in seconds at 100% speed. */
  seconds: number;
  /** Lowest and highest note. */
  range: [number, number];
  load: () => Promise<Song>;
}

/** A built-in song with its beginner, intermediate and advanced arrangements. */
export interface FamilyEntry {
  id: string;
  title: string;
  composer: string;
  genre: Genre;
  source: string;
  /** Lowest and highest note across all three arrangements. */
  range: [number, number];
  versions: SongEntry[];
}

const fromSong = (song: Song): SongEntry => ({
  id: song.id,
  title: song.title,
  composer: song.composer,
  genre: song.genre,
  difficulty: song.difficulty,
  source: song.source,
  license: song.license,
  level: song.level,
  seconds: Math.round(songSeconds(song)),
  range: noteRange(song),
  load: () => Promise.resolve(song),
});

export const BUILTIN_FAMILIES: FamilyEntry[] = SONG_FAMILIES.map((f) => {
  const versions = f.versions.map((v) => fromSong(v.song));
  return {
    id: f.id,
    title: f.title,
    composer: f.composer,
    genre: f.genre,
    source: f.source,
    range: [Math.min(...versions.map((v) => v.range[0])), Math.max(...versions.map((v) => v.range[1]))],
    versions,
  };
});

export const BUILTIN_SONGS: SongEntry[] = BUILTIN_FAMILIES.flatMap((f) => f.versions);

/** The other arrangements of a built-in song (empty for imported songs). */
export const versionsOf = (song: Pick<Song, 'family'>): SongEntry[] =>
  BUILTIN_FAMILIES.find((f) => f.id === song.family)?.versions ?? [];

// ── Imported songs, kept in this browser ──
const STORAGE_KEY = 'ivory-songs';

export function loadImportedSongs(): Song[] {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]');
    if (!Array.isArray(raw)) return [];
    const out: Song[] = [];
    for (const item of raw) {
      try {
        out.push(parseSong(item));
      } catch {
        /* skip a damaged entry */
      }
    }
    return out;
  } catch {
    return [];
  }
}

function saveImported(songs: Song[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(songs));
  } catch {
    throw new Error('Not enough browser storage to keep this song. Delete an imported song and try again.');
  }
}

export async function importMidiFile(file: File): Promise<Song> {
  if (file.size > 2_000_000) throw new Error('That file is too large for a piano MIDI file (2 MB max).');
  let midi: Midi;
  try {
    midi = new Midi(await file.arrayBuffer());
  } catch {
    throw new Error('That file is not a readable MIDI file.');
  }
  const title = (midi.header.name || file.name.replace(/\.midi?$/i, '')).slice(0, 120) || 'Imported song';
  const song = songFromMidi(midi, {
    id: `import-${Date.now().toString(36)}`,
    title,
    composer: 'Imported MIDI',
    genre: 'imported',
    difficulty: 3,
    source: file.name.slice(0, 200),
    license: 'Your own file',
  });
  saveImported([...loadImportedSongs(), song]);
  return song;
}

export function deleteImportedSong(id: string): void {
  saveImported(loadImportedSongs().filter((s) => s.id !== id));
}

export const importedEntries = (): SongEntry[] => loadImportedSongs().map(fromSong);
