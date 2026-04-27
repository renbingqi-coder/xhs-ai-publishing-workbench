import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./styles.css";

function formatBootstrapError(error: unknown) {
  if (error instanceof Error) {
    return `${error.name}: ${error.message}`;
  }

  if (typeof error === "string") {
    return error;
  }

  return "Unknown startup error";
}

function renderBootstrapFailure(container: HTMLElement, error: unknown) {
  container.innerHTML = `
    <div style="padding: 24px; font-family: Inter, ui-sans-serif, system-ui, sans-serif; color: #7f1d1d; background: #fef2f2; border: 1px solid #fecaca; border-radius: 12px; margin: 24px;">
      <h1 style="margin: 0 0 8px; font-size: 20px;">工作台启动失败</h1>
      <p style="margin: 0; white-space: pre-wrap; line-height: 1.5;">${formatBootstrapError(error)}</p>
    </div>
  `;
}

const container = document.getElementById("root");

if (!container) {
  throw new Error("Root container #root not found");
}

container.innerHTML = `
  <div style="padding: 24px; font-family: Inter, ui-sans-serif, system-ui, sans-serif; color: #1e3a8a;">
    正在启动工作台...
  </div>
`;

window.addEventListener("error", (event) => {
  renderBootstrapFailure(container, event.error ?? event.message);
});

window.addEventListener("unhandledrejection", (event) => {
  renderBootstrapFailure(container, event.reason);
});

try {
  createRoot(container).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>
  );
} catch (error) {
  renderBootstrapFailure(container, error);
}
