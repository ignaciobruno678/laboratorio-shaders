"use strict";

const canvas = document.querySelector("#output");
const context = canvas.getContext("2d", { alpha: false });
const video = document.querySelector("#video");
const videoInput = document.querySelector("#videoInput");
const playButton = document.querySelector("#playButton");
const fullscreenButton = document.querySelector("#fullscreenButton");
const sourceLabel = document.querySelector("#sourceLabel");
const dropZone = document.querySelector("#dropZone");

const controls = {
  gridSize: document.querySelector("#gridSize"),
  dotSize: document.querySelector("#dotSize"),
  gridWidth: document.querySelector("#gridWidth"),
  contrast: document.querySelector("#contrast"),
  mode: document.querySelector("#mode"),
  zoom: document.querySelector("#zoom"),
  speed: document.querySelector("#speed"),
  invert: document.querySelector("#invert"),
  lightColor: document.querySelector("#lightColor"),
  darkColor: document.querySelector("#darkColor"),
};

let panX = 0;
let panY = 0;
let dragOrigin = null;
let videoUrl = null;
let animationFrame = 0;
let previousRenderTime = performance.now();
let smoothedRenderMs = 16.67;
let lastVideoDraw = -Infinity;
const sampleCanvas = document.createElement("canvas");
const sampleContext = sampleCanvas.getContext("2d", { willReadFrequently: true });

function updateLabels() {
  document.querySelector("#gridSizeValue").value = controls.gridSize.value;
  document.querySelector("#dotSizeValue").value = Number(controls.dotSize.value).toFixed(2);
  document.querySelector("#gridWidthValue").value = Number(controls.gridWidth.value).toFixed(2);
  document.querySelector("#contrastValue").value = Number(controls.contrast.value).toFixed(2);
  document.querySelector("#zoomValue").value = `${Number(controls.zoom.value).toFixed(2)}x`;
  document.querySelector("#speedValue").value = `${Number(controls.speed.value).toFixed(2)}x`;
  document.querySelector("#modeValue").value = {
    "0": "Puntos variables",
    "1": "Doble código binario",
    "2": "Modular",
  }[controls.mode.value];
  video.playbackRate = Number(controls.speed.value);
}

Object.values(controls).forEach((control) => {
  control.addEventListener("input", updateLabels);
  control.addEventListener("change", updateLabels);
});

function loadVideo(file) {
  if (!file || !file.type.startsWith("video/")) return;
  if (videoUrl) URL.revokeObjectURL(videoUrl);
  videoUrl = URL.createObjectURL(file);
  sourceLabel.textContent = file.name.toUpperCase();
  video.src = videoUrl;
  video.load();
  video.play().then(() => {
    playButton.textContent = "PAUSAR";
  }).catch(() => {
    playButton.textContent = "REPRODUCIR";
  });
  panX = 0;
  panY = 0;
  updateLabels();
}

function loadDefaultVideo() {
  if (videoUrl) URL.revokeObjectURL(videoUrl);
  videoUrl = null;
  sourceLabel.textContent = "LOGO CANAL 12 · 1980";
  video.src = "assets/logo-canal-12-cordoba-1980.mp4";
  video.load();
  video.play().then(() => {
    playButton.textContent = "PAUSAR";
  }).catch(() => {
    playButton.textContent = "REPRODUCIR";
  });
  panX = 0;
  panY = 0;
  updateLabels();
}

function luminance(r, g, b) {
  return r * 0.299 + g * 0.587 + b * 0.114;
}

