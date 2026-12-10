import { applyAnimation, setupPose, type Pose } from "@sprite-rig/rig-core/core";
import { currentAnim, currentView, type EditorState } from "./store";

/** Pose shown in the viewport: setup pose, + animation at `time` in Animate mode, + pending edits. */
export function editorPose(s: EditorState, time = s.time, withPending = true): Pose {
  const view = currentView(s);
  const pose = setupPose(view);
  const anim = s.mode === "animate" ? currentAnim(s) : undefined;
  if (anim) applyAnimation(view, anim, time, pose);
  if (withPending && s.mode === "animate") {
    view.skeleton.bones.forEach((b, i) => {
      const p = s.pending[b.name];
      if (p) Object.assign(pose.bones[i]!, p);
    });
  }
  return pose;
}
