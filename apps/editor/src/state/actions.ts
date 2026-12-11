/** Higher-level editor actions shared by panels, toolbar and keyboard shortcuts. */
import { formatColor } from "@sprite-rig/rig-core/core";
import { editorPose } from "./pose";
import { currentAnim, currentView, editor, fps, snapTime } from "./store";
import {
  addAnimation,
  addBone,
  deleteBone,
  deleteKey,
  deleteSlot,
  duplicateAnimation,
  moveSlot,
  renameAnimation,
  setBoneKey,
  setDrawOrderKey,
  setSlotKey,
  uniqueName,
} from "./ops";
import type { BoneChannel } from "./types";
import { animationKeyTimes } from "@sprite-rig/rig-core/core";

export function keySelectedBone(channels: BoneChannel[] = ["rotate", "translate", "scale"]): void {
  const s = editor();
  if (s.mode !== "animate" || !s.anim) return s.setStatus("Keys are set in Animate mode with an animation selected.");
  if (s.selection?.type === "slot") return keySelectedSlot();
  if (s.selection?.type !== "bone") return s.setStatus("Select a bone to key.");
  const view = currentView(s);
  const i = view.skeleton.bones.findIndex((b) => b.name === s.selection!.name);
  const pose = editorPose(s).bones[i]!;
  const t = snapTime(s.time);
  const name = s.selection.name;
  s.commit((d) => {
    for (const ch of channels) setBoneKey(d, s.view, s.anim!, name, ch, t, pose);
  }, `Keyed ${name} (${channels.join(", ")}) at frame ${Math.round(t * fps(s))}`);
  s.set({ pending: {} });
}

export function keySelectedSlot(): void {
  const s = editor();
  if (s.selection?.type !== "slot" || !s.anim) return;
  const view = currentView(s);
  const si = view.slots.findIndex((x) => x.name === s.selection!.name);
  const pose = editorPose(s).slots[si]!;
  const t = snapTime(s.time);
  const name = s.selection.name;
  s.commit((d) => {
    setSlotKey(d, s.view, s.anim!, name, "attachment", t, { attachment: pose.attachment });
    setSlotKey(d, s.view, s.anim!, name, "color", t, { color: formatColor(pose.color) });
  }, `Keyed slot ${name} (attachment + color)`);
}

export function keyDrawOrder(): void {
  const s = editor();
  if (!s.anim) return;
  const view = currentView(s);
  const order = editorPose(s).drawOrder.map((i) => view.slots[i]!.name);
  s.commit((d) => setDrawOrderKey(d, s.view, s.anim!, snapTime(s.time), order), "Keyed draw order");
}

export function newBone(): void {
  const s = editor();
  if (s.mode !== "setup") return s.setStatus("Bones are created in Setup mode.");
  const view = currentView(s);
  const parent =
    s.selection?.type === "bone"
      ? s.selection.name
      : s.selection?.type === "slot"
        ? view.slots.find((x) => x.name === s.selection!.name)!.bone
        : view.skeleton.bones[0]?.name ?? null;
  const name = prompt("New bone name:", uniqueName("bone", view.skeleton.bones.map((b) => b.name)))?.trim();
  if (!name) return;
  let created = "";
  s.commit((d) => {
    const pb = parent ? d.character.views[s.view]!.skeleton.bones.find((b) => b.name === parent) : undefined;
    created = addBone(d, s.view, parent, name, 0, pb?.length ?? 0);
  }, `Created bone`);
  s.set({ selection: { type: "bone", name: created } });
}

export function deleteSelection(): void {
  const s = editor();
  if (s.mode === "animate" && s.keySel && s.anim) {
    const ref = s.keySel;
    s.commit((d) => deleteKey(d, s.view, s.anim!, ref), "Deleted key");
    s.set({ keySel: null });
    return;
  }
  if (s.mode !== "setup") return;
  const sel = s.selection;
  if (!sel) return;
  const view = currentView(s);
  if (sel.type === "bone") {
    if (view.skeleton.bones[0]?.name === sel.name && view.skeleton.bones.filter((b) => b.parent === null).length === 1)
      return s.setStatus("The root bone can't be deleted.");
    if (!confirm(`Delete bone "${sel.name}", its children and their slots?`)) return;
    s.commit((d) => deleteBone(d, s.view, sel.name), `Deleted bone ${sel.name}`);
  } else {
    if (!confirm(`Delete slot "${sel.name}"?`)) return;
    s.commit((d) => deleteSlot(d, s.view, sel.name), `Deleted slot ${sel.name}`);
  }
  s.set({ selection: null });
}

export function nudgeDrawOrder(delta: number): void {
  const s = editor();
  if (s.selection?.type !== "slot") return s.setStatus("Select a slot to change its draw order.");
  if (s.mode === "animate") return s.setStatus("Reorder in Setup mode, or use 'Key draw order' in Animate mode.");
  const name = s.selection.name;
  s.commit((d) => moveSlot(d, s.view, name, delta), `Draw order: ${name} ${delta > 0 ? "forward" : "backward"}`);
}

export function createAnimation(): void {
  const s = editor();
  const name = prompt("Animation name:", "new_animation")?.trim();
  if (!name) return;
  let n = "";
  s.commit((d) => {
    n = addAnimation(d, s.view, name, 1);
  }, `Created animation`);
  s.set({ anim: n, mode: "animate", time: 0 });
}

export function renameCurrentAnimation(): void {
  const s = editor();
  if (!s.anim) return;
  const name = prompt("Rename animation:", s.anim)?.trim();
  if (!name || name === s.anim) return;
  let n = "";
  s.commit((d) => {
    n = renameAnimation(d, s.view, s.anim!, name);
  }, "Renamed animation");
  s.set({ anim: n });
}

export function duplicateCurrentAnimation(): void {
  const s = editor();
  if (!s.anim) return;
  let n = "";
  s.commit((d) => {
    n = duplicateAnimation(d, s.view, s.anim!);
  }, "Duplicated animation");
  s.set({ anim: n });
}

export function deleteCurrentAnimation(): void {
  const s = editor();
  if (!s.anim || !confirm(`Delete animation "${s.anim}"?`)) return;
  const a = s.anim;
  s.commit((d) => {
    delete d.character.views[s.view]!.animations[a];
  }, `Deleted animation ${a}`);
}

export function stepFrame(delta: number): void {
  const s = editor();
  const anim = currentAnim(s);
  if (!anim) return;
  const f = fps(s);
  const frames = Math.round(anim.duration * f);
  let fr = Math.round(s.time * f) + delta;
  if (s.loop) fr = ((fr % (frames + 1)) + frames + 1) % (frames + 1);
  else fr = Math.max(0, Math.min(frames, fr));
  s.set({ playing: false });
  s.setTime(fr / f);
}

export function jumpKey(dir: 1 | -1): void {
  const s = editor();
  const anim = currentAnim(s);
  if (!anim) return;
  const times = animationKeyTimes(anim);
  const t = s.time;
  const target = dir > 0 ? times.find((x) => x > t + 1e-4) : [...times].reverse().find((x) => x < t - 1e-4);
  if (target !== undefined) {
    s.set({ playing: false });
    s.setTime(target);
  }
}

export function togglePlay(): void {
  const s = editor();
  if (s.mode !== "animate" || !s.anim) return;
  const anim = currentAnim(s)!;
  if (!s.playing && !s.loop && s.time >= anim.duration) s.setTime(0);
  s.set({ playing: !s.playing });
}
