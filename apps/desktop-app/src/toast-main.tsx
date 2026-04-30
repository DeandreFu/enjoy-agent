import React from "react";
import ReactDOM from "react-dom/client";
import { Toast } from "./pages/Toast";
import "./index.css";

document.documentElement.classList.add("dark");

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <Toast />
  </React.StrictMode>,
);
