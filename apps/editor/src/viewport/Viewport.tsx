import { useEffect, useRef } from "react";
import { ViewportController, viewportApi } from "./ViewportController";
import { useEditor } from "../state/store";

/** React only mounts the canvas; the controller renders outside React's render cycle. */
export function Viewport() {
  const host = useRef<HTMLDivElement>(null);
  const mode = useEditor((s) => s.mode);
  const tool = useEditor((s) => s.tool);
  useEffect(() => {
    const c = new ViewportController();
    viewportApi.current = c;
    void c.init(host.current!);
    return () => {
      c.destroy();
      if (viewportApi.current === c) viewportApi.current = null;
    };
  }, []);
  return (
    <div className={`viewport mode-${mode}`}>
      <div className="viewport-host" ref={host} />
      <div className="viewport-badge">
        {mode === "setup" ? "SETUP" : "ANIMATE"} · {tool}
      </div>
    </div>
  );
}
