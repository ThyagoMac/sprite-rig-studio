import { editor } from "./state/store";
import { deleteSelection, jumpKey, keySelectedBone, newBone, nudgeDrawOrder, stepFrame, togglePlay } from "./state/actions";
import { saveProjectFile } from "./io/project";
import { viewportApi } from "./viewport/ViewportController";
import { doExport, doOpen } from "./panels/Toolbar";

export const SHORTCUTS: [string, string][] = [
  ["Ctrl+Z / Ctrl+Shift+Z / Ctrl+Y", "Undo / Redo"],
  ["Ctrl+S", "Save project (.srproj.json)"],
  ["Ctrl+O", "Open project / export zip / images"],
  ["Ctrl+E", "Export zip for the game"],
  ["Tab", "Toggle Setup / Animate mode"],
  ["Q W E R P", "Tools: Select, Move, Rotate, Scale, Pivot"],
  ["N", "New child bone (Setup)"],
  ["Delete / Backspace", "Delete selected key (Animate) or bone/slot (Setup)"],
  ["[ / ]", "Send slot backward / bring forward (draw order)"],
  ["Space", "Play / pause"],
  [", / .", "Previous / next frame"],
  ["Shift+, / Shift+.", "Previous / next key"],
  ["Home / End", "First / last frame"],
  ["K", "Key the selected bone (all channels) or slot"],
  ["O", "Toggle onion skin"],
  ["B", "Show / hide bones"],
  ["F", "Frame the character"],
  ["Esc", "Clear selection"],
  ["H or ?", "Help"],
  ["Mouse wheel / right or middle drag", "Zoom / pan (Select tool: drag on empty space pans)"],
  ["Click sprite / Alt+click (or double-click)", "Select its bone / select its slot"],
  ["Shift while rotating / scaling", "Snap 15° / non-uniform scale along bone axes"],
];

export function installShortcuts(): () => void {
  const onKey = (e: KeyboardEvent) => {
    const t = e.target as HTMLElement;
    if (t && (t.tagName === "INPUT" || t.tagName === "SELECT" || t.tagName === "TEXTAREA")) return;
    const s = editor();
    const ctrl = e.ctrlKey || e.metaKey;
    const k = e.key;
    const handled = () => e.preventDefault();
    if (ctrl) {
      if (k.toLowerCase() === "z" && e.shiftKey) return handled(), s.redo();
      if (k.toLowerCase() === "z") return handled(), s.undo();
      if (k.toLowerCase() === "y") return handled(), s.redo();
      if (k.toLowerCase() === "s") return handled(), saveProjectFile(s.doc), s.setStatus("Project saved (download)");
      if (k.toLowerCase() === "o") return handled(), void doOpen();
      if (k.toLowerCase() === "e") return handled(), void doExport();
      return;
    }
    if (e.altKey) return;
    switch (k) {
      case "Tab":
        handled();
        s.set({ mode: s.mode === "setup" ? "animate" : "setup", playing: false, pending: {} });
        return;
      case "q": case "Q": return s.set({ tool: "select" });
      case "w": case "W": return s.set({ tool: "move" });
      case "e": case "E": return s.set({ tool: "rotate" });
      case "r": case "R": return s.set({ tool: "scale" });
      case "p": case "P": return s.set({ tool: "pivot" });
      case "n": case "N": return handled(), newBone();
      case "Delete": case "Backspace": return handled(), deleteSelection();
      case "[": return nudgeDrawOrder(-1);
      case "]": return nudgeDrawOrder(1);
      case " ": return handled(), togglePlay();
      case ",": return stepFrame(-1);
      case ".": return stepFrame(1);
      case "<": return jumpKey(-1);
      case ">": return jumpKey(1);
      case "Home": return s.set({ playing: false }), s.setTime(0);
      case "End": {
        const a = s.anim ? s.doc.character.views[s.view]!.animations[s.anim] : undefined;
        if (a) s.set({ playing: false }), s.setTime(a.duration);
        return;
      }
      case "k": case "K": return keySelectedBone();
      case "o": case "O": return s.set({ onion: { ...s.onion, enabled: !s.onion.enabled } });
      case "b": case "B": return s.set({ showBones: !s.showBones });
      case "f": case "F": return viewportApi.current?.fit();
      case "Escape": return s.set({ selection: null, keySel: null, helpOpen: false });
      case "h": case "H": case "?": return s.set({ helpOpen: !s.helpOpen });
    }
  };
  window.addEventListener("keydown", onKey);
  return () => window.removeEventListener("keydown", onKey);
}
