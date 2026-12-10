import { useEffect, useRef, useState } from "react";
import { editor } from "../state/store";

/**
 * Numeric field: type + Enter/blur to commit, or drag the label horizontally to scrub
 * (one undo step per scrub).
 */
export function NumField(props: {
  label: string;
  value: number;
  step?: number;
  disabled?: boolean;
  title?: string;
  onChange: (v: number, live: boolean) => void;
}) {
  const { label, value, step = 1, disabled, onChange, title } = props;
  const [text, setText] = useState(fmt(value));
  const focused = useRef(false);
  useEffect(() => {
    if (!focused.current) setText(fmt(value));
  }, [value]);

  const commit = () => {
    const v = parseFloat(text);
    if (Number.isFinite(v) && v !== value) onChange(v, false);
    else setText(fmt(value));
  };

  const onLabelDown = (e: React.PointerEvent) => {
    if (disabled) return;
    e.preventDefault();
    const startX = e.clientX;
    const start = value;
    let started = false;
    const move = (ev: PointerEvent) => {
      const dx = ev.clientX - startX;
      if (!started) {
        if (Math.abs(dx) < 2) return;
        started = true;
        editor().beginGesture();
      }
      const mul = ev.shiftKey ? 10 : ev.altKey ? 0.1 : 1;
      onChange(Math.round((start + dx * step * 0.5 * mul) * 1000) / 1000, true);
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      if (started) editor().endGesture(`Changed ${label}`);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  return (
    <label className="field" title={title ?? "Drag the label to scrub (Shift = x10, Alt = x0.1)"}>
      <span className="scrub" onPointerDown={onLabelDown}>
        {label}
      </span>
      <input
        type="number"
        step={step}
        value={text}
        disabled={disabled}
        onFocus={() => (focused.current = true)}
        onBlur={() => {
          focused.current = false;
          commit();
        }}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") (e.target as HTMLInputElement).blur();
          if (e.key === "Escape") {
            setText(fmt(value));
            focused.current = false;
            (e.target as HTMLInputElement).blur();
          }
          e.stopPropagation();
        }}
      />
    </label>
  );
}

export function TextField(props: { label: string; value: string; onCommit: (v: string) => void; disabled?: boolean }) {
  const [text, setText] = useState(props.value);
  useEffect(() => setText(props.value), [props.value]);
  return (
    <label className="field wide">
      <span>{props.label}</span>
      <input
        value={text}
        disabled={props.disabled}
        onChange={(e) => setText(e.target.value)}
        onBlur={() => text.trim() && text !== props.value && props.onCommit(text.trim())}
        onKeyDown={(e) => {
          if (e.key === "Enter") (e.target as HTMLInputElement).blur();
          e.stopPropagation();
        }}
      />
    </label>
  );
}

function fmt(v: number) {
  return String(Math.round(v * 1000) / 1000);
}

/** Applies a doc recipe either live (inside a scrub gesture) or as a committed undo step. */
export function applyEdit(recipe: Parameters<ReturnType<typeof editor>["commit"]>[0], live: boolean, status?: string) {
  const s = editor();
  if (live) s.live(recipe);
  else s.commit(recipe, status);
}
