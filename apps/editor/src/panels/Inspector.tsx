import { applyCurve, formatColor, parseColor, CURVE_NAMES, type CurveData } from "@sprite-rig/rig-core/core";
import { useEditor, editor, currentView, snapTime, fps } from "../state/store";
import { editorPose } from "../state/pose";
import { getKey, rebindSlot, renameBone, renameSlot, reparentBone, setBoneKey, setKeyCurve, setSlotKey, getView, setAttachmentPivot } from "../state/ops";
import { keyDrawOrder, keySelectedBone, keySelectedSlot } from "../state/actions";
import { NumField, TextField, applyEdit } from "./fields";
import type { BoneChannel, Doc } from "../state/types";

export function Inspector() {
  const s = useEditor();
  const view = currentView(s);
  const sel = s.selection;
  return (
    <div className="panel inspector">
      <div className="panel-title">Inspector</div>
      {!sel && <div className="hint">Select a bone or slot (click in the viewport or hierarchy). Alt+click / double-click a sprite selects its slot.</div>}
      {sel?.type === "bone" && view.skeleton.bones.some((b) => b.name === sel.name) && <BoneInspector name={sel.name} />}
      {sel?.type === "slot" && view.slots.some((b) => b.name === sel.name) && <SlotInspector name={sel.name} />}
      {s.mode === "animate" && s.keySel && <KeyInspector />}
    </div>
  );
}

function BoneInspector({ name }: { name: string }) {
  const s = useEditor();
  const view = currentView(s);
  const idx = view.skeleton.bones.findIndex((b) => b.name === name);
  const bone = view.skeleton.bones[idx]!;
  const animate = s.mode === "animate" && !!s.anim;
  const values = animate ? editorPose(s).bones[idx]! : bone;
  const pendingFor = s.pending[name];

  const set = (field: "x" | "y" | "rotation" | "scaleX" | "scaleY" | "length", v: number, live: boolean) => {
    if (!animate || field === "length") {
      if (s.mode === "animate" && field !== "length") return editor().setStatus("Select an animation first.");
      return applyEdit((d) => void (getView(d, s.view).skeleton.bones.find((b) => b.name === name)![field] = v), live, `${name}.${field} = ${v}`);
    }
    const channel: BoneChannel = field === "rotation" ? "rotate" : field === "x" || field === "y" ? "translate" : "scale";
    const abs = { ...values, [field]: v };
    if (s.autoKey) applyEdit((d) => setBoneKey(d, s.view, s.anim!, name, channel, snapTime(s.time), abs), live, `Keyed ${name} ${channel}`);
    else editor().set({ pending: { ...s.pending, [name]: { ...pendingFor, [field]: v } } });
  };

  const others = view.skeleton.bones.filter((b) => b.name !== name);
  return (
    <div className="section">
      <div className="section-title">
        Bone {animate && <span className="badge">{s.autoKey ? "auto-key" : pendingFor ? "unkeyed changes - press K" : "pose"}</span>}
      </div>
      <TextField
        label="Name"
        value={name}
        disabled={s.mode !== "setup"}
        onCommit={(v) => {
          let n = "";
          editor().commit((d) => (n = renameBone(d, s.view, name, v)), "Renamed bone");
          editor().set({ selection: { type: "bone", name: n } });
        }}
      />
      <label className="field wide">
        <span>Parent</span>
        <select
          value={bone.parent ?? ""}
          disabled={s.mode !== "setup"}
          onChange={(e) => editor().commit((d) => reparentBone(d, s.view, name, e.target.value || null), `Re-parented ${name}`)}
        >
          <option value="">(none - root)</option>
          {others.map((b) => (
            <option key={b.name} value={b.name}>
              {b.name}
            </option>
          ))}
        </select>
      </label>
      <div className="grid2">
        <NumField label="X" value={values.x} onChange={(v, l) => set("x", v, l)} />
        <NumField label="Y" value={values.y} onChange={(v, l) => set("y", v, l)} />
        <NumField label="Rotation" value={values.rotation} onChange={(v, l) => set("rotation", v, l)} />
        <NumField label="Length" value={bone.length} disabled={s.mode !== "setup"} onChange={(v, l) => set("length", Math.max(0, v), l)} />
        <NumField label="Scale X" step={0.01} value={values.scaleX} onChange={(v, l) => set("scaleX", v, l)} />
        <NumField label="Scale Y" step={0.01} value={values.scaleY} onChange={(v, l) => set("scaleY", v, l)} />
      </div>
      {animate && (
        <div className="row">
          <button onClick={() => keySelectedBone(["rotate"])}>Key rotate</button>
          <button onClick={() => keySelectedBone(["translate"])}>Key move</button>
          <button onClick={() => keySelectedBone(["scale"])}>Key scale</button>
          <button onClick={() => keySelectedBone()} title="K">
            Key all
          </button>
        </div>
      )}
      {s.mode === "setup" && (
        <p className="hint">
          Values are local to the parent. Rotation in degrees, + = clockwise. The bone axis points along local +Y. Pivot tool (P) moves the joint without moving
          children/images.
        </p>
      )}
      {animate && <p className="hint">Values show the animated pose at the current frame. Animation keys are stored relative to the setup pose.</p>}
    </div>
  );
}

