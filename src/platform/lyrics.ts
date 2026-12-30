import type { Appearance } from "../app/lyricAppearance";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";

export type Timing = "none" | "line" | "word";
export type LyricsFormat =
  "plain" | "lrc" | "enhancedLrc" | "lyricsfile" | "instrumental";
export type Provider = "local" | "lrclib";
export type Confidence = "exact" | "manual" | "imported";
type Identity = {
  title: string;
  artist: string;
  album: string;
  durationMs: number | null;
};
export type Token = {
  id: number;
  text: string;
  startMs: number | null;
  endMs: number | null;
};
export type Line = {
  id: number;
  text: string;
  startMs: number | null;
  endMs: number | null;
  gap: boolean;
  tokens: Token[];
};
export type Annotation = {
  kind: "emoji";
  lineId: number;
  firstToken: number;
  lastToken: number;
  value: string;
  id?: string | null;
  afterUtf16?: number | null;
  category?: string | null;
  label?: string | null;
};
export type LyricsDocument = {
  version: number;
  track: Identity;
  source: Provider;
  providerId: number | null;
  format: LyricsFormat;
  timing: Timing;
  confidence: Confidence;
  original: string;
  metadata: Record<string, string>;
  fileOffsetMs: number;
  lines: Line[];
  annotations: Annotation[];
};
export type Candidate = {
  id: number;
  trackName: string;
  artistName: string;
  albumName: string;
  duration: number | null;
  hasWordSync: boolean;
  hasSyncedLyrics: boolean;
  instrumental: boolean;
};
export type LyricsState = {
  revision: number;
  generation: number | null;
  status: string;
  track: Identity | null;
  provider: Provider | null;
  capabilities: Timing[];
  timing: Timing;
  format: LyricsFormat | null;
  confidence: Confidence | null;
  cache: string;
  storage: string;
  globalOffsetMs: number;
  trackOffsetMs: number;
  fileOffsetMs: number;
  documentId: number | null;
  appearance: Appearance;
  annotationRevision: number;
  annotationCount: number;
  manual: boolean;
  candidates: Candidate[];
  error: string | null;
};
export type Edit =
  | { kind: "retry" | "restore" }
  | { kind: "offset"; milliseconds: number }
  | { kind: "search"; query: string }
  | { kind: "select"; id: number }
  | { kind: "import"; name: string; text: string };

export const getLyricsState = () => invoke<LyricsState>("lyrics_state");
export const getLyricsDocument = (id: number, generation: number) =>
  invoke<LyricsDocument>("lyrics_document", { id, generation });
export const getLyricsAnnotations = (
  id: number,
  generation: number,
  revision: number,
) => invoke<Annotation[]>("lyrics_annotations", { id, generation, revision });
export const listenLyrics = (update: (state: LyricsState) => void) =>
  listen<LyricsState>("lyrics-state", (event) => update(event.payload));
export const configureLyrics = (settings: {
  online: boolean;
  contact: string;
  globalOffsetMs: number;
  appearance: Appearance;
}) => invoke<void>("lyrics_settings", { settings });
export const editLyrics = (generation: number, edit: Edit) =>
  invoke<void>("lyrics_edit", { generation, edit });