function draw(timestamp = performance.now()) {
  const renderStart = performance.now();
  if (document.hidden) {
    window.shaderLoadPercent = 0;
    animationFrame = requestAnimationFrame(draw);
    return;
  }
  if (timestamp - lastVideoDraw < 33) {
    animationFrame = requestAnimationFrame(draw);
    return;
  }
  lastVideoDraw = timestamp;
  if (video.readyState < 2) {
    window.shaderLoadPercent = 0;
    animationFrame = requestAnimationFrame(draw);
    return;
  }

  const rect = canvas.getBoundingClientRect();
  const pixelRatio = Math.min(window.devicePixelRatio || 1, 1.25);
  const width = Math.max(1, Math.round(rect.width * pixelRatio));
  const height = Math.max(1, Math.round(rect.height * pixelRatio));
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }

  const zoom = Number(controls.zoom.value);
  const gridSize = Number(controls.gridSize.value);
  const columns = gridSize;
  const rows = Math.max(1, Math.ceil(gridSize * height / width));
  sampleCanvas.width = columns;
  sampleCanvas.height = rows;
  sampleContext.fillStyle = "#000";
  sampleContext.fillRect(0, 0, columns, rows);
  const scale = (height / video.videoHeight) * zoom;
  const displayedWidth = video.videoWidth * scale;
  const displayedHeight = video.videoHeight * scale;
  const offsetX = (width - displayedWidth) * 0.5 + panX * width;
  const offsetY = (height - displayedHeight) * 0.5 + panY * height;
  sampleContext.drawImage(
    video,
    offsetX / width * columns,
    offsetY / height * rows,
    displayedWidth / width * columns,
    displayedHeight / height * rows
  );

  const pixels = sampleContext.getImageData(0, 0, columns, rows).data;
  const contrast = Number(controls.contrast.value);
  const dotSize = Number(controls.dotSize.value);
  const gridWidth = Number(controls.gridWidth.value);
  const mode = controls.mode.value;
  const invert = controls.invert.checked;
  const lightColor = controls.lightColor.value;
  const darkColor = controls.darkColor.value;
  const cellWidth = width / columns;
  const cellHeight = height / rows;

  context.fillStyle = darkColor;
  context.fillRect(0, 0, width, height);

  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      const cx = column;
      const cy = row;
      const index = (cy * columns + cx) * 4;
      let tone = luminance(pixels[index], pixels[index + 1], pixels[index + 2]) / 255;
      tone = Math.max(0, Math.min(1, (tone - 0.5) * contrast + 0.5));
      if (invert) tone = 1 - tone;

      const left = column * cellWidth;
      const top = row * cellHeight;
      const size = Math.min(cellWidth, cellHeight);
      const ink = 1 - tone;
      const maxRadius = Math.max(size * 0.5 - gridWidth * pixelRatio * 0.5, 0);

      if (mode === "0") {
        context.fillStyle = lightColor;
        context.fillRect(left, top, cellWidth, cellHeight);
        context.fillStyle = darkColor;
        const radius = Math.min((0.035 + ink * 0.425) * size * dotSize, maxRadius);
        context.beginPath();
        context.arc(left + cellWidth * 0.5, top + cellHeight * 0.5, radius, 0, Math.PI * 2);
        context.fill();
      } else if (mode === "1") {
        const radius = Math.min(size * 0.30, maxRadius);
        if (tone >= 0.68) context.fillStyle = lightColor;
        else if (tone <= 0.32) context.fillStyle = darkColor;
        else if (tone >= 0.50) {
          context.fillStyle = lightColor;
          context.fillRect(left, top, cellWidth, cellHeight);
          context.fillStyle = darkColor;
          context.beginPath();
          context.arc(left + cellWidth * 0.5, top + cellHeight * 0.5, radius, 0, Math.PI * 2);
          context.fill();
        } else {
          context.fillStyle = darkColor;
          context.fillRect(left, top, cellWidth, cellHeight);
          context.fillStyle = lightColor;
          context.beginPath();
          context.arc(left + cellWidth * 0.5, top + cellHeight * 0.5, radius, 0, Math.PI * 2);
          context.fill();
        }
        if (tone >= 0.68 || tone <= 0.32) context.fillRect(left, top, cellWidth, cellHeight);
      } else if (tone >= 0.58) {
        context.fillStyle = lightColor;
        context.fillRect(left, top, cellWidth, cellHeight);
      } else {
        context.fillStyle = darkColor;
        context.fillRect(left, top, cellWidth, cellHeight);
      }

      if (gridWidth > 0) {
        context.strokeStyle = "#777";
        context.lineWidth = gridWidth * pixelRatio;
        context.strokeRect(left, top, cellWidth, cellHeight);
      }
    }
  }
  const elapsed = performance.now() - renderStart;
  smoothedRenderMs += (elapsed - smoothedRenderMs) * 0.12;
  const frameBudget = Math.max(performance.now() - previousRenderTime, 16.67);
  previousRenderTime = performance.now();
  const resolutionCost = (width * height) / 900000 * 12;
  window.shaderLoadPercent = Math.min(100, Math.max(0,
    smoothedRenderMs / 16.67 * 55 +
    Math.max(0, (16.67 - 1000 / frameBudget) / 16.67) * 45 +
    resolutionCost
  ));
  animationFrame = requestAnimationFrame(draw);
}

