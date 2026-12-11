"use strict";

const canvas = document.querySelector("#output");
const context = canvas.getContext("2d", { alpha: false });
const imageInput = document.querySelector("#imageInput");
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
  invert: document.querySelector("#invert"),
  lightColor: document.querySelector("#lightColor"),
  darkColor: document.querySelector("#darkColor"),
};

let sourceImage = null;
let panX = 0;
let panY = 0;
let dragOrigin = null;
const sampleCanvas = document.createElement("canvas");
const sampleContext = sampleCanvas.getContext("2d", { willReadFrequently: true });

function updateLabels() {
  document.querySelector("#gridSizeValue").value = controls.gridSize.value;
  document.querySelector("#dotSizeValue").value = Number(controls.dotSize.value).toFixed(2);
  document.querySelector("#gridWidthValue").value = Number(controls.gridWidth.value).toFixed(2);
  document.querySelector("#contrastValue").value = Number(controls.contrast.value).toFixed(2);
  const modeNames = {
    "0": "Puntos variables",
    "1": "Doble código binario",
    "2": "Modular",
  };
  document.querySelector("#modeValue").value = modeNames[controls.mode.value] || "Puntos variables";
  document.querySelector("#zoomValue").value = `${Number(controls.zoom.value).toFixed(2)}x`;
}

Object.values(controls).forEach((control) => {
  control.addEventListener("input", () => {
    updateLabels();
    draw();
  });
  if (control.type === "checkbox") {
    control.addEventListener("change", draw);
  }
});

function loadFile(file) {
  if (!file || !file.type.startsWith("image/")) return;
  const url = URL.createObjectURL(file);
  const image = new Image();
  image.onload = () => {
    sourceImage = image;
    panX = 0;
    panY = 0;
    sourceLabel.textContent = file.name.toUpperCase();
    URL.revokeObjectURL(url);
    draw();
  };
  image.src = url;
}

function loadDefaultImage() {
  const image = new Image();
  image.onload = () => {
    sourceImage = image;
    panX = 0;
    panY = 0;
    sourceLabel.textContent = "99A61CC2.JFIF";
    draw();
  };
  image.src = "assets/99a61cc2-9f7c-4eda-bc3c-02400b803ee1.jfif";
}

function luminance(r, g, b) {
  return r * 0.299 + g * 0.587 + b * 0.114;
}

