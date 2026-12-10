#!/usr/bin/env tsx
import { parseArgs } from "node:util";
import { cmdApply, cmdInfo, cmdRender, cmdValidate } from "./commands";
import { CliError } from "./io";

const HELP = `Sprite Rig Studio CLI  (run from the repo root as: pnpm rig <command> ...)

  pnpm rig info     <path> [--json]
      Print views, bone tree, slots, animations (duration, events).
  pnpm rig validate <path> [--json] [--strict]
      Schema + semantic validation with JSON paths. Exit code 1 on errors (--strict: also on warnings).
  pnpm rig render   <path> <animation|setup> [--view side] [--out file] [--format gif,png-sheet,frames]
                    [--fps 12] [--scale 1] [--bones] [--onion] [--pose <seconds>] [--cols 6]
                    [--onion-count 2] [--onion-step 1] [--bg "#1b1f2a"] [--no-label] [--include-end] [--json]
      Headless render. Default: <animation>_<view>.gif + <animation>_<view>.sheet.png (labeled contact sheet).
      --pose <t> renders a single PNG at time t.
  pnpm rig apply    <path> <script.ts|.js> [--out path] [--dry-run]
      Run a script (export default (rig) => {...}) that edits the character; validate; write back.

<path> is a character.rig.json (atlas next to it), an export .zip, an editor project .srproj.json, or a folder with a *.rig.json.
Relative paths are relative to your current directory. Docs: docs/CLI.md
`;

async function main(): Promise<number> {
  const argv = process.argv.slice(2);
  const cmd = argv[0];
  const out = (l: string) => console.log(l);
  if (!cmd || cmd === "help" || cmd === "--help" || cmd === "-h") {
    out(HELP);
    return cmd ? 0 : 1;
  }
  const common = { json: { type: "boolean" }, help: { type: "boolean", short: "h" } } as const;
  const parse = <T extends Record<string, { type: "boolean" | "string"; short?: string }>>(options: T, min: number, usage: string) => {
    const { values, positionals } = parseArgs({ args: argv.slice(1), options: { ...common, ...options } as never, allowPositionals: true });
    if ((values as { help?: boolean }).help) {
      out(HELP);
      process.exit(0);
    }
    if (positionals.length < min) throw new CliError(`Usage: pnpm rig ${usage}`);
    return { values: values as Record<string, string | boolean | undefined>, positionals };
  };
  switch (cmd) {
    case "info": {
      const { values, positionals } = parse({}, 1, "info <path> [--json]");
      return cmdInfo(positionals[0]!, { json: !!values.json }, out);
    }
    case "validate": {
      const { values, positionals } = parse({ strict: { type: "boolean" } }, 1, "validate <path> [--json] [--strict]");
      return cmdValidate(positionals[0]!, { json: !!values.json, strict: !!values.strict }, out);
    }
    case "render": {
      const { values, positionals } = parse(
        {
          view: { type: "string" }, out: { type: "string" }, format: { type: "string" }, fps: { type: "string" }, scale: { type: "string" },
          bones: { type: "boolean" }, onion: { type: "boolean" }, pose: { type: "string" }, cols: { type: "string" }, bg: { type: "string" },
          "no-label": { type: "boolean" }, "include-end": { type: "boolean" }, "onion-count": { type: "string" }, "onion-step": { type: "string" },
        },
        2,
        "render <path> <animation> [options]  (use 'setup' as animation for the setup pose)",
      );
      return cmdRender(positionals[0]!, positionals[1]!, values as never, out);
    }
    case "apply": {
      const { values, positionals } = parse({ out: { type: "string" }, "dry-run": { type: "boolean" } }, 2, "apply <path> <script.ts|.js> [--out path] [--dry-run]");
      return cmdApply(positionals[0]!, positionals[1]!, values as never, out);
    }
    default:
      out(`Unknown command "${cmd}".\n\n${HELP}`);
      return 1;
  }
}

main().then(
  (code) => process.exit(code),
  (e) => {
    if (e instanceof CliError) console.error(`ERROR ${e.message}`);
    else if (e && typeof e === "object" && "code" in e && (e as { code: string }).code?.startsWith("ERR_PARSE_ARGS")) console.error(`ERROR ${(e as Error).message}\n\n${HELP}`);
    else console.error(e);
    process.exit(1);
  },
);