videoInput.addEventListener("change", () => loadVideo(videoInput.files[0]));
function downloadCanvas(format) {
  const type = format === "jpg" ? "image/jpeg" : "image/png";
  const status = document.querySelector("#exportStatus");
  canvas.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `fototrama-video.${format}`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    if (status) status.textContent = `${format.toUpperCase()} exportado`;
  }, type, 0.94);
}

let recorder = null;
let recordedChunks = [];
document.querySelector("#exportPng")?.addEventListener("click", () => downloadCanvas("png"));
document.querySelector("#exportJpg")?.addEventListener("click", () => downloadCanvas("jpg"));
document.querySelector("#recordWebm")?.addEventListener("click", () => {
  const button = document.querySelector("#recordWebm");
  const status = document.querySelector("#exportStatus");
  if (!canvas.captureStream || typeof MediaRecorder === "undefined") {
    if (status) status.textContent = "Grabación no disponible en este navegador";
    return;
  }
  if (recorder?.state === "recording") {
    recorder.stop();
    button.textContent = "GRABAR WEBM";
    return;
  }
  recordedChunks = [];
  const stream = canvas.captureStream(30);
  recorder = new MediaRecorder(stream, { mimeType: "video/webm;codecs=vp9" });
  recorder.ondataavailable = (event) => {
    if (event.data.size > 0) recordedChunks.push(event.data);
  };
  recorder.onstop = () => {
    stream.getTracks().forEach((track) => track.stop());
    const blob = new Blob(recordedChunks, { type: "video/webm" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "fototrama-video.webm";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    if (status) status.textContent = "WEBM exportado";
  };
  recorder.start();
  button.textContent = "DETENER";
  if (status) status.textContent = "Grabando...";
});
dropZone.addEventListener("dragover", (event) => event.preventDefault());
dropZone.addEventListener("drop", (event) => {
  event.preventDefault();
  loadVideo(event.dataTransfer.files[0]);
});
playButton.addEventListener("click", () => {
  if (video.paused) {
    video.play();
    playButton.textContent = "PAUSAR";
  } else {
    video.pause();
    playButton.textContent = "REPRODUCIR";
  }
});
fullscreenButton.addEventListener("click", () => {
  if (document.fullscreenElement) document.exitFullscreen();
  else dropZone.requestFullscreen?.();
});

canvas.addEventListener("pointerdown", (event) => {
  canvas.setPointerCapture(event.pointerId);
  dragOrigin = { pointerX: event.clientX, pointerY: event.clientY, panX, panY };
  canvas.classList.add("is-panning");
});
canvas.addEventListener("pointermove", (event) => {
  if (!dragOrigin) return;
  const rect = canvas.getBoundingClientRect();
  panX = dragOrigin.panX + (event.clientX - dragOrigin.pointerX) / rect.width;
  panY = dragOrigin.panY + (event.clientY - dragOrigin.pointerY) / rect.height;
});
function endPan(event) {
  if (!dragOrigin) return;
  if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
  dragOrigin = null;
  canvas.classList.remove("is-panning");
}
canvas.addEventListener("pointerup", endPan);
canvas.addEventListener("pointercancel", endPan);
updateLabels();
loadDefaultVideo();
draw();
