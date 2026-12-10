import { useRef } from "react";
import { useEditor, editor, currentView, fps, snapTime } from "../state/store";
import { jumpKey, keySelectedBone, stepFrame, togglePlay } from "../state/actions";
import { addEvent, moveKey } from "../state/ops";
import { NumField } from "./fields";
import type { KeyRef } from "../state/types";

const FRAME_W = 14;
const LABEL_W = 170;

interface Row {
  id: string;
  label: string;
  sub?: string;
  kind: KeyRef["kind"];
  name: string;
  channel?: string;
  keys: { time: number; name?: string | null }[];
  color: string;
  select?: () => void;
}

const CH_COLORS: Record<string, string> = {
  rotate: "#5fd38d",
  translate: "#5fa8ff",
  scale: "#ffb347",
  attachment: "#d78cff",
  color: "#ff6b8b",
  drawOrder: "#c0c0c0",
  event: "#ffe14d",
};

export function Timeline() {
  const s = useEditor();
  const view = currentView(s);
  const anim = s.anim ? view.animations[s.anim] : undefined;
  const scrollRef = useRef<HTMLDivElement>(null);
  const f = fps(s);
  if (!anim) {
    return (
      <div className="timeline empty">
        <div className="hint">No animation selected. Create one in the Animations panel (right) to start keying.</div>
      </div>
    );
  }
  const frames = Math.max(1, Math.round(anim.duration * f));
  const curFrame = s.time * f;

  // ---- rows
  const rows: Row[] = [];
  rows.push({ id: "events", label: "Events", kind: "event", name: "", keys: anim.events ?? [], color: CH_COLORS.event! });
  if (anim.drawOrder?.length) rows.push({ id: "draworder", label: "Draw order", kind: "drawOrder", name: "", keys: anim.drawOrder, color: CH_COLORS.drawOrder! });
  const selBone = s.selection?.type === "bone" ? s.selection.name : null;
  const selSlot = s.selection?.type === "slot" ? s.selection.name : null;
  for (const b of view.skeleton.bones) {
    const tl = anim.bones?.[b.name];
    const channels = (["rotate", "translate", "scale"] as const).filter((c) => tl?.[c]?.length || b.name === selBone);
    for (const c of channels)
      rows.push({
        id: `b:${b.name}:${c}`,
        label: b.name,
        sub: c,
        kind: "bone",
        name: b.name,
        channel: c,
        keys: tl?.[c] ?? [],
        color: CH_COLORS[c]!,
        select: () => editor().set({ selection: { type: "bone", name: b.name } }),
      });
  }
  for (const sl of view.slots) {
    const tl = anim.slots?.[sl.name];
    const channels = (["attachment", "color"] as const).filter((c) => tl?.[c]?.length || sl.name === selSlot);
    for (const c of channels)
      rows.push({
        id: `s:${sl.name}:${c}`,
        label: sl.name,
        sub: c,
        kind: "slot",
        name: sl.name,
        channel: c,
        keys: tl?.[c] ?? [],
        color: CH_COLORS[c]!,
        select: () => editor().set({ selection: { type: "slot", name: sl.name } }),
      });
  }

  const timeFromX = (clientX: number) => {
    const el = scrollRef.current!;
    const r = el.getBoundingClientRect();
    const x = clientX - r.left + el.scrollLeft - LABEL_W;
    return Math.max(0, Math.min(frames, Math.round(x / FRAME_W))) / f;
  };

  const scrub = (e: React.PointerEvent) => {
    e.preventDefault();
    editor().set({ playing: false });
    editor().setTime(timeFromX(e.clientX));
    const move = (ev: PointerEvent) => editor().setTime(timeFromX(ev.clientX));
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  const keyDown = (e: React.PointerEvent, row: Row, k: { time: number; name?: string | null }) => {
    e.stopPropagation();
    e.preventDefault();
    row.select?.();
    let ref = makeRef(row, k);
    editor().set({ keySel: ref, playing: false });
    editor().setTime(k.time);
    let started = false;
    const move = (ev: PointerEvent) => {
      const t = snapTime(timeFromX(ev.clientX));
      if (Math.abs(t - ref.time) < 1e-4) return;
      const ed = editor();
      if (!started) {
        started = true;
        ed.beginGesture();
      }
      let newT = t;
      ed.live((d) => (newT = moveKey(d, ed.view, ed.anim!, ref, t)));
      ref = { ...ref, time: newT };
      ed.set({ keySel: ref });
      ed.setTime(newT);
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      if (started) editor().endGesture("Moved key");
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  const width = LABEL_W + (frames + 1) * FRAME_W + 20;
  const sel = s.keySel;

  return (
    <div className="timeline">
      <div className="timeline-bar">
        <button onClick={() => (editor().set({ playing: false }), editor().setTime(0))} title="First frame (Home)">
          ⏮
        </button>
        <button onClick={() => jumpKey(-1)} title="Previous key (Shift+,)">
          ◆◀
        </button>
        <button onClick={() => stepFrame(-1)} title="Previous frame (,)">
          ◀
        </button>
        <button className={s.playing ? "on" : ""} onClick={togglePlay} title="Play / pause (Space)">
          {s.playing ? "❚❚ Pause" : "▶ Play"}
        </button>
        <button onClick={() => stepFrame(1)} title="Next frame (.)">
          ▶
        </button>
        <button onClick={() => jumpKey(1)} title="Next key (Shift+.)">
          ▶◆
        </button>
        <button className={s.loop ? "on" : ""} onClick={() => editor().set({ loop: !s.loop })} title="Loop playback">
          Loop
        </button>
        <span className="frame-label">
          frame {Math.round(curFrame)} / {frames} &nbsp; ({s.time.toFixed(3)}s)
        </span>
        <NumField
          label="Frames"
          value={frames}
          onChange={(v, live) => {
            const ed = editor();
            const dur = Math.max(1, Math.round(v)) / f;
            const recipe = (d: import("../state/types").Doc) => void (d.character.views[ed.view]!.animations[ed.anim!]!.duration = dur);
            if (live) ed.live(recipe);
            else ed.commit(recipe, "Animation length");
          }}
          title="Animation length in frames"
        />
        <NumField
          label="FPS"
          value={f}
          onChange={(v) => editor().commit((d) => void (d.character.fps = Math.max(1, Math.min(120, Math.round(v)))), "FPS changed")}
          title="Editor frame rate (keys snap to frames). The runtime is time based."
        />
        <button className={s.autoKey ? "on rec" : ""} onClick={() => editor().set({ autoKey: !s.autoKey })} title="Auto-key: edits create keys at the current frame">
          ● Auto-key
        </button>
        <button onClick={() => keySelectedBone()} title="Key selection (K)">
          Key (K)
        </button>
        <button className={s.onion.enabled ? "on" : ""} onClick={() => editor().set({ onion: { ...s.onion, enabled: !s.onion.enabled } })} title="Onion skin (O)">
          Onion
        </button>
        <NumField label="±" value={s.onion.count} onChange={(v) => editor().set({ onion: { ...s.onion, count: Math.max(1, Math.min(5, Math.round(v))) } })} title="Ghosts before/after" />
        <NumField label="step" value={s.onion.step} onChange={(v) => editor().set({ onion: { ...s.onion, step: Math.max(1, Math.round(v)) } })} title="Frames between ghosts" />
        <button
          onClick={() => {
            const ed = editor();
            const name = prompt("Event name (e.g. hit, footstep, takeoff):", "hit")?.trim();
            if (name) ed.commit((d) => addEvent(d, ed.view, ed.anim!, snapTime(ed.time), name), `Event "${name}" added`);
          }}
          title="Add event at the current frame"
        >
          + Event
        </button>
      </div>
      <div className="timeline-scroll" ref={scrollRef}>
        <div className="timeline-inner" style={{ width }}>
          <div className="ruler" onPointerDown={scrub}>
            <div className="row-label">{s.anim}</div>
            {Array.from({ length: frames + 1 }, (_, i) => (
              <div key={i} className={`tick ${i % 5 === 0 ? "major" : ""}`} style={{ left: LABEL_W + i * FRAME_W }}>
                {i % 5 === 0 ? i : ""}
              </div>
            ))}
          </div>
          {rows.map((row) => (
            <div key={row.id} className={`trow ${row.kind === "bone" && row.name === selBone ? "selrow" : ""} ${row.kind === "slot" && row.name === selSlot ? "selrow" : ""}`} onPointerDown={scrub}>
              <div className="row-label" onPointerDown={(e) => (e.stopPropagation(), row.select?.())}>
                {row.label} {row.sub && <small style={{ color: row.color }}>{row.sub}</small>}
              </div>
              {row.keys.map((k, i) => {
                const ref = makeRef(row, k);
                const isSel = sel && JSON.stringify(sel) === JSON.stringify(ref);
                return (
                  <div
                    key={i}
                    className={`key ${isSel ? "sel" : ""}`}
                    style={{ left: LABEL_W + k.time * f * FRAME_W - 5, background: row.color }}
                    title={`${row.label}${row.sub ? " " + row.sub : ""} @ frame ${Math.round(k.time * f)}${k.name ? ` "${k.name}"` : ""}`}
                    onPointerDown={(e) => keyDown(e, row, k)}
                  />
                );
              })}
              {row.kind === "event" &&
                row.keys.map((k, i) => (
                  <span key={"n" + i} className="event-name" style={{ left: LABEL_W + k.time * f * FRAME_W + 7 }}>
                    {k.name}
                  </span>
                ))}
            </div>
          ))}
          <div className="playhead" style={{ left: LABEL_W + curFrame * FRAME_W }} />
          <div className="endline" style={{ left: LABEL_W + frames * FRAME_W }} />
        </div>
      </div>
    </div>
  );
}

function makeRef(row: Row, k: { time: number; name?: string | null }): KeyRef {
  if (row.kind === "bone") return { kind: "bone", name: row.name, channel: row.channel as "rotate", time: k.time };
  if (row.kind === "slot") return { kind: "slot", name: row.name, channel: row.channel as "color", time: k.time };
  if (row.kind === "drawOrder") return { kind: "drawOrder", time: k.time };
  return { kind: "event", time: k.time, name: k.name ?? "" };
}
