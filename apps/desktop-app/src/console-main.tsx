import React from "react";
import ReactDOM from "react-dom/client";
import { Console } from "./pages/Console";
import "./index.css";
import { installConsoleBridge } from "./debug/console-bridge.js";

document.documentElement.classList.add("dark");
installConsoleBridge();

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <Console />
  </React.StrictMode>,
);
