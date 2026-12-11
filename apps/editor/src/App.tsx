import { useEffect, useState } from "react";
import { Toolbar } from "./panels/Toolbar";
import { Hierarchy } from "./panels/Hierarchy";
import { Inspector } from "./panels/Inspector";
import { Animations } from "./panels/Animations";
import { Timeline } from "./panels/Timeline";
import { Viewport } from "./viewport/Viewport";
import { useEditor, editor } from "./state/store";
import { installShortcuts, SHORTCUTS } from "./shortcuts";
import { handleFiles } from "./io/importActions";
import { autosave, isSampleId, loadAutosave, loadSample, sampleName } from "./io/project";
import { viewportApi } from "./viewport/ViewportController";

export function App() {
  const mode = useEditor((s) => s.mode);
  const status = useEditor((s) => s.status);
  const helpOpen = useEditor((s) => s.helpOpen);
  const [dragOver, setDragOver] = useState(false);

  useEffect(() => installShortcuts(), []);

  // Startup: ?sample (or ?sample=thrust / ?sample=shewolf / ?sample=widow / ?sample=princess) forces a sample, otherwise autosave, otherwise the Justice sample.
  useEffect(() => {
    void (async () => {
      const params = new URLSearchParams(location.search);
      try {
        const auto = params.has("sample") ? null : await loadAutosave();
        if (auto) editor().loadDoc(auto, "Restored autosave");
        else {
          const wanted = params.get("sample");
          const id = isSampleId(wanted) ? wanted : "justice";
          editor().loadDoc(await loadSample(id), `Loaded ${sampleName(id)} sample`);
        }
      } catch (e) {
        editor().setStatus(`Startup: ${e instanceof Error ? e.message : e}`);
      }
      const view = params.get("view");
      const anim = params.get("anim");
      if (view && editor().doc.character.views[view]) editor().set({ view, anim: Object.keys(editor().doc.character.views[view]!.animations)[0] ?? null });
      if (anim) editor().set({ anim, mode: "animate" });
      setTimeout(() => viewportApi.current?.fit(), 60);
    })();
  }, []);

  // Debounced autosave to localStorage.
  useEffect(() => {
    let timer: number | undefined;
    let lastRev = editor().revision;
    return useEditor.subscribe((s) => {
      if (s.revision === lastRev) return;
      lastRev = s.revision;
      clearTimeout(timer);
      timer = window.setTimeout(() => {
        const err = autosave(editor().doc);
        if (err) editor().setStatus(`Autosave failed (${err}) - save the project file instead (Ctrl+S).`);
      }, 800);
    });
  }, []);

  return (
    <div
      className={`app ${dragOver ? "dragover" : ""}`}
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={(e) => e.currentTarget === e.target && setDragOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragOver(false);
        void handleFiles([...e.dataTransfer.files]);
      }}
    >
      <Toolbar />
      <div className="main">
        <aside className="left">
          <Hierarchy />
        </aside>
        <section className="center">
          <Viewport />
          {mode === "animate" && <Timeline />}
        </section>
        <aside className="right">
          <Inspector />
          <Animations />
        </aside>
      </div>
      <footer className="statusbar">{status}</footer>
      {helpOpen && <Help />}
      {dragOver && <div className="drop-overlay">Drop PNGs, parts.json + PNGs, a .srproj.json project or an exported .zip</div>}
    </div>
  );
}

function Help() {
  return (
    <div className="modal" onClick={() => editor().set({ helpOpen: false })}>
      <div className="modal-body" onClick={(e) => e.stopPropagation()}>
        <h2>Sprite Rig Studio - help</h2>
        <ol>
          <li>Import parts: drop PNGs (they become slots on the selected bone) or a parts.json together with its PNGs (builds a full rig view).</li>
          <li>Setup mode: create bones (N), parent them, bind slots, adjust images (position, rotation, size, pivot) and draw order.</li>
          <li>Animate mode: create an animation, move the playhead, pose bones (auto-key on) or press K to key. Set curves on keys, add events.</li>
          <li>Export: zip with character.rig.json + atlas.json + atlas.png. Load it in the game with rig-core's loadCharacter().</li>
          <li>Re-open: Open the exported zip (or your .srproj.json) to fix and re-export.</li>
        </ol>
        <table>
          <tbody>
            {SHORTCUTS.map(([k, d]) => (
              <tr key={k}>
                <td className="mono">{k}</td>
                <td>{d}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <button onClick={() => editor().set({ helpOpen: false })}>Close</button>
      </div>
    </div>
  );
}
