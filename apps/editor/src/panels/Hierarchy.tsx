import { useEditor, editor } from "../state/store";
import { deleteSelection, newBone, nudgeDrawOrder } from "../state/actions";
import { addImageSlot } from "../state/ops";
import type { RigViewData } from "@sprite-rig/rig-core/core";

function BoneNode({ view, name, depth }: { view: RigViewData; name: string; depth: number }) {
  const selection = useEditor((s) => s.selection);
  const animatedBones = useEditor((s) => {
    const a = s.anim ? s.doc.character.views[s.view]?.animations[s.anim] : undefined;
    return s.mode === "animate" && a?.bones ? Object.keys(a.bones).join("|") : "";
  });
  const children = view.skeleton.bones.filter((b) => b.parent === name);
  const slots = view.slots.filter((s) => s.bone === name);
  const sel = selection?.type === "bone" && selection.name === name;
  const animated = animatedBones.split("|").includes(name);
  return (
    <>
      <div
        className={`tree-row bone ${sel ? "sel" : ""}`}
        style={{ paddingLeft: 6 + depth * 12 }}
        onClick={() => editor().set({ selection: { type: "bone", name } })}
        title="Bone"
      >
        <span className="icon">🦴</span>
        {name}
        {animated && <span className="badge">keys</span>}
      </div>
      {slots.map((sl) => (
        <div
          key={"s:" + sl.name}
          className={`tree-row slot ${selection?.type === "slot" && selection.name === sl.name ? "sel" : ""}`}
          style={{ paddingLeft: 18 + depth * 12 }}
          onClick={() => editor().set({ selection: { type: "slot", name: sl.name } })}
          title="Slot (image holder)"
        >
          <span className="icon">▣</span>
          {sl.name}
        </div>
      ))}
      {children.map((c) => (
        <BoneNode key={c.name} view={view} name={c.name} depth={depth + 1} />
      ))}
    </>
  );
}

export function Hierarchy() {
  const view = useEditor((s) => s.doc.character.views[s.view]!);
  const images = useEditor((s) => s.doc.images);
  const viewName = useEditor((s) => s.view);
  const selection = useEditor((s) => s.selection);
  const mode = useEditor((s) => s.mode);
  const roots = view.skeleton.bones.filter((b) => b.parent === null);
  const usedPaths = new Set(Object.values(view.skins).flatMap((sk) => Object.values(sk).flatMap((a) => Object.values(a).map((x) => x.path))));
  const viewImages = Object.keys(images).filter((k) => k.startsWith(viewName + "/") || !k.includes("/"));
  const otherImages = Object.keys(images).filter((k) => !viewImages.includes(k));

  const attachImage = (path: string) => {
    const s = editor();
    if (s.mode !== "setup") return s.setStatus("Switch to Setup mode to add slots.");
    const bone =
      selection?.type === "bone" ? selection.name : selection?.type === "slot" ? view.slots.find((x) => x.name === selection.name)!.bone : roots[0]!.name;
    let created = "";
    s.commit((d) => (created = addImageSlot(d, s.view, bone, path)), `Added slot for ${path} on bone ${bone}`);
    s.set({ selection: { type: "slot", name: created } });
  };

  return (
    <div className="panel hierarchy">
      <div className="panel-title">
        Hierarchy
        <span className="spacer" />
        <button disabled={mode !== "setup"} onClick={newBone} title="New child bone of the selection (N)">
          + Bone
        </button>
        <button disabled={!selection || mode !== "setup"} onClick={deleteSelection} title="Delete selection (Del)">
          Del
        </button>
      </div>
      <div className="tree">
        {roots.map((r) => (
          <BoneNode key={r.name} view={view} name={r.name} depth={0} />
        ))}
      </div>

      <div className="panel-title">
        Draw order <small>(front on top)</small>
        <span className="spacer" />
        <button disabled={selection?.type !== "slot" || mode !== "setup"} onClick={() => nudgeDrawOrder(1)} title="Bring forward (])">
          ▲
        </button>
        <button disabled={selection?.type !== "slot" || mode !== "setup"} onClick={() => nudgeDrawOrder(-1)} title="Send backward ([)">
          ▼
        </button>
      </div>
      <div className="tree draworder">
        {[...view.slots].reverse().map((sl) => (
          <div
            key={sl.name}
            className={`tree-row slot ${selection?.type === "slot" && selection.name === sl.name ? "sel" : ""}`}
            onClick={() => editor().set({ selection: { type: "slot", name: sl.name } })}
          >
            <span className="icon">▣</span>
            {sl.name} <small className="muted">→ {sl.bone}</small>
          </div>
        ))}
        {!view.slots.length && <div className="hint">No slots yet. Drop PNGs or a parts.json + PNGs here.</div>}
      </div>

      <div className="panel-title">Images</div>
      <div className="images">
        {[...viewImages, ...otherImages].map((k) => (
          <div key={k} className={`image-item ${usedPaths.has(k) ? "used" : ""}`} title={`${k} - click to add as a new slot on the selected bone`} onClick={() => attachImage(k)}>
            <img src={images[k]!.url} alt={k} />
            <span>{k}</span>
          </div>
        ))}
        {!Object.keys(images).length && <div className="hint">Drag & drop PNG files anywhere.</div>}
      </div>
    </div>
  );
}
