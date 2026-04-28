import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App.tsx";
import "./index.css";
import { installConsoleBridge } from "./debug/console-bridge.js";

// VoiceAgent is a dark-only app — force dark class on root
document.documentElement.classList.add("dark");

// AI debug harness: install the console bridge unconditionally. The
// renderer-side patch is harmless when `window.electronAPI.debugLog` IPC
// has no main-side listener (production / normal dev). The on/off switch
// lives in the main process: log-bridge.ts only attaches the
// `ipcMain.on('debug:log', ...)` listener when `DEBUG_RUN_ID` is set.
// Gating here at build time would let Vite tree-shake the import.
installConsoleBridge();

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