function SlotInspector({ name }: { name: string }) {
  const s = useEditor();
  const view = currentView(s);
  const si = view.slots.findIndex((x) => x.name === name);
  const slot = view.slots[si]!;
  const atts = view.skins.default[name] ?? {};
  const att = slot.attachment ? atts[slot.attachment] : undefined;
  const animate = s.mode === "animate" && !!s.anim;
  const pose = animate ? editorPose(s).slots[si]! : undefined;
  const color = pose ? pose.color : parseColor(slot.color);
  const hex = formatColor(color);
  const setup = s.mode === "setup";

  const setColor = (rgb: string | null, alpha: number | null, live: boolean) => {
    const c = parseColor(hex);
    const next = rgb ? { ...parseColor(rgb.slice(1) + "ff"), a: c.a } : { ...c, a: alpha ?? c.a };
    const str = formatColor(next);
    if (animate) applyEdit((d) => setSlotKey(d, s.view, s.anim!, name, "color", snapTime(s.time), { color: str }), live, "Keyed color");
    else applyEdit((d) => void (getView(d, s.view).slots[si]!.color = str), live, "Slot color");
  };

  const setAtt = (field: "x" | "y" | "rotation" | "scaleX" | "scaleY" | "width" | "height", v: number, live: boolean) =>
    applyEdit((d) => {
      const a = getView(d, s.view).skins.default[name]![slot.attachment!]!;
      a[field] = v;
    }, live, `${name}.${field} = ${v}`);
  const setPivot = (px: number, py: number, live: boolean) =>
    applyEdit((d) => setAttachmentPivot(getView(d, s.view).skins.default[name]![slot.attachment!]!, px, py), live, "Pivot");

  return (
    <div className="section">
      <div className="section-title">Slot</div>
      <TextField
        label="Name"
        value={name}
        disabled={!setup}
        onCommit={(v) => {
          let n = "";
          editor().commit((d) => (n = renameSlot(d, s.view, name, v)), "Renamed slot");
          editor().set({ selection: { type: "slot", name: n } });
        }}
      />
      <label className="field wide">
        <span>Bone</span>
        <select value={slot.bone} disabled={!setup} onChange={(e) => editor().commit((d) => rebindSlot(d, s.view, name, e.target.value), `Bound ${name} to ${e.target.value}`)}>
          {view.skeleton.bones.map((b) => (
            <option key={b.name}>{b.name}</option>
          ))}
        </select>
      </label>
      <label className="field wide">
        <span>Attachment</span>
        <select
          value={(pose ? pose.attachment : slot.attachment) ?? ""}
          onChange={(e) => {
            const v = e.target.value || null;
            if (animate) editor().commit((d) => setSlotKey(d, s.view, s.anim!, name, "attachment", snapTime(s.time), { attachment: v }), "Keyed attachment");
            else editor().commit((d) => void (getView(d, s.view).slots[si]!.attachment = v), "Attachment");
          }}
        >
          <option value="">(none)</option>
          {Object.keys(atts).map((a) => (
            <option key={a}>{a}</option>
          ))}
        </select>
      </label>
      <div className="grid2">
        <label className="field">
          <span>Tint</span>
          <input type="color" value={"#" + hex.slice(0, 6)} onChange={(e) => setColor(e.target.value, null, false)} />
        </label>
        <NumField label="Alpha" step={0.01} value={Math.round(color.a * 100) / 100} onChange={(v, l) => setColor(null, Math.max(0, Math.min(1, v)), l)} />
      </div>
      {animate && (
        <div className="row">
          <button onClick={keySelectedSlot}>Key slot (K)</button>
          <button onClick={keyDrawOrder}>Key draw order</button>
        </div>
      )}
      {setup && att && (
        <>
          <div className="section-title">Region attachment "{slot.attachment}"</div>
          <label className="field wide">
            <span>Image</span>
            <select value={att.path} onChange={(e) => {
              const img = s.doc.images[e.target.value]!;
              editor().commit((d: Doc) => {
                const a = getView(d, s.view).skins.default[name]![slot.attachment!]!;
                a.path = e.target.value;
                a.width = img.width;
                a.height = img.height;
              }, "Changed image");
            }}>
              {Object.keys(s.doc.images).map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          </label>
          <div className="grid2">
            <NumField label="X" value={att.x} onChange={(v, l) => setAtt("x", v, l)} />
            <NumField label="Y" value={att.y} onChange={(v, l) => setAtt("y", v, l)} />
            <NumField label="Rotation" value={att.rotation} onChange={(v, l) => setAtt("rotation", v, l)} />
            <span />
            <NumField label="Scale X" step={0.01} value={att.scaleX} onChange={(v, l) => setAtt("scaleX", v, l)} />
            <NumField label="Scale Y" step={0.01} value={att.scaleY} onChange={(v, l) => setAtt("scaleY", v, l)} />
            <NumField label="Width" value={att.width} onChange={(v, l) => setAtt("width", Math.max(1, v), l)} />
            <NumField label="Height" value={att.height} onChange={(v, l) => setAtt("height", Math.max(1, v), l)} />
            <NumField label="Pivot X" value={att.pivotX} onChange={(v, l) => setPivot(v, att.pivotY, l)} title="Pivot inside the image (px). Changing it keeps the image in place." />
            <NumField label="Pivot Y" value={att.pivotY} onChange={(v, l) => setPivot(att.pivotX, v, l)} title="Pivot inside the image (px). Changing it keeps the image in place." />
          </div>
          <div className="row">
            <button
              onClick={() =>
                editor().commit((d) => {
                  const a = getView(d, s.view).skins.default[name]![slot.attachment!]!;
                  const img = s.doc.images[a.path];
                  a.scaleX = 1;
                  a.scaleY = 1;
                  if (img) (a.width = img.width), (a.height = img.height);
                }, "Reset size")
              }
            >
              Reset size
            </button>
            <button onClick={() => editor().commit((d) => setAttachmentPivot(getView(d, s.view).skins.default[name]![slot.attachment!]!, att.width / 2, att.height / 2), "Centered pivot")}>
              Center pivot
            </button>
          </div>
          <p className="hint">Position/rotation are in bone space; the pivot (image px) sits at X/Y. Width/Height resize the image; Scale is applied on top.</p>
        </>
      )}
    </div>
  );
}

function KeyInspector() {
  const s = useEditor();
  const view = currentView(s);
  const anim = s.anim ? view.animations[s.anim] : undefined;
  const ref = s.keySel!;
  const key = getKey(anim, ref);
  if (!key) return null;
  const curve = (key.curve as CurveData | undefined) ?? "linear";
  const isBezier = Array.isArray(curve);
  const hasCurve = ref.kind === "bone" || (ref.kind === "slot" && ref.channel === "color");
  const setCurve = (c: CurveData) => editor().commit((d) => setKeyCurve(d, s.view, s.anim!, ref, c), "Curve changed");
  return (
    <div className="section">
      <div className="section-title">
        Key: {ref.kind === "bone" || ref.kind === "slot" ? `${ref.name} / ${ref.channel}` : ref.kind} @ frame {Math.round(ref.time * fps(s))}
      </div>
      <div className="hint mono">{JSON.stringify(key)}</div>
      {hasCurve && (
        <>
          <label className="field wide">
            <span>Curve</span>
            <select value={isBezier ? "bezier" : (curve as string)} onChange={(e) => setCurve(e.target.value === "bezier" ? [0.25, 0.1, 0.25, 1] : (e.target.value as CurveData))}>
              {CURVE_NAMES.map((c) => (
                <option key={c}>{c}</option>
              ))}
              <option value="bezier">bezier (custom)</option>
            </select>
          </label>
          {isBezier && (
            <div className="grid2">
              {(["x1", "y1", "x2", "y2"] as const).map((lbl, i) => (
                <NumField
                  key={lbl}
                  label={lbl}
                  step={0.01}
                  value={(curve as number[])[i]!}
                  onChange={(v) => {
                    const c = [...(curve as number[])] as [number, number, number, number];
                    c[i] = i % 2 === 0 ? Math.max(0, Math.min(1, v)) : v;
                    setCurve(c);
                  }}
                />
              ))}
            </div>
          )}
          <CurvePreview curve={curve} />
          <p className="hint">The curve shapes the motion from this key to the next one.</p>
        </>
      )}
    </div>
  );
}

function CurvePreview({ curve }: { curve: CurveData }) {
  const pts: string[] = [];
  for (let i = 0; i <= 40; i++) {
    const p = i / 40;
    pts.push(`${4 + p * 112},${66 - applyCurve(curve, p) * 60}`);
  }
  return (
    <svg className="curve" width={120} height={72}>
      <rect x={4} y={6} width={112} height={60} fill="none" stroke="#3a4152" />
      <polyline points={pts.join(" ")} fill="none" stroke="#ffa23a" strokeWidth={2} />
    </svg>
  );
}
