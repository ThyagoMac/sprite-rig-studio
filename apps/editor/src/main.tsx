import { createRoot } from "react-dom/client";
import { App } from "./App";
import { useEditor } from "./state/store";
import "./styles.css";

// Handy for debugging and automated checks.
Object.assign(window, { editorStore: useEditor });

createRoot(document.getElementById("root")!).render(<App />);
