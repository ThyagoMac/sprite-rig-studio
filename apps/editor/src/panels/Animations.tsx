import { useEditor, editor } from "../state/store";
import { createAnimation, deleteCurrentAnimation, duplicateCurrentAnimation, renameCurrentAnimation } from "../state/actions";

export function Animations() {
  const anims = useEditor((s) => Object.keys(s.doc.character.views[s.view]!.animations).join("|"));
  const current = useEditor((s) => s.anim);
  const mode = useEditor((s) => s.mode);
  const list = anims ? anims.split("|") : [];
  return (
    <div className="panel animations">
      <div className="panel-title">
        Animations
        <span className="spacer" />
        <button onClick={createAnimation} title="New animation">
          +
        </button>
        <button disabled={!current} onClick={renameCurrentAnimation} title="Rename">
          Ren
        </button>
        <button disabled={!current} onClick={duplicateCurrentAnimation} title="Duplicate">
          Dup
        </button>
        <button disabled={!current} onClick={deleteCurrentAnimation} title="Delete">
          Del
        </button>
      </div>
      <div className="tree">
        {list.map((a) => (
          <div
            key={a}
            className={`tree-row ${a === current ? "sel" : ""}`}
            onClick={() => editor().set({ anim: a, time: 0, keySel: null, pending: {}, mode: "animate" })}
            onDoubleClick={renameCurrentAnimation}
          >
            <span className="icon">▶</span>
            {a}
          </div>
        ))}
        {!list.length && <div className="hint">No animations in this view yet.</div>}
      </div>
      {mode === "setup" && list.length > 0 && <div className="hint">Click an animation (or press Tab) to animate.</div>}
    </div>
  );
}
