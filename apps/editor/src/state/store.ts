import { create } from "zustand";
import { produce, setAutoFreeze } from "immer";
import type { Doc, KeyRef, Mode, PendingPose, Selection, Tool } from "./types";
import { emptyCharacter } from "./types";

// Docs are treated as immutable snapshots; freezing makes undo snapshots safe.
setAutoFreeze(true);

const HISTORY_LIMIT = 200;

export interface OnionSettings {
  enabled: boolean;
  /** Ghosts before and after the current frame. */
  count: number;
  /** Frames between ghosts. */
  step: number;
}

export interface EditorState {
  doc: Doc;
  past: Doc[];
  future: Doc[];
  /** Snapshot taken at the start of a drag gesture (one undo step per gesture). */
  gestureStart: Doc | null;
  /** Increments on every save-worthy change (autosave). */
  revision: number;

  view: string;
  mode: Mode;
  tool: Tool;
  selection: Selection;
  anim: string | null;
  /** Seconds. */
  time: number;
  playing: boolean;
  loop: boolean;
  autoKey: boolean;
  onion: OnionSettings;
  keySel: KeyRef | null;
  pending: PendingPose;
  showBones: boolean;
  status: string;
  helpOpen: boolean;

  commit(recipe: (d: Doc) => void, status?: string): void;
  beginGesture(): void;
  live(recipe: (d: Doc) => void): void;
  endGesture(status?: string): void;
  undo(): void;
  redo(): void;
  loadDoc(doc: Doc, status?: string): void;
  set(partial: Partial<EditorState>): void;
  setTime(t: number): void;
  setStatus(s: string): void;
}

export function emptyDoc(): Doc {
  return { character: emptyCharacter(), images: {} };
}

/** Keeps UI state consistent with the document (e.g. after undo or delete). */
function sanitize(s: EditorState, doc: Doc): Partial<EditorState> {
  const out: Partial<EditorState> = {};
  const views = doc.character.views;
  const view = views[s.view] ? s.view : doc.character.defaultView in views ? doc.character.defaultView : Object.keys(views)[0]!;
  if (view !== s.view) out.view = view;
  const v = views[view]!;
  if (s.selection?.type === "bone" && !v.skeleton.bones.some((b) => b.name === s.selection!.name)) out.selection = null;
  if (s.selection?.type === "slot" && !v.slots.some((b) => b.name === s.selection!.name)) out.selection = null;
  const animNames = Object.keys(v.animations);
  if (!s.anim || !v.animations[s.anim]) out.anim = animNames[0] ?? null;
  return out;
}

export const useEditor = create<EditorState>()((set, get) => ({
  doc: emptyDoc(),
  past: [],
  future: [],
  gestureStart: null,
  revision: 0,

  view: "front",
  mode: "setup",
  tool: "select",
  selection: null,
  anim: null,
  time: 0,
  playing: false,
  loop: true,
  autoKey: true,
  onion: { enabled: false, count: 2, step: 2 },
  keySel: null,
  pending: {},
  showBones: true,
  status: "Ready",
  helpOpen: false,

  commit(recipe, status) {
    const s = get();
    const next = produce(s.doc, (d) => {
      recipe(d);
    });
    if (next === s.doc) return;
    set({
      doc: next,
      past: [...s.past, s.doc].slice(-HISTORY_LIMIT),
      future: [],
      revision: s.revision + 1,
      ...(status ? { status } : {}),
      ...sanitize(s, next),
    });
  },

  beginGesture() {
    set({ gestureStart: get().doc });
  },

  live(recipe) {
    const s = get();
    const next = produce(s.doc, (d) => {
      recipe(d);
    });
    if (next !== s.doc) set({ doc: next });
  },

  endGesture(status) {
    const s = get();
    const start = s.gestureStart;
    if (!start) return;
    if (start === s.doc) return set({ gestureStart: null });
    set({
      gestureStart: null,
      past: [...s.past, start].slice(-HISTORY_LIMIT),
      future: [],
      revision: s.revision + 1,
      ...(status ? { status } : {}),
      ...sanitize(s, s.doc),
    });
  },

  undo() {
    const s = get();
    const prev = s.past[s.past.length - 1];
    if (!prev) return set({ status: "Nothing to undo" });
    set({ doc: prev, past: s.past.slice(0, -1), future: [s.doc, ...s.future], revision: s.revision + 1, status: "Undo", pending: {}, ...sanitize(s, prev) });
  },

  redo() {
    const s = get();
    const next = s.future[0];
    if (!next) return set({ status: "Nothing to redo" });
    set({ doc: next, past: [...s.past, s.doc], future: s.future.slice(1), revision: s.revision + 1, status: "Redo", pending: {}, ...sanitize(s, next) });
  },

  loadDoc(doc, status) {
    const s = get();
    const view = doc.character.defaultView in doc.character.views ? doc.character.defaultView : Object.keys(doc.character.views)[0]!;
    set({
      doc,
      past: [],
      future: [],
      revision: s.revision + 1,
      view,
      selection: null,
      keySel: null,
      pending: {},
      time: 0,
      playing: false,
      anim: Object.keys(doc.character.views[view]!.animations)[0] ?? null,
      status: status ?? "Loaded",
    });
  },

  set(partial) {
    set(partial);
  },

  setTime(t) {
    const s = get();
    set({ time: Math.max(0, t), pending: Object.keys(s.pending).length ? {} : s.pending });
  },

  setStatus(status) {
    set({ status });
  },
}));

export const editor = () => useEditor.getState();

/** Current view data (convenience). */
export function currentView(s: EditorState = editor()) {
  return s.doc.character.views[s.view]!;
}

export function currentAnim(s: EditorState = editor()) {
  return s.anim ? currentView(s).animations[s.anim] : undefined;
}

export function fps(s: EditorState = editor()) {
  return s.doc.character.fps || 30;
}

export function snapTime(t: number, s: EditorState = editor()) {
  const f = fps(s);
  return Math.round((Math.round(t * f) / f) * 10000) / 10000;
}
