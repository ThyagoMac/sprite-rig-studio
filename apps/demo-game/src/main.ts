import { Application, Graphics } from "pixi.js";
import { loadCharacter, type RigInstance } from "@sprite-rig/rig-core";

// Plain Vite + TypeScript "game" that loads exported characters and plays them.
const app = new Application();
await app.init({ resizeTo: window, background: "#1b1f2a", antialias: true, preference: "webgl" });
document.body.appendChild(app.canvas);

const ground = new Graphics();
app.stage.addChild(ground);

// Every character is a folder in public/ with character.rig.json + atlas (written by `pnpm sample`).
const CHARACTERS = [
  { id: "justice", name: "Justice", key: "1" },
  { id: "thrust", name: "Thrust Girl", key: "2" },
  { id: "shewolf", name: "She-Wolf", key: "3" },
  { id: "widow", name: "Viúva Ametista", key: "4" },
  { id: "princess", name: "UltraPrincess", key: "5" },
] as const;
type CharacterId = (typeof CHARACTERS)[number]["id"];
const loaded = await Promise.all(CHARACTERS.map((c) => loadCharacter(`./${c.id}/character.rig.json`)));

const ONE_SHOTS = ["punch", "jump", "spin_kick", "kick", "hurt"];
const state = { x: app.screen.width * 0.5, dir: 1, speed: 0, busy: false, character: "justice" as CharacterId };
const SCALE = 0.75; // exported rigs are 2x of the 256 px in-game height; show them a bit smaller

// Main controllable character (side view) + a front/back pair showing the other views.
let hero!: RigInstance;
let front!: RigInstance;
let back!: RigInstance;

const log = document.getElementById("log")!;
const lines: string[] = [];
function addLog(s: string) {
  lines.unshift(s);
  log.textContent = "events:\n" + lines.slice(0, 18).join("\n");
}

function useCharacter(id: CharacterId) {
  const index = CHARACTERS.findIndex((c) => c.id === id);
  const character = loaded[index]!;
  for (const r of [hero, front, back]) if (r) app.stage.removeChild(r.container);
  hero = character.create({ view: "side" });
  front = character.create({ view: "front" });
  back = character.create({ view: "back" });
  for (const r of [back, front, hero]) app.stage.addChild(r.container);
  hero.play("idle");
  front.play("idle");
  back.play("idle");
  state.busy = false;
  state.character = id;
  for (const [name, r] of [["hero", hero], ["front", front], ["back", back]] as [string, RigInstance][]) {
    r.onEvent((e, anim) => addLog(`${name}.${anim} -> ${e.name} @${e.time.toFixed(2)}s`));
  }
  hero.onComplete((anim) => {
    if (!ONE_SHOTS.includes(anim)) return;
    state.busy = false;
    hero.play(state.speed ? "walk" : "idle", true, 0.1);
  });
  front.onComplete((anim) => {
    if (anim !== "idle") front.play("idle", true, 0.15);
  });
  addLog(`-- ${CHARACTERS[index]!.name} --`);
  buildUi();
  layout();
  // Expose for debugging / automated screenshots.
  Object.assign(window, { hero, front, back, app, useCharacter, character: id });
}

function layout() {
  const w = app.screen.width;
  const gy = app.screen.height * 0.82;
  ground.clear().rect(0, gy, w, app.screen.height - gy).fill(0x252b38).moveTo(0, gy).lineTo(w, gy).stroke({ color: 0x3b4458, width: 2 });
  hero.container.position.set(state.x, gy);
  front.container.position.set(w * 0.16, gy);
  back.container.position.set(w * 0.84, gy);
  for (const r of [hero, front, back]) r.container.scale.set(SCALE * (r === hero ? state.dir : 1), SCALE);
}

// ---------- simple UI ----------
const ui = document.getElementById("ui")!;
function characterRow() {
  const div = document.createElement("div");
  div.className = "row";
  div.innerHTML = `<b style="width:44px">hero</b>`;
  for (const c of CHARACTERS) {
    const b = document.createElement("button");
    b.textContent = `${c.key}: ${c.name}`;
    b.dataset.character = c.id;
    b.classList.toggle("on", c.id === state.character);
    b.onclick = () => useCharacter(c.id);
    div.appendChild(b);
  }
  ui.appendChild(div);
}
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
function buildUi() {
  ui.replaceChildren();
  characterRow();
  row("side", hero);
  row("front", front);
  row("back", back);
}

// ---------- input ----------
const keys = new Set<string>();
function oneShot(anim: string, mix: number) {
  if (state.busy || !hero.animationNames.includes(anim)) return;
  state.busy = true;
  hero.play(anim, false, mix);
}
addEventListener("keydown", (e) => {
  keys.add(e.key);
  const pick = CHARACTERS.find((c) => c.key === e.key);
  if (pick && pick.id !== state.character) useCharacter(pick.id);
  if (e.key === " ") oneShot("jump", 0.08);
  if (e.key.toLowerCase() === "j") oneShot("punch", 0.06);
  if (e.key.toLowerCase() === "k") oneShot("spin_kick", 0.06);
  if (e.key.toLowerCase() === "h") front.play("hurt", false, 0.05);
});
addEventListener("keyup", (e) => keys.delete(e.key));

const requested = new URLSearchParams(location.search).get("character");
useCharacter(CHARACTERS.some((c) => c.id === requested) ? (requested as CharacterId) : "justice");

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
