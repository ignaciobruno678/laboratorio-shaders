"use strict";

const labMeta = {
  "fibonakis.html": { name: "Fibonakis", index: "#003" },
  "gotitas.html": { name: "Chispas", index: "#002" },
  "curvas.html": { name: "Curvaturas", index: "#001" },
  "relampago.html": { name: "Relámpago", index: "#004" },
  "trayectorias.html": { name: "Trayectorias", index: "#005" },
  "caracteres-v2.html": { name: "Caracteres", index: "#006" },
  "caracteres.html": { name: "Caracteres", index: "#006" },
  "fototrama.html": { name: "Fototrama", index: "#007" },
  "fototrama-video.html": { name: "Fototrama video", index: "#008" },
};
const currentFile = window.location.pathname.split("/").pop() || "gotitas.html";
const currentShader = labMeta[currentFile] || labMeta["gotitas.html"];
const topbar = document.querySelector(".topbar");
const panel = document.querySelector(".panel");

if (topbar) {
  topbar.classList.add("is-ready");
}

if (topbar && panel) {
  const brand = topbar.querySelector(".brand-mark");
  const nav = topbar.querySelector(".shader-tabs");
  if (brand || nav) {
    const footer = document.createElement("footer");
    footer.className = "lab-footer";
    if (nav) footer.append(nav);
    if (brand) footer.append(brand);
    panel.append(footer);
  }
  topbar.remove();
}

if (panel) {
  const header = document.createElement("header");
  header.className = "panel-header";
  header.innerHTML = `<h1>${currentShader.name}</h1>`;
  panel.prepend(header);
}

document.querySelectorAll(".control-section").forEach((section) => {
  section.open = false;
});
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
if (!reduceMotion && window.gsap) {
  const timeline = window.gsap.timeline({ defaults: { ease: "power3.out" } });
  timeline
    .from(".topbar", { y: -18, opacity: 0, duration: 0.7 })
    .from(".stage", { scale: 0.96, opacity: 0, duration: 0.8 }, "-=0.35")
    .from(".projection-view", { y: 28, opacity: 0, stagger: 0.1, duration: 0.65 }, "-=0.5")
    .from(".panel", { x: 28, opacity: 0, duration: 0.7 }, "-=0.6");
  document.querySelectorAll(".control-section").forEach((section) => {
    section.addEventListener("toggle", () => {
      if (section.open) {
        window.gsap.from(section.querySelectorAll(".field, .color-field"), {
          y: 8, opacity: 0, stagger: 0.025, duration: 0.28, ease: "power2.out",
        });
      }
    });
  });
}

if (!document.querySelector("#globalTelemetry")) {
  const stage = document.querySelector(".stage");
  if (stage) {
    stage.insertAdjacentHTML("afterbegin", `
      <aside id="globalTelemetry" class="animation-telemetry" aria-label="Capacidad de procesamiento">
        <dl><dt>FPS</dt><dd id="processingFps">60</dd><dt>Carga</dt><dd id="processingLoad">0%</dd></dl>
      </aside>
    `);
  }
}

const fpsOutput = document.querySelector("#processingFps");
const loadOutput = document.querySelector("#processingLoad");
let lastTelemetryFrame = performance.now();
let telemetryFps = 60;
function measureProcessing(now) {
  if (document.hidden) {
    requestAnimationFrame(measureProcessing);
    return;
  }
  const delta = Math.min((now - lastTelemetryFrame) / 1000, 0.25);
  lastTelemetryFrame = now;
  if (delta > 0) {
    const instantFps = Math.min(120, 1 / delta);
    telemetryFps += (instantFps - telemetryFps) * 0.12;
  }
  if (fpsOutput) fpsOutput.textContent = String(Math.round(telemetryFps));
  const load = Number(window.shaderLoadPercent);
  if (loadOutput) loadOutput.textContent = `${Number.isFinite(load) ? Math.round(load) : 0}%`;
  requestAnimationFrame(measureProcessing);
}
requestAnimationFrame(measureProcessing);
