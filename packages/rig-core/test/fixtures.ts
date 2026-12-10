import type { CharacterData, RigViewData } from "../src/types";

export function makeView(): RigViewData {
  return {
    skeleton: {
      bones: [
        { name: "root", parent: null, x: 100, y: 200, rotation: 0, scaleX: 1, scaleY: 1, length: 0 },
        { name: "arm", parent: "root", x: 10, y: 0, rotation: 90, scaleX: 1, scaleY: 1, length: 50 },
        { name: "hand", parent: "arm", x: 0, y: 50, rotation: 0, scaleX: 1, scaleY: 1, length: 10 },
      ],
    },
    slots: [
      { name: "arm", bone: "arm", attachment: "arm", color: "ffffffff" },
      { name: "hand", bone: "hand", attachment: "hand", color: "ffffffff" },
    ],
    skins: {
      default: {
        arm: { arm: { type: "region", path: "front/arm", x: 0, y: 0, rotation: 0, scaleX: 1, scaleY: 1, width: 20, height: 60, pivotX: 10, pivotY: 5 } },
        hand: { hand: { type: "region", path: "front/hand", x: 0, y: 0, rotation: 0, scaleX: 1, scaleY: 1, width: 12, height: 14, pivotX: 6, pivotY: 2 } },
      },
    },
    animations: {
      wave: {
        duration: 1,
        bones: {
          arm: {
            rotate: [
              { time: 0, value: 0 },
              { time: 0.5, value: 40, curve: "stepped" },
              { time: 1, value: 0 },
            ],
            translate: [
              { time: 0, x: 0, y: 0 },
              { time: 1, x: 10, y: -20 },
            ],
          },
          hand: { scale: [{ time: 0, x: 1, y: 1 }, { time: 1, x: 2, y: 0.5 }] },
        },
        slots: {
          hand: {
            attachment: [{ time: 0.25, name: null }, { time: 0.75, name: "hand" }],
            color: [{ time: 0, color: "ffffffff" }, { time: 1, color: "ff000000" }],
          },
        },
        drawOrder: [{ time: 0.5, order: ["hand", "arm"] }],
        events: [{ time: 0.3, name: "hit" }, { time: 0.9, name: "end" }],
      },
    },
  };
}

export function makeCharacter(): CharacterData {
  return { formatVersion: 1, name: "Test", fps: 30, atlas: "atlas.json", defaultView: "front", views: { front: makeView() } };
}
