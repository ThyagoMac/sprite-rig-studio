import { Application, Graphics } from "pixi.js";
import { loadCharacter, type RigInstance } from "@sprite-rig/rig-core";

// Plain Vite + TypeScript "game" that loads an exported character and plays it.
const app = new Application();
await app.init({ resizeTo: window, background: "#1b1f2a", antialias: true, preference: "webgl" });
document.body.appendChild(app.canvas);

const ground = new Graphics();
app.stage.addChild(ground);

const justice = await loadCharacter("./justice/character.rig.json");

// Main controllable character (side view) + a front/back pair showing the other views.
const hero = justice.create({ view: "side" });
const front = justice.create({ view: "front" });
const back = justice.create({ view: "back" });
for (const r of [back, front, hero]) app.stage.addChild(r.container);
hero.play("idle");
front.play("idle");
back.play("idle");

const state = { x: app.screen.width * 0.5, dir: 1, speed: 0, busy: false };
const SCALE = 0.75; // exported rig is 2x of the 256 px in-game height; show it a bit smaller

function layout() {
  const w = app.screen.width;
  const gy = app.screen.height * 0.82;
  ground.clear().rect(0, gy, w, app.screen.height - gy).fill(0x252b38).moveTo(0, gy).lineTo(w, gy).stroke({ color: 0x3b4458, width: 2 });
  hero.container.position.set(state.x, gy);
  front.container.position.set(w * 0.16, gy);
  back.container.position.set(w * 0.84, gy);
  for (const r of [hero, front, back]) r.container.scale.set(SCALE * (r === hero ? state.dir : 1), SCALE);
}

const log = document.getElementById("log")!;
const lines: string[] = [];
function addLog(s: string) {
  lines.unshift(s);
  log.textContent = "events:\n" + lines.slice(0, 18).join("\n");
}
for (const [name, r] of [["hero", hero], ["front", front], ["back", back]] as [string, RigInstance][]) {
  r.onEvent((e, anim) => addLog(`${name}.${anim} -> ${e.name} @${e.time.toFixed(2)}s`));
}
hero.onComplete((anim) => {
  if (!["punch", "jump", "spin_kick"].includes(anim)) return;
  state.busy = false;
  hero.play(state.speed ? "walk" : "idle", true, 0.1);
});
front.onComplete((anim) => {
  if (anim !== "idle") front.play("idle", true, 0.15);
});

// ---------- simple UI ----------
const ui = document.getElementById("ui")!;
function row(label: string, rig: RigInstance, loopNames: string[] = ["idle", "walk"]) {
  const div = document.createElement("div");
  div.className = "row";
  div.innerHTML = `<b style="width:44px">${label}</b>`;
  const buttons: HTMLButtonElement[] = [];
  for (const name of rig.animationNames) {
    const b = document.createElement("button");
    b.textContent = name;
    b.onclick = () => {
      rig.play(name, loopNames.includes(name));
      if (rig === hero) state.busy = !loopNames.includes(name);
      buttons.forEach((x) => x.classList.toggle("on", x === b));
    };
    buttons.push(b);
    div.appendChild(b);
  }
  ui.appendChild(div);
}
row("side", hero);
row("front", front);
row("back", back);

// ---------- input ----------
const keys = new Set<string>();
addEventListener("keydown", (e) => {
  keys.add(e.key);
  if (e.key === " " && !state.busy) {
    state.busy = true;
    hero.play("jump", false, 0.08);
  }
  if (e.key.toLowerCase() === "j" && !state.busy) {
    state.busy = true;
    hero.play("punch", false, 0.06);
  }
  if (e.key.toLowerCase() === "k" && !state.busy && hero.animationNames.includes("spin_kick")) {
    state.busy = true;
    hero.play("spin_kick", false, 0.06);
  }
  if (e.key.toLowerCase() === "h") front.play("hurt", false, 0.05);
});
addEventListener("keyup", (e) => keys.delete(e.key));

app.ticker.add((t) => {
  const dt = t.deltaMS / 1000;
  const move = (keys.has("ArrowRight") ? 1 : 0) - (keys.has("ArrowLeft") ? 1 : 0);
  if (move !== 0) state.dir = move;
  if (!state.busy) {
    if (move !== 0 && hero.currentAnimation !== "walk") hero.play("walk", true, 0.1);
    if (move === 0 && hero.currentAnimation === "walk") hero.play("idle", true, 0.15);
  }
  state.speed = move;
  // In-place walk cycle: ~ stride length / cycle duration, scaled.
  state.x += move * 190 * SCALE * dt;
  state.x = Math.max(60, Math.min(app.screen.width - 60, state.x));
  hero.update(dt);
  front.update(dt);
  back.update(dt);
  layout();
});

// Expose for debugging / automated screenshots.
Object.assign(window, { hero, front, back, app });
