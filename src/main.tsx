import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App.tsx";
import "./styles.css";
import "./calm-palette.css";
import "./destiny-theme.css";
document.documentElement.dataset.theme = "calm";
document.documentElement.dataset.appearance = "destiny";
ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
