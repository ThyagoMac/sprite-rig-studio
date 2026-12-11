import { useEditor, editor } from "../state/store";
import { emptyDoc } from "../state/store";
import { pickFiles } from "../io/files";
import { handleFiles } from "../io/importActions";
import { loadSample, saveProjectFile, clearAutosave, SAMPLES, isSampleId, sampleName } from "../io/project";
import { exportZip } from "../io/bundle";
import { viewportApi } from "../viewport/ViewportController";
import type { Tool } from "../state/types";
import { uniqueName } from "../state/ops";
import { TextField } from "./fields";

const TOOLS: { id: Tool; label: string; key: string }[] = [
  { id: "select", label: "Select", key: "Q" },
  { id: "move", label: "Move", key: "W" },
  { id: "rotate", label: "Rotate", key: "E" },
  { id: "scale", label: "Scale", key: "R" },
  { id: "pivot", label: "Pivot", key: "P" },
];

export async function doExport() {
  const s = editor();
  try {
    s.setStatus("Exporting...");
    s.setStatus(await exportZip(s.doc));
  } catch (e) {
    s.setStatus(`Export failed: ${e instanceof Error ? e.message : e}`);
  }
}

export async function doOpen() {
  const files = await pickFiles(".json,.zip,.png", true);
  if (files.length) await handleFiles(files);
}

export function Toolbar() {
  const mode = useEditor((s) => s.mode);
  const tool = useEditor((s) => s.tool);
  const view = useEditor((s) => s.view);
  const views = useEditor((s) => Object.keys(s.doc.character.views).join("|"));
  const name = useEditor((s) => s.doc.character.name);
  const canUndo = useEditor((s) => s.past.length > 0);
  const canRedo = useEditor((s) => s.future.length > 0);
  const showBones = useEditor((s) => s.showBones);
  const defaultView = useEditor((s) => s.doc.character.defaultView);

  const s = editor;
  return (
    <header className="toolbar">
      <div className="brand">Sprite Rig Studio</div>
      <div className="group">
        <button
          title="New project"
          onClick={() => {
            if (!confirm("Start a new empty project? Unsaved changes are lost (the autosave is replaced).")) return;
            clearAutosave();
            s().loadDoc(emptyDoc(), "New project");
          }}
        >
          New
        </button>
        <button title="Open project (.srproj.json), export bundle (.zip) or images (Ctrl+O)" onClick={doOpen}>
          Open
        </button>
        <button title="Save project file (Ctrl+S)" onClick={() => (saveProjectFile(s().doc), s().setStatus("Project saved (download)"))}>
          Save
        </button>
        <button title="Import PNG parts onto the selected bone" onClick={async () => handleFiles(await pickFiles("image/png", true))}>
          + PNGs
        </button>
        <button
          title="Import a parts.json TOGETHER with its PNGs (multi-select) to auto-build a view"
          onClick={async () => handleFiles(await pickFiles(".json,image/png", true))}
        >
          + parts.json
        </button>
        <button title="Export zip for the game: character.rig.json + atlas.json + atlas.png (Ctrl+E)" onClick={doExport}>
          Export
        </button>
        <select
          title="Load a sample project (replaces the current work)"
          value=""
          onChange={async (e) => {
            const id = e.target.value;
            e.target.value = "";
            if (!isSampleId(id)) return;
            if (!confirm(`Load the ${sampleName(id)} sample? Current work is replaced (save first if needed).`)) return;
            s().loadDoc(await loadSample(id), `Loaded ${sampleName(id)} sample`);
            setTimeout(() => viewportApi.current?.fit(), 50);
          }}
        >
          <option value="" disabled>
            Sample...
          </option>
          {SAMPLES.map((x) => (
            <option key={x.id} value={x.id}>
              {x.name}
            </option>
          ))}
        </select>
      </div>
      <div className="group">
        <button disabled={!canUndo} title="Undo (Ctrl+Z)" onClick={() => s().undo()}>
          Undo
        </button>
        <button disabled={!canRedo} title="Redo (Ctrl+Shift+Z / Ctrl+Y)" onClick={() => s().redo()}>
          Redo
        </button>
      </div>
      <div className="group">
        <TextField label="Name" value={name} onCommit={(v) => s().commit((d) => void (d.character.name = v), "Renamed character")} />
        <select title="View (front / side / back ...)" value={view} onChange={(e) => s().set({ view: e.target.value, selection: null, keySel: null, anim: Object.keys(s().doc.character.views[e.target.value]!.animations)[0] ?? null })}>
          {views.split("|").map((v) => (
            <option key={v} value={v}>
              view: {v}
              {v === defaultView ? " (default)" : ""}
            </option>
          ))}
        </select>
        <button
          title="Add an empty view (or import a parts.json into a new view)"
          onClick={() => {
            const n = prompt("New view name:", uniqueName("view", Object.keys(s().doc.character.views)))?.trim();
            if (!n) return;
            s().commit((d) => {
              d.character.views[n] = {
                skeleton: { bones: [{ name: "root", parent: null, x: 0, y: 0, rotation: 0, scaleX: 1, scaleY: 1, length: 0 }] },
                slots: [],
                skins: { default: {} },
                animations: {},
              };
            }, `Added view ${n}`);
            s().set({ view: n, selection: null, anim: null });
          }}
        >
          + View
        </button>
        <button
          title="View options: rename, make default, delete"
          onClick={() => {
            const cmd = prompt(`View "${view}": type a new name to rename, "default" to make it the default view, or "delete" to delete it.`, "");
            if (!cmd) return;
            if (cmd === "default") return s().commit((d) => void (d.character.defaultView = view), `Default view: ${view}`);
            if (cmd === "delete") {
              if (Object.keys(s().doc.character.views).length < 2) return s().setStatus("A character needs at least one view.");
              s().commit((d) => {
                delete d.character.views[view];
                if (d.character.defaultView === view) d.character.defaultView = Object.keys(d.character.views)[0]!;
              }, `Deleted view ${view}`);
              return;
            }
            const n = uniqueName(cmd.trim(), Object.keys(s().doc.character.views));
            s().commit((d) => {
              d.character.views = Object.fromEntries(Object.entries(d.character.views).map(([k, v]) => [k === view ? n : k, v]));
              if (d.character.defaultView === view) d.character.defaultView = n;
            }, `Renamed view to ${n}`);
            s().set({ view: n });
          }}
        >
          ...
        </button>
      </div>
      <div className="group mode">
        <button className={mode === "setup" ? "on" : ""} title="Setup mode (Tab)" onClick={() => s().set({ mode: "setup", playing: false, pending: {} })}>
          Setup
        </button>
        <button className={mode === "animate" ? "on" : ""} title="Animate mode (Tab)" onClick={() => s().set({ mode: "animate" })}>
          Animate
        </button>
      </div>
      <div className="group">
        {TOOLS.map((t) => (
          <button key={t.id} className={tool === t.id ? "on" : ""} title={`${t.label} (${t.key})`} onClick={() => s().set({ tool: t.id })}>
            {t.label}
          </button>
        ))}
        <button className={showBones ? "on" : ""} title="Show bones (B)" onClick={() => s().set({ showBones: !showBones })}>
          Bones
        </button>
        <button title="Frame character (F)" onClick={() => viewportApi.current?.fit()}>
          Fit
        </button>
        <button title="Help & shortcuts (H / ?)" onClick={() => s().set({ helpOpen: true })}>
          ?
        </button>
      </div>
    </header>
  );
}