function draw() {
  if (!sourceImage) return;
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
  const scale = (height / sourceImage.height) * zoom;
  const displayedWidth = sourceImage.width * scale;
  const displayedHeight = sourceImage.height * scale;
  let offsetX = (width - displayedWidth) * 0.5 + panX * width;
  let offsetY = (height - displayedHeight) * 0.5 + panY * height;
  const gridOffsetX = offsetX / width * columns;
  const gridOffsetY = offsetY / height * rows;
  const gridImageWidth = displayedWidth / width * columns;
  const gridImageHeight = displayedHeight / height * rows;
  sampleContext.drawImage(
    sourceImage,
    gridOffsetX,
    gridOffsetY,
    gridImageWidth,
    gridImageHeight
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
      const gridReserve = gridWidth * pixelRatio * 0.5;
      const maxRadius = Math.max(size * 0.5 - gridReserve, 0);

      if (mode === "0") {
        context.fillStyle = lightColor;
        context.fillRect(left, top, cellWidth, cellHeight);
        context.fillStyle = darkColor;
        const variableRadius = (0.035 + ink * 0.425) * size * dotSize;
        const radius = Math.min(variableRadius, maxRadius);
        context.beginPath();
        context.arc(left + cellWidth * 0.5, top + cellHeight * 0.5, radius, 0, Math.PI * 2);
        context.fill();
        if (ink > 0.72) {
          context.fillStyle = lightColor;
          context.beginPath();
          context.arc(left + cellWidth * 0.5, top + cellHeight * 0.5, radius * 0.24, 0, Math.PI * 2);
          context.fill();
        }
      } else if (mode === "1") {
        const binaryRadius = Math.min(size * 0.30, maxRadius);
        if (tone >= 0.68) {
          context.fillStyle = lightColor;
          context.fillRect(left, top, cellWidth, cellHeight);
        } else if (tone <= 0.32) {
          context.fillStyle = darkColor;
          context.fillRect(left, top, cellWidth, cellHeight);
        } else if (tone >= 0.50) {
          context.fillStyle = lightColor;
          context.fillRect(left, top, cellWidth, cellHeight);
          context.fillStyle = darkColor;
          context.beginPath();
          context.arc(left + cellWidth * 0.5, top + cellHeight * 0.5, binaryRadius, 0, Math.PI * 2);
          context.fill();
        } else {
          context.fillStyle = darkColor;
          context.fillRect(left, top, cellWidth, cellHeight);
          context.fillStyle = lightColor;
          context.beginPath();
          context.arc(left + cellWidth * 0.5, top + cellHeight * 0.5, binaryRadius, 0, Math.PI * 2);
          context.fill();
        }
      } else if (tone >= 0.58) {
        context.fillStyle = lightColor;
        context.fillRect(left, top, cellWidth, cellHeight);
        if (ink < 0.18) {
          context.fillStyle = darkColor;
          context.beginPath();
          context.arc(left + cellWidth * 0.5, top + cellHeight * 0.5, Math.min(size * 0.34, maxRadius), 0, Math.PI * 2);
          context.fill();
        }
      } else if (ink > 0.45) {
        context.fillStyle = darkColor;
        context.beginPath();
        context.arc(left + cellWidth * 0.5, top + cellHeight * 0.5, Math.min(size * (0.1 + ink * 0.24), maxRadius), 0, Math.PI * 2);
        context.fill();
      }

      if (gridWidth > 0) {
        context.strokeStyle = "#777777";
        context.lineWidth = gridWidth * pixelRatio;
        context.strokeRect(left, top, cellWidth, cellHeight);
      }
    }
  }
}

imageInput.addEventListener("change", () => loadFile(imageInput.files[0]));
function downloadCanvas(format) {
  const type = format === "jpg" ? "image/jpeg" : "image/png";
  const status = document.querySelector("#exportStatus");
  canvas.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `fototrama.${format}`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    if (status) status.textContent = `${format.toUpperCase()} exportado`;
  }, type, 0.94);
}
document.querySelector("#exportPng")?.addEventListener("click", () => downloadCanvas("png"));
document.querySelector("#exportJpg")?.addEventListener("click", () => downloadCanvas("jpg"));
fullscreenButton.addEventListener("click", () => {
  if (document.fullscreenElement) document.exitFullscreen();
  else dropZone.requestFullscreen?.();
});
dropZone.addEventListener("dragover", (event) => event.preventDefault());
dropZone.addEventListener("drop", (event) => {
  event.preventDefault();
  loadFile(event.dataTransfer.files[0]);
});

canvas.addEventListener("pointerdown", (event) => {
  if (!sourceImage) return;
  canvas.setPointerCapture(event.pointerId);
  dragOrigin = {
    pointerX: event.clientX,
    pointerY: event.clientY,
    panX,
    panY,
  };
  canvas.classList.add("is-panning");
});

canvas.addEventListener("pointermove", (event) => {
  if (!dragOrigin) return;
  const rect = canvas.getBoundingClientRect();
  panX = dragOrigin.panX + (event.clientX - dragOrigin.pointerX) / rect.width;
  panY = dragOrigin.panY + (event.clientY - dragOrigin.pointerY) / rect.height;
  draw();
});

function endPan(event) {
  if (!dragOrigin) return;
  if (canvas.hasPointerCapture(event.pointerId)) {
    canvas.releasePointerCapture(event.pointerId);
  }
  dragOrigin = null;
  canvas.classList.remove("is-panning");
}

canvas.addEventListener("pointerup", endPan);
canvas.addEventListener("pointercancel", endPan);
window.addEventListener("resize", draw);

updateLabels();
loadDefaultImage();
