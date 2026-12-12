"use strict";

const canvas = document.querySelector("#preview");
const context = canvas.getContext("2d");
const projectionSourceCanvas = document.createElement("canvas");
const projectionSourceContext = projectionSourceCanvas.getContext("2d");
window.projectionSourceCanvas = projectionSourceCanvas;
window.projectionFrameInterval = 1000 / 15;
window.projectionSampleWidth = 160;
window.projectionSourceFixedResolution = true;
window.projectionSourceVersion = 0;
window.projectionEnabled = false;
document.body.classList.add("trajectory-projection-disabled");

const TAU = Math.PI * 2;
const Core = window.TrajectoryCore;
const DIRECTIONS = Core.DIRECTIONS;
const state = {
  rows: 8, columns: 10, seed: 1701, pathCount: 2, mirrorPaths: false, mirrorOffsetX: 0, density: 48, pathLength: 22,
  diagonalProbability: 36, turnProbability: 58, crossingProbability: 28,
  cornerRadius: 32, strokeWidth: 2, strokeCap: "round", crossingEnabled: true, crossingGap: 34,
  trimStart: 0, trimEnd: 62, trimOffset: 0, speed: 6, phase: 18, trail: 0, trailSharpness: 55,
  easing: 0, randomizeCycle: false,
  pathColor1: "#f4f1ec", pathColor2: "#ff3030", pathColor3: "#8e8b89",
  endpointMarkers: true, endpointMarkerSize: 1.2,
  endpointStartColor: "#ff3030", endpointHeadColor: "#f4f1ec",
  endpointMarkerFade: 18, endpointMarkerRandom: 35,
  backgroundColor: "#000000", opacity: 100, scale: 88, showGrid: true, gridOpacity: 18, debug: false,
  playing: true, maskEditing: false, paths: [], rounded: [], crossings: [], hiddenIntervals: [], conflicts: [], generationAttempts: 0,
};
let mask = createMask(state.rows, state.columns, true);
let previewZoom = 1;
let previewPan = { x: 0, y: 0 };
let pointer = null;
let lastTime = performance.now();
let animationDistance = 0;
let cycleProgress = 0;
let cycleStartOffset = 0;
let renderDirty = true;
let lastProjectionSourceRender = -Infinity;
let averageMainRenderMs = 0;
let averageSourceRenderMs = 0;

const groups = [
  ["Retícula", [
    ["rows", "Celdas verticales", "range", 3, 18, 1], ["columns", "Celdas horizontales", "range", 3, 24, 1],
    ["scale", "Escala", "range", 30, 100, 1], ["showGrid", "Mostrar retícula", "checkbox"],
    ["gridOpacity", "Opacidad de retícula", "range", 0, 60, 1],
  ]],
  ["Generación", [
    ["pathCount", "Cantidad de trazos", "select", [[1, "1 trazo"], [2, "2 trazos"], [3, "3 trazos"]]],
    ["mirrorPaths", "Espejado simétrico", "checkbox"],
    ["mirrorOffsetX", "Desplazamiento X", "range", -100, 100, 1],
    ["density", "Densidad", "range", 10, 90, 1], ["pathLength", "Longitud", "range", 4, 70, 1],
    ["diagonalProbability", "Diagonales", "range", 0, 100, 1], ["turnProbability", "Giros", "range", 0, 100, 1],
    ["crossingProbability", "Cruces", "range", 0, 100, 1],
  ]],
  ["Geometría", [
    ["cornerRadius", "Suavidad del trazo", "range", 0, 100, 1], ["strokeWidth", "Grosor", "range", 0.5, 8, 0.1],
    ["strokeCap", "Terminación", "select", [["butt", "Butt"], ["round", "Round"], ["square", "Square"]]],
    ["crossingEnabled", "Efecto crossing", "checkbox"], ["crossingGap", "Espacio del cruce", "range", 0, 100, 1],
    ["debug", "Modo debug", "checkbox"],
  ]],
  ["Animación", [
    ["trimStart", "Trim Start", "range", 0, 100, 1], ["trimEnd", "Trim End", "range", 0, 100, 1],
    ["trimOffset", "Trim Offset", "range", -100, 100, 1], ["speed", "Velocidad", "range", 0, 50, 0.5],
    ["phase", "Desfase", "range", 0, 100, 1],
    ["easing", "Aceleración", "select", [[0, "Lineal"], [1, "Ease In"], [2, "Ease Out"], [3, "Ease In / Out"], [4, "Seno suave"]]],
    ["trail", "Trail", "range", 0, 100, 1], ["trailSharpness", "Filo de la cola", "range", 0, 100, 1],
  ]],
  ["Apariencia", [
    ["pathColor1", "Trazo 1", "color"], ["pathColor2", "Trazo 2", "color"], ["pathColor3", "Trazo 3", "color"],
    ["endpointMarkers", "Puntos de inicio y fin", "checkbox"], ["endpointMarkerSize", "Tamaño de puntos", "range", 0.4, 3, 0.1],
    ["endpointStartColor", "Color inicio", "color"], ["endpointHeadColor", "Color cabeza", "color"],
    ["endpointMarkerFade", "Fade de puntos", "range", 0, 50, 1], ["endpointMarkerRandom", "Aleatoriedad de puntos", "range", 0, 100, 1],
    ["backgroundColor", "Fondo", "color"], ["opacity", "Opacidad", "range", 0, 100, 1],
  ]],
];

function createMask(rows, columns, value) {
  return Array.from({ length: rows }, () => Array(columns).fill(value));
}

function seeded(seed) {
  return Core.seeded(seed);
}

function clamp(value, minimum, maximum) { return Core.clamp(value, minimum, maximum); }
function pointKey(point) { return `${point.x},${point.y}`; }
function equalPoint(a, b) { return a.x === b.x && a.y === b.y; }
function distance(a, b) { return Math.hypot(b.x - a.x, b.y - a.y); }
function cross(a, b, c) { return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x); }
function oppositeColor(hex) {
  const normalized = /^#[0-9a-f]{6}$/i.test(hex) ? hex : "#000000";
  const value = Number.parseInt(normalized.slice(1), 16);
  const red = 255 - ((value >> 16) & 255);
  const green = 255 - ((value >> 8) & 255);
  const blue = 255 - (value & 255);
  return `#${[red, green, blue].map(channel => channel.toString(16).padStart(2, "0")).join("")}`;
}
function smoothAlpha(value) {
  const x = clamp(value, 0, 1);
  return x * x * (3 - 2 * x);
}

function markerAlphas(pathIndex) {
  const random = seeded(Math.floor(state.seed) * 1009 + pathIndex * 7919);
  const birthRandom = random();
  const startDeathRandom = random();
  const headBirthRandom = random();
  const headDeathRandom = random();
  const jitter = state.endpointMarkerRandom / 100;
  const fade = Math.max(0.01, state.endpointMarkerFade / 100);
  const startBirth = 0.02 + (birthRandom - 0.5) * jitter * 0.18;
  const startDeath = 0.48 + (startDeathRandom - 0.5) * jitter * 0.24;
  const headBirth = 0.28 + (headBirthRandom - 0.5) * jitter * 0.22;
  const headDeath = 0.86 + (headDeathRandom - 0.5) * jitter * 0.12;

  const startAlpha = smoothAlpha(clamp((cycleProgress - startBirth) / fade, 0, 1))
    * (1 - smoothAlpha(clamp((cycleProgress - startDeath) / fade, 0, 1)));
  const headAlpha = smoothAlpha(clamp((cycleProgress - headBirth) / fade, 0, 1))
    * (1 - smoothAlpha(clamp((cycleProgress - headDeath) / fade, 0, 1)));

  return {
    start: clamp(startAlpha, 0, 1),
    head: clamp(headAlpha, 0, 1),
  };
}

function controlValueLabel(id, value) {
  if (["density", "diagonalProbability", "turnProbability", "crossingProbability", "cornerRadius", "crossingGap", "trimStart", "trimEnd", "trimOffset", "phase", "trail", "trailSharpness", "mirrorOffsetX", "opacity", "gridOpacity"].includes(id)) return `${value}%`;
  if (id === "endpointMarkerFade" || id === "endpointMarkerRandom") return `${value}%`;
  if (id === "endpointMarkerSize") return `${Number(value).toFixed(1)}×`;
  if (id === "scale") return `${value}%`;
  if (id === "strokeWidth") return Number(value).toFixed(1);
  if (id === "speed") return `${Number(value).toFixed(1)} u/s`;
  return String(value);
}

function buildControls() {
  const container = document.querySelector("#generatedControls");
  groups.forEach(([title, controls], groupIndex) => {
    const section = document.createElement("details");
    section.className = "control-section parameter-group";
    section.open = groupIndex === 1;
    const summary = document.createElement("summary");
    summary.textContent = title;
    section.append(summary);
    controls.forEach(([id, label, type, a, b, step]) => {
      const field = document.createElement("label");
      field.className = type === "color" ? "color-field" : "field";
      field.dataset.control = id;
      const input = document.createElement("input");
      input.id = id;
      input.type = type === "number" ? "number" : type;
      if (type === "select") {
        const select = document.createElement("select");
        select.id = id;
        a.forEach(([optionValue, text]) => select.add(new Option(text, optionValue)));
        select.value = String(state[id]);
        field.append(document.createTextNode(label), select);
        select.addEventListener("change", handleControl);
      } else if (type === "checkbox") {
        input.checked = Boolean(state[id]);
        const row = document.createElement("span");
        row.append(document.createTextNode(label), input);
        field.append(row);
        input.addEventListener("change", handleControl);
      } else if (type === "color") {
        input.value = state[id];
        field.append(document.createTextNode(label), input);
        input.addEventListener("input", handleControl);
      } else {
        input.min = a; input.max = b; input.step = step; input.value = state[id];
        const output = document.createElement("output");
        output.id = `${id}Value`;
        output.textContent = controlValueLabel(id, state[id]);
        const row = document.createElement("span");
        row.append(document.createTextNode(label), output);
        field.append(row, input);
        input.addEventListener("input", handleControl);
        input.addEventListener("change", () => structuralControl(id) && regenerate());
      }
      section.append(field);
    });
    if (title === "Retícula") section.append(maskButtons());
    if (title === "Generación") section.append(generationButtons());
    if (title === "Apariencia") section.append(exportButtons());
    container.append(section);
  });
  updatePathColorVisibility();
  updateMirrorControl();
}

function updatePathColorVisibility() {
  [1, 2, 3].forEach(index => {
    const field = document.querySelector(`[data-control="pathColor${index}"]`);
    if (field) field.hidden = index > state.pathCount;
  });
}

function updateMirrorControl() {
  const field = document.querySelector('[data-control="mirrorPaths"]');
  const control = document.querySelector("#mirrorPaths");
  const offsetField = document.querySelector('[data-control="mirrorOffsetX"]');
  const available = state.pathCount === 2;
  if (field) field.hidden = !available;
  if (offsetField) offsetField.hidden = !available || !state.mirrorPaths;
  if (!available && state.mirrorPaths) {
    state.mirrorPaths = false;
    if (control) control.checked = false;
  }
}

function actionButton(text, handler, className = "trajectory-panel-button") {
  const button = document.createElement("button");
  button.type = "button"; button.textContent = text; button.className = className;
  button.addEventListener("click", handler);
  return button;
}

function maskButtons() {
  const wrap = document.createElement("div"); wrap.className = "trajectory-button-grid one-column";
  wrap.append(actionButton("EDITAR GRILLA", toggleMaskMode));
  return wrap;
}

function generationButtons() {
  const wrap = document.createElement("div"); wrap.className = "trajectory-button-grid one-column";
  wrap.append(actionButton("SEED", () => { state.seed += 1; regenerate(); }));
  return wrap;
}

function exportButtons() {
  const wrap = document.createElement("div"); wrap.className = "trajectory-button-grid three-columns";
  wrap.append(actionButton("SVG", () => exportSVG()), actionButton("PNG", () => exportRaster("png")), actionButton("JPG", () => exportRaster("jpeg")));
  return wrap;
}

function structuralControl(id) {
  return ["rows", "columns", "pathCount", "mirrorPaths", "mirrorOffsetX", "density", "pathLength", "diagonalProbability", "turnProbability", "crossingProbability"].includes(id);
}

function handleControl(event) {
  const input = event.currentTarget;
  const id = input.id;
  state[id] = input.type === "checkbox" ? input.checked : input.type === "color" || input.tagName === "SELECT" && id === "strokeCap" ? input.value : Number(input.value);
  const output = document.querySelector(`#${id}Value`);
  if (output) output.textContent = controlValueLabel(id, state[id]);
  if (id === "rows" || id === "columns") resizeMask();
  if (id === "pathCount") { updatePathColorVisibility(); updateMirrorControl(); }
  if (id === "mirrorPaths") {
    if (state.mirrorPaths) {
      state.trimOffset = 0;
      state.phase = 0;
      state.mirrorOffsetX = 0;
      animationDistance = 0;
      cycleProgress = 0;
      cycleStartOffset = 0;
      ["trimOffset", "phase", "mirrorOffsetX"].forEach(syncControl);
    }
    updateMirrorControl();
  }
  if (id === "cornerRadius") rebuildRounded();
  if (id === "crossingGap") updateCrossingIntervals();
  if (structuralControl(id) && input.type !== "range") regenerate();
  renderDirty = true;
}

function syncControl(id) {
  const input = document.querySelector(`#${id}`);
  if (!input) return;
  if (input.type === "checkbox") input.checked = Boolean(state[id]); else input.value = state[id];
  const output = document.querySelector(`#${id}Value`);
  if (output) output.textContent = controlValueLabel(id, state[id]);
}

function resizeMask() {
  const next = createMask(state.rows, state.columns, true);
  for (let row = 0; row < Math.min(mask.length, next.length); row += 1) {
    for (let column = 0; column < Math.min(mask[0].length, next[0].length); column += 1) next[row][column] = mask[row][column];
  }
  mask = next;
  renderDirty = true;
}

function nodeInsideActiveRegion(point) {
  if (point.x <= 0 || point.x >= state.columns || point.y <= 0 || point.y >= state.rows) return false;
  const adjacent = [[-1, -1], [0, -1], [-1, 0], [0, 0]].map(([dx, dy]) => mask[point.y + dy]?.[point.x + dx] || false);
  return adjacent.some(Boolean);
}

function mirrorPoint(point) {
  return Core.mirrorPoint(point, state.columns);
}

function segmentInsideMask(a, b) {
  const samples = 7;
  for (let index = 1; index < samples; index += 1) {
    const x = a.x + (b.x - a.x) * index / samples;
    const y = a.y + (b.y - a.y) * index / samples;
    const candidates = [[Math.floor(x), Math.floor(y)], [Math.floor(x - 1e-6), Math.floor(y - 1e-6)], [Math.floor(x), Math.floor(y - 1e-6)], [Math.floor(x - 1e-6), Math.floor(y)]];
    if (!candidates.some(([column, row]) => mask[row]?.[column])) return false;
  }
  return true;
}

function segmentIntersection(a, b, c, d) {
  return Core.segmentIntersection(a, b, c, d);
}

function validNewSegment(a, b, ownPoints, globalSegments, localSegments, crossingChance, random) {
  if (!segmentInsideMask(a, b)) return false;
  if (state.mirrorPaths && state.pathCount === 2 && !segmentInsideMask(mirrorPoint(a), mirrorPoint(b))) return false;
  const keyA = pointKey(a); const keyB = pointKey(b);
  if (ownPoints.slice(0, -1).some(point => pointKey(point) === keyB)) return false;
  for (const collection of [globalSegments, localSegments]) {
    for (const segment of collection) {
      if ((pointKey(segment.a) === keyA && pointKey(segment.b) === keyB) || (pointKey(segment.a) === keyB && pointKey(segment.b) === keyA)) return false;
      const hit = segmentIntersection(a, b, segment.a, segment.b);
      if (!hit) continue;
      const atNewEnd = hit.t < 1e-7 || hit.t > 1 - 1e-7;
      const atOldEnd = hit.u < 1e-7 || hit.u > 1 - 1e-7;
      if (atNewEnd || atOldEnd) {
        const sharedOwnPrevious = equalPoint(a, segment.a) || equalPoint(a, segment.b);
        if (!sharedOwnPrevious) return false;
        continue;
      }
      if (random() * 100 > crossingChance) return false;
    }
  }
  return true;
}

function endpointNodes() {
  const nodes = [];
  for (let y = 0; y <= state.rows; y += 1) for (let x = 0; x <= state.columns; x += 1) {
    const point = { x, y };
    if (nodeInsideActiveRegion(point) && (!state.mirrorPaths || state.pathCount !== 2 || nodeInsideActiveRegion(mirrorPoint(point)))) nodes.push(point);
  }
  return nodes;
}

function shuffled(values, random) {
  const copy = values.slice();
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const target = Math.floor(random() * (index + 1));
    [copy[index], copy[target]] = [copy[target], copy[index]];
  }
  return copy;
}

function candidateDirections(previousDirection, random) {
  let indices = DIRECTIONS.map((_, index) => index);
  if (previousDirection !== null) indices = indices.filter(index => {
    const difference = Math.abs(index - previousDirection);
    const wrapped = Math.min(difference, 8 - difference);
    return wrapped <= 2;
  });
  indices = indices.filter(index => {
    const diagonal = Math.abs(DIRECTIONS[index][0]) + Math.abs(DIRECTIONS[index][1]) === 2;
    return random() * 100 <= (diagonal ? state.diagonalProbability : 100 - state.diagonalProbability + 50);
  });
  return shuffled(indices.length ? indices : DIRECTIONS.map((_, index) => index), random).sort((a, b) => {
    if (previousDirection === null) return 0;
    const straightA = a === previousDirection ? (random() * 100 > state.turnProbability ? -1 : 1) : 0;
    const straightB = b === previousDirection ? (random() * 100 > state.turnProbability ? -1 : 1) : 0;
    return straightA - straightB;
  });
}

function buildPath(start, targetLength, globalSegments, random) {
  const points = [{ ...start }];
  const localSegments = [];
  const searchLimit = 900;
  let searches = 0;
  function visit(previousDirection) {
    searches += 1; state.generationAttempts += 1;
    if (searches > searchLimit) return false;
    const current = points[points.length - 1];
    if (points.length >= Math.max(4, targetLength * 0.55) && nodeInsideActiveRegion(current) && !equalPoint(current, start)) return true;
    if (points.length >= targetLength + 1) return false;
    for (const directionIndex of candidateDirections(previousDirection, random)) {
      const [dx, dy] = DIRECTIONS[directionIndex];
      const next = { x: current.x + dx, y: current.y + dy };
      if (next.x < 0 || next.x > state.columns || next.y < 0 || next.y > state.rows) continue;
      if (!validNewSegment(current, next, points, globalSegments, localSegments, state.crossingProbability, random)) continue;
      points.push(next); localSegments.push({ a: current, b: next });
      if (visit(directionIndex)) return true;
      points.pop(); localSegments.pop();
    }
    return false;
  }
  return visit(null) ? { points, segments: localSegments } : null;
}

function validMirroredPair(points) {
  const mirrored = points.map(mirrorPoint);
  const originalSegments = points.slice(0, -1).map((point, index) => ({ a: point, b: points[index + 1] }));
  const mirroredSegments = mirrored.slice(0, -1).map((point, index) => ({ a: point, b: mirrored[index + 1] }));
  for (const original of originalSegments) {
    for (const reflected of mirroredSegments) {
      const sameSegment = (equalPoint(original.a, reflected.a) && equalPoint(original.b, reflected.b))
        || (equalPoint(original.a, reflected.b) && equalPoint(original.b, reflected.a));
      if (sameSegment) return false;
      const hit = segmentIntersection(original.a, original.b, reflected.a, reflected.b);
      if (hit && !hit.proper) return false;
    }
  }
  return true;
}

function mirroredComposition(points) {
  const requested = state.mirrorOffsetX / 100 * state.columns * 0.35;
  const minimumX = Math.min(...points.map(point => point.x));
  const maximumX = Math.max(...points.map(point => point.x));
  const displacement = clamp(requested, maximumX - state.columns + 0.25, minimumX - 0.25);
  const original = points.map(point => ({ x: point.x - displacement, y: point.y }));
  return [original, original.map(mirrorPoint)];
}

function regenerate() {
  const random = seeded(Math.floor(state.seed));
  const boundaries = endpointNodes();
  const paths = []; const segments = [];
  state.generationAttempts = 0; state.conflicts = [];
  const activeCount = mask.flat().filter(Boolean).length;
  const densityTarget = Math.max(4, Math.round(activeCount * state.density / 100 * 1.7));
  const mirroredPair = state.mirrorPaths && state.pathCount === 2;
  const generatedPathCount = mirroredPair ? 1 : state.pathCount;
  for (let pathIndex = 0; pathIndex < generatedPathCount; pathIndex += 1) {
    let result = null;
    const target = clamp(Math.round((state.pathLength + densityTarget / state.pathCount) * 0.55), 4, state.rows * state.columns);
    for (const start of shuffled(boundaries, random).slice(0, 42)) {
      const candidate = buildPath(start, target, segments, random);
      if (candidate && (!mirroredPair || validMirroredPair(candidate.points))) { result = candidate; break; }
    }
    if (result) { paths.push(result.points); segments.push(...result.segments); }
    else state.conflicts.push(`Trayectoria ${pathIndex + 1}: sin solución válida`);
  }
  if (mirroredPair && paths.length === 1) {
    const [original, reflected] = mirroredComposition(paths[0]);
    paths[0] = original;
    paths.push(reflected);
  }
  state.paths = paths;
  rebuildRounded();
  renderDirty = true;
}

function roundedPrimitives(points) {
  return Core.roundedPrimitives(points, state.cornerRadius);
}

function rebuildRounded() {
  state.rounded = state.paths.map(points => {
    const primitives = roundedPrimitives(points);
    return { primitives, length: primitives.reduce((sum, primitive) => sum + primitive.length, 0) };
  });
  rebuildCrossings();
  renderDirty = true;
}

function distanceAlongPathAtPoint(path, point) {
  let accumulated = 0;
  let best = { error: Infinity, distance: 0 };
  path.primitives.forEach(primitive => {
    if (primitive.type === "line") {
      const dx = primitive.b.x - primitive.a.x;
      const dy = primitive.b.y - primitive.a.y;
      const squaredLength = dx * dx + dy * dy;
      const amount = squaredLength > 0
        ? clamp(((point.x - primitive.a.x) * dx + (point.y - primitive.a.y) * dy) / squaredLength, 0, 1)
        : 0;
      const projected = { x: primitive.a.x + dx * amount, y: primitive.a.y + dy * amount };
      const error = distance(point, projected);
      if (error < best.error) best = { error, distance: accumulated + primitive.length * amount };
    } else {
      const steps = 20;
      for (let step = 0; step <= steps; step += 1) {
        const amount = step / steps;
        const angle = primitive.startAngle + (primitive.endAngle - primitive.startAngle) * amount;
        const projected = { x: primitive.center.x + Math.cos(angle) * primitive.radius, y: primitive.center.y + Math.sin(angle) * primitive.radius };
        const error = distance(point, projected);
        if (error < best.error) best = { error, distance: accumulated + primitive.length * amount };
      }
    }
    accumulated += primitive.length;
  });
  return best.distance;
}

function rebuildCrossings() {
  const segments = [];
  state.paths.forEach((points, pathIndex) => {
    for (let segmentIndex = 0; segmentIndex < points.length - 1; segmentIndex += 1) {
      segments.push({ pathIndex, segmentIndex, a: points[segmentIndex], b: points[segmentIndex + 1] });
    }
  });
  const crossings = [];
  for (let firstIndex = 0; firstIndex < segments.length; firstIndex += 1) {
    const first = segments[firstIndex];
    for (let secondIndex = firstIndex + 1; secondIndex < segments.length; secondIndex += 1) {
      const second = segments[secondIndex];
      if (first.pathIndex === second.pathIndex && Math.abs(first.segmentIndex - second.segmentIndex) <= 1) continue;
      const hit = segmentIntersection(first.a, first.b, second.a, second.b);
      if (!hit?.proper) continue;
      const firstDistance = distanceAlongPathAtPoint(state.rounded[first.pathIndex], hit);
      const secondDistance = distanceAlongPathAtPoint(state.rounded[second.pathIndex], hit);
      const lowerBranch = crossings.length % 2;
      const lowerPath = lowerBranch ? second.pathIndex : first.pathIndex;
      const lowerDistance = lowerBranch ? secondDistance : firstDistance;
      crossings.push({
        point: { x: hit.x, y: hit.y },
        paths: [first.pathIndex, second.pathIndex],
        distances: [firstDistance, secondDistance],
        lowerPath,
        lowerDistance,
        upperPath: lowerBranch ? first.pathIndex : second.pathIndex,
        upperDistance: lowerBranch ? firstDistance : secondDistance,
        covered: false,
        reveal: 1,
      });
    }
  }
  state.crossings = crossings;
  updateCrossingIntervals();
}

function updateCrossingIntervals() {
  state.hiddenIntervals = state.rounded.map(() => []);
  const halfGap = 0.06 + state.crossingGap / 100 * 0.42;
  state.crossings.forEach(crossing => {
    if (crossing.reveal >= 1) return;
    const path = state.rounded[crossing.lowerPath];
    const hiddenStart = clamp(crossing.lowerDistance - halfGap, 0, path.length);
    const hiddenEnd = clamp(crossing.lowerDistance + halfGap, 0, path.length);
    state.hiddenIntervals[crossing.lowerPath].push([hiddenStart, hiddenEnd]);
  });
  state.hiddenIntervals = state.hiddenIntervals.map(intervals => intervals.sort((a, b) => a[0] - b[0]));
  renderDirty = true;
}

function pathOffset(path, pathIndex) {
  const phase = pathIndex * state.phase / 100;
  return ((state.trimOffset / 100 + cycleStartOffset + animationDistance / Math.max(path.length, 1e-6) + phase) % 1 + 1) % 1;
}

function distanceVisibleAtOffset(path, pathDistance, offset) {
  if (Math.abs(state.trimEnd - state.trimStart) >= 99.9) return true;
  const position = ((pathDistance / Math.max(path.length, 1e-6)) % 1 + 1) % 1;
  const start = ((state.trimStart / 100 + offset) % 1 + 1) % 1;
  const end = ((state.trimEnd / 100 + offset) % 1 + 1) % 1;
  return start <= end ? position >= start && position <= end : position >= start || position <= end;
}

function branchVisible(pathIndex, pathDistance) {
  const path = state.rounded[pathIndex];
  if (!path?.length) return false;
  const offset = pathOffset(path, pathIndex);
  if (distanceVisibleAtOffset(path, pathDistance, offset)) return true;
  const trailSteps = Math.ceil(state.trail / 16);
  const trailExtent = state.trail / 100 * 0.34;
  for (let step = 1; step < trailSteps; step += 1) {
    const amount = step / Math.max(trailSteps, 1);
    if (distanceVisibleAtOffset(path, pathDistance, offset - trailExtent * amount)) return true;
  }
  return false;
}

function upperBranchVisible(crossing) {
  return branchVisible(crossing.upperPath, crossing.upperDistance);
}

function updateDynamicCrossings(delta) {
  let changed = false;
  state.crossings.forEach(crossing => {
    const visible = state.crossingEnabled && upperBranchVisible(crossing);
    if (visible) {
      if (!crossing.covered || crossing.reveal !== 0) changed = true;
      crossing.covered = true;
      crossing.reveal = 0;
      return;
    }
    if (crossing.covered) {
      crossing.covered = false;
      crossing.reveal = 0;
      changed = true;
    }
    if (crossing.reveal < 1) {
      crossing.reveal = Core.advanceReveal(crossing.reveal, delta, 0.5);
      changed = true;
    }
  });
  if (changed) updateCrossingIntervals();
  return changed;
}

function currentLayout(targetCanvas) {
  const width = targetCanvas._logicalWidth || targetCanvas.clientWidth || targetCanvas.width;
  const height = targetCanvas._logicalHeight || targetCanvas.clientHeight || targetCanvas.height;
  const availableWidth = width * state.scale / 100;
  const availableHeight = height * state.scale / 100;
  const unit = Math.min(availableWidth / state.columns, availableHeight / state.rows);
  return { width, height, unit, left: (width - state.columns * unit) / 2, top: (height - state.rows * unit) / 2 };
}

function drawPrimitivePart(targetContext, primitive, from, to, layout) {
  if (to <= from) return;
  const map = point => ({ x: layout.left + point.x * layout.unit, y: layout.top + point.y * layout.unit });
  if (primitive.type === "line") {
    const a = map({ x: primitive.a.x + (primitive.b.x - primitive.a.x) * from, y: primitive.a.y + (primitive.b.y - primitive.a.y) * from });
    const b = map({ x: primitive.a.x + (primitive.b.x - primitive.a.x) * to, y: primitive.a.y + (primitive.b.y - primitive.a.y) * to });
    targetContext.moveTo(a.x, a.y); targetContext.lineTo(b.x, b.y);
  } else {
    const center = map(primitive.center);
    const start = primitive.startAngle + (primitive.endAngle - primitive.startAngle) * from;
    const end = primitive.startAngle + (primitive.endAngle - primitive.startAngle) * to;
    const first = { x: center.x + Math.cos(start) * primitive.radius * layout.unit, y: center.y + Math.sin(start) * primitive.radius * layout.unit };
    targetContext.moveTo(first.x, first.y);
    targetContext.arc(center.x, center.y, primitive.radius * layout.unit, start, end, primitive.counterclockwise);
  }
}

function strokePathRange(targetContext, path, startDistance, endDistance, layout) {
  let cursor = 0;
  targetContext.beginPath();
  path.primitives.forEach(primitive => {
    const primitiveStart = cursor; const primitiveEnd = cursor + primitive.length;
    const from = clamp((startDistance - primitiveStart) / primitive.length, 0, 1);
    const to = clamp((endDistance - primitiveStart) / primitive.length, 0, 1);
    drawPrimitivePart(targetContext, primitive, from, to, layout);
    cursor = primitiveEnd;
  });
  targetContext.stroke();
}

function drawPathRange(targetContext, path, pathIndex, startDistance, endDistance, layout) {
  const intervals = state.crossingEnabled ? state.hiddenIntervals[pathIndex] || [] : [];
  if (!intervals.length) {
    strokePathRange(targetContext, path, startDistance, endDistance, layout);
    return;
  }
  let visibleStart = startDistance;
  intervals.forEach(([hiddenStart, hiddenEnd]) => {
    if (hiddenEnd <= visibleStart || hiddenStart >= endDistance) return;
    if (hiddenStart > visibleStart) strokePathRange(targetContext, path, visibleStart, Math.min(hiddenStart, endDistance), layout);
    visibleStart = Math.max(visibleStart, hiddenEnd);
  });
  if (visibleStart < endDistance) strokePathRange(targetContext, path, visibleStart, endDistance, layout);
}

function drawTrimmedPath(targetContext, path, pathIndex, offset, layout) {
  const visibleStart = state.trimStart / 100;
  const visibleEnd = state.trimEnd / 100;
  const start = ((visibleStart + offset) % 1 + 1) % 1 * path.length;
  const end = ((visibleEnd + offset) % 1 + 1) % 1 * path.length;
  const full = Math.abs(visibleEnd - visibleStart) >= 0.999;
  if (full) drawPathRange(targetContext, path, pathIndex, 0, path.length, layout);
  else if (start <= end) drawPathRange(targetContext, path, pathIndex, start, end, layout);
  else {
    drawPathRange(targetContext, path, pathIndex, start, path.length, layout);
    drawPathRange(targetContext, path, pathIndex, 0, end, layout);
  }
}

function drawMaskAndGrid(targetContext, layout) {
  if (state.maskEditing) {
    targetContext.fillStyle = "rgba(255, 48, 48, 0.16)";
    mask.forEach((row, y) => row.forEach((active, x) => {
      if (active) targetContext.fillRect(layout.left + x * layout.unit, layout.top + y * layout.unit, layout.unit, layout.unit);
    }));
  }
  if (!state.showGrid) return;
  targetContext.strokeStyle = `rgba(244, 241, 236, ${state.gridOpacity / 100})`;
  targetContext.lineWidth = 1;
  targetContext.beginPath();
  for (let x = 0; x <= state.columns; x += 1) { targetContext.moveTo(layout.left + x * layout.unit, layout.top); targetContext.lineTo(layout.left + x * layout.unit, layout.top + state.rows * layout.unit); }
  for (let y = 0; y <= state.rows; y += 1) { targetContext.moveTo(layout.left, layout.top + y * layout.unit); targetContext.lineTo(layout.left + state.columns * layout.unit, layout.top + y * layout.unit); }
  targetContext.stroke();
}

function drawEndpointMarkers(targetContext, layout) {
  if (!state.endpointMarkers) return;
  state.rounded.forEach((path, pathIndex) => {
    if (!path?.length) return;
    const points = state.paths[pathIndex];
    if (!points?.length) return;
    const offset = pathOffset(path, pathIndex);
    const radius = state.endpointMarkerSize * layout.unit * 0.08 + state.strokeWidth * 0.35;
    const alphas = markerAlphas(pathIndex);
    const marker = (point, distance, color, alpha) => {
      if (alpha <= 0.001) return;
      if (!distanceVisibleAtOffset(path, distance, offset)) return;
      targetContext.save();
      targetContext.globalAlpha = state.opacity / 100 * alpha;
      targetContext.fillStyle = color;
      targetContext.beginPath();
      targetContext.arc(layout.left + point.x * layout.unit, layout.top + point.y * layout.unit, radius, 0, TAU);
      targetContext.fill();
      targetContext.restore();
    };
    marker(points[0], 0, state.endpointStartColor, alphas.start);
    marker(points[points.length - 1], path.length, state.endpointHeadColor, alphas.head);
  });
  targetContext.globalAlpha = state.opacity / 100;
}

function renderFrame(targetContext, targetCanvas, now, applyViewport = false, transparentBackground = false, projectionOnly = false) {
  const layout = currentLayout(targetCanvas);
  targetContext.save();
  targetContext.setTransform(1, 0, 0, 1, 0, 0);
  targetContext.clearRect(0, 0, targetCanvas.width, targetCanvas.height);
  if (!transparentBackground) {
    targetContext.fillStyle = state.backgroundColor;
    targetContext.fillRect(0, 0, targetCanvas.width, targetCanvas.height);
  }
  const ratio = targetCanvas.width / Math.max(layout.width, 1);
  targetContext.scale(ratio, ratio);
  if (applyViewport) {
    targetContext.translate(layout.width * (1 - previewZoom) / 2 + previewPan.x, layout.height * (1 - previewZoom) / 2 + previewPan.y);
    targetContext.scale(previewZoom, previewZoom);
  }
  if (!projectionOnly) drawMaskAndGrid(targetContext, layout);
  targetContext.lineWidth = state.strokeWidth;
  targetContext.lineCap = state.strokeCap;
  targetContext.lineJoin = "round";
  const pathColors = [state.pathColor1, state.pathColor2, state.pathColor3];
  state.rounded.forEach((path, index) => {
    if (!path.length) return;
    const offset = pathOffset(path, index);
    targetContext.strokeStyle = pathColors[index] || pathColors[0];
    const trailSteps = Math.ceil(state.trail / 16);
    const trailExtent = state.trail / 100 * 0.34;
    const tailExponent = 2.4 - state.trailSharpness / 100 * 2.1;
    for (let step = trailSteps; step >= 1; step -= 1) {
      const amount = step / Math.max(trailSteps, 1);
      targetContext.globalAlpha = state.opacity / 100 * Math.pow(1 - amount, tailExponent) * 0.58;
      drawTrimmedPath(targetContext, path, index, offset - trailExtent * amount, layout);
    }
    targetContext.globalAlpha = state.opacity / 100;
    drawTrimmedPath(targetContext, path, index, offset, layout);
  });
  if (state.crossingEnabled) {
    const pathColors = [state.pathColor1, state.pathColor2, state.pathColor3];
    state.crossings.forEach(crossing => {
      if (crossing.reveal <= 0) return;
      const path = state.rounded[crossing.lowerPath];
      if (!path?.length) return;
      if (!branchVisible(crossing.lowerPath, crossing.lowerDistance)) return;
      const halfGap = 0.06 + state.crossingGap / 100 * 0.42;
      const revealProgress = clamp(crossing.reveal, 0, 1);
      const growth = revealProgress * revealProgress * (3 - 2 * revealProgress);
      const revealedHalf = halfGap * growth;
      targetContext.save();
      targetContext.strokeStyle = pathColors[crossing.lowerPath] || pathColors[0];
      targetContext.lineWidth = state.strokeWidth;
      targetContext.lineCap = "round";
      targetContext.globalAlpha = state.opacity / 100 * Math.sqrt(revealProgress);
      strokePathRange(
        targetContext,
        path,
        clamp(crossing.lowerDistance - revealedHalf, 0, path.length),
        clamp(crossing.lowerDistance + revealedHalf, 0, path.length),
        layout,
      );
      targetContext.restore();
    });
  }
  drawEndpointMarkers(targetContext, layout, projectionOnly);
  if (state.debug && !projectionOnly) drawDebug(targetContext, layout);
  targetContext.restore();
}

function drawDebug(targetContext, layout) {
  targetContext.globalAlpha = 1;
  state.crossings.forEach(crossing => {
    targetContext.strokeStyle = "#ff3030";
    targetContext.lineWidth = 1;
    targetContext.beginPath();
    targetContext.arc(layout.left + crossing.point.x * layout.unit, layout.top + crossing.point.y * layout.unit, 5, 0, TAU);
    targetContext.stroke();
  });
  if (state.conflicts.length) {
    targetContext.fillStyle = "#ff3030"; targetContext.font = "10px IBM Plex Mono, monospace";
    state.conflicts.forEach((message, index) => targetContext.fillText(message, 18, 54 + index * 14));
  }
}

function resizeCanvas() {
  const reference = canvas.getBoundingClientRect();
  if (reference.width <= 0 || reference.height <= 0) return;
  const displayRatio = 1;
  const displayWidth = Math.max(1, Math.round(reference.width * displayRatio));
  const displayHeight = Math.max(1, Math.round(reference.height * displayRatio));
  if (canvas.width !== displayWidth || canvas.height !== displayHeight) {
    canvas.width = displayWidth;
    canvas.height = displayHeight;
  }
  canvas._logicalWidth = reference.width;
  canvas._logicalHeight = reference.height;

  const sourceWidth = Math.max(320, Math.min(720, Math.round(reference.width)));
  const sourceHeight = Math.max(180, Math.round(sourceWidth * reference.height / reference.width));
  if (projectionSourceCanvas.width !== sourceWidth || projectionSourceCanvas.height !== sourceHeight) {
    projectionSourceCanvas.width = sourceWidth;
    projectionSourceCanvas.height = sourceHeight;
  }
  projectionSourceCanvas.style.width = `${reference.width}px`;
  projectionSourceCanvas.style.height = `${reference.height}px`;
  projectionSourceCanvas._logicalWidth = reference.width;
  projectionSourceCanvas._logicalHeight = reference.height;
  renderDirty = true;
}

function randomizeCompleteRoute() {
  const random = seeded(Math.floor(state.seed) * 3571 + 101);
  const choose = (minimum, maximum) => minimum + random() * (maximum - minimum);
  state.pathCount = 1 + Math.floor(random() * 3);
  state.density = Math.round(choose(18, 86));
  state.pathLength = Math.round(choose(8, 62));
  state.cornerRadius = Math.round(choose(8, 96));
  state.strokeWidth = Number(choose(1, 6).toFixed(1));
  state.diagonalProbability = Math.round(choose(12, 88));
  state.turnProbability = Math.round(choose(20, 86));
  state.crossingProbability = Math.round(choose(8, 72));
  state.phase = Math.round(choose(0, 100));
  state.endpointMarkerFade = Math.round(choose(8, 42));
  state.endpointMarkerRandom = Math.round(choose(15, 100));
  ["pathCount", "density", "pathLength", "cornerRadius", "strokeWidth", "diagonalProbability", "turnProbability", "crossingProbability", "phase", "endpointMarkerFade", "endpointMarkerRandom"].forEach(syncControl);
  renderDirty = true;
}

function animate(now) {
  const delta = Math.min((now - lastTime) / 1000, 0.1); lastTime = now;
  if (state.playing) {
    const referenceLength = Math.max(state.rounded[0]?.length || 1, 1e-6);
    cycleProgress += delta * state.speed / referenceLength;
    if (cycleProgress >= 1) {
      const completedCycles = Math.floor(cycleProgress);
      cycleProgress %= 1;
      if (state.randomizeCycle) {
        state.seed += completedCycles;
        cycleStartOffset = seeded(state.seed * 4099 + 17)();
        randomizeCompleteRoute();
        regenerate();
      }
    }
    const currentLength = Math.max(state.rounded[0]?.length || referenceLength, 1e-6);
    animationDistance = Core.easeCycle(cycleProgress, state.easing) * currentLength;
  }
  if (updateDynamicCrossings(delta)) renderDirty = true;
  if (state.playing || renderDirty) {
    const mainStart = performance.now();
    renderFrame(context, canvas, now, true);
    const mainDuration = performance.now() - mainStart;
    averageMainRenderMs += (mainDuration - averageMainRenderMs) * 0.08;
  }
  if ((window.projectionEnabled || window.globalShaderBackdropEnabled) && (state.playing || renderDirty) && now - lastProjectionSourceRender >= window.projectionFrameInterval) {
    const sourceStart = performance.now();
    renderFrame(projectionSourceContext, projectionSourceCanvas, now, false, true, true);
    const sourceDuration = performance.now() - sourceStart;
    averageSourceRenderMs += (sourceDuration - averageSourceRenderMs) * 0.12;
    lastProjectionSourceRender = now;
    window.projectionSourceVersion += 1;
  }
  renderDirty = false;
  window.trajectoryPerformance = {
    mainRenderMs: averageMainRenderMs,
    sourceRenderMs: averageSourceRenderMs,
    projectionSource: [projectionSourceCanvas.width, projectionSourceCanvas.height],
  };
  requestAnimationFrame(animate);
}

function toggleMaskMode() {
  state.maskEditing = !state.maskEditing;
  document.querySelector("#maskMode").setAttribute("aria-pressed", state.maskEditing);
  document.querySelector("#maskMode").textContent = state.maskEditing ? "TERMINAR GRILLA" : "EDITAR GRILLA";
  canvas.classList.toggle("is-mask-editing", state.maskEditing);
  renderDirty = true;
}

function pointerCell(event) {
  const rect = canvas.getBoundingClientRect(); const layout = currentLayout(canvas);
  const x = (event.clientX - rect.left - layout.width * (1 - previewZoom) / 2 - previewPan.x) / previewZoom;
  const y = (event.clientY - rect.top - layout.height * (1 - previewZoom) / 2 - previewPan.y) / previewZoom;
  return { column: Math.floor((x - layout.left) / layout.unit), row: Math.floor((y - layout.top) / layout.unit) };
}

function paintMask(event) {
  const { column, row } = pointerCell(event);
  if (!mask[row] || mask[row][column] === undefined || !pointer) return;
  if (pointer.last === `${column},${row}`) return;
  mask[row][column] = pointer.paint; pointer.last = `${column},${row}`;
  renderDirty = true;
}

canvas.addEventListener("pointerdown", event => {
  if (state.maskEditing) {
    const { column, row } = pointerCell(event);
    if (!mask[row] || mask[row][column] === undefined) return;
    pointer = { id: event.pointerId, paint: !mask[row][column], last: "" }; canvas.setPointerCapture(event.pointerId); paintMask(event);
  } else {
    pointer = { id: event.pointerId, x: event.clientX, y: event.clientY, pan: true }; canvas.setPointerCapture(event.pointerId); canvas.classList.add("is-panning");
  }
});
canvas.addEventListener("pointermove", event => {
  if (!pointer || pointer.id !== event.pointerId) return;
  if (state.maskEditing) paintMask(event);
  else { previewPan.x += event.clientX - pointer.x; previewPan.y += event.clientY - pointer.y; pointer.x = event.clientX; pointer.y = event.clientY; }
  renderDirty = true;
});
function endPointer(event) {
  if (!pointer || pointer.id !== event.pointerId) return;
  const edited = state.maskEditing; pointer = null; canvas.classList.remove("is-panning");
  if (edited) regenerate();
}
canvas.addEventListener("pointerup", endPointer); canvas.addEventListener("pointercancel", endPointer);

function updateZoom(value) {
  previewZoom = clamp(value, 0.5, 6);
  const output = document.querySelector("#previewZoomValue"); output.value = `${Math.round(previewZoom * 100)}%`; output.textContent = output.value;
  renderDirty = true;
}
document.querySelector("#previewZoomIn").addEventListener("click", () => updateZoom(previewZoom * 1.2));
document.querySelector("#previewZoomOut").addEventListener("click", () => updateZoom(previewZoom / 1.2));
document.querySelector("#previewZoomReset").addEventListener("click", () => { previewPan = { x: 0, y: 0 }; updateZoom(1); });
document.querySelector("#regenerateStage").addEventListener("click", () => { state.seed += 1; regenerate(); });
document.querySelector("#maskMode").addEventListener("click", toggleMaskMode);
document.querySelector("#playPause").addEventListener("click", event => {
  state.playing = !state.playing; renderDirty = true; event.currentTarget.setAttribute("aria-pressed", state.playing); event.currentTarget.textContent = state.playing ? "PAUSA" : "REPRODUCIR";
});
document.querySelector("#randomizeCycle").addEventListener("click", event => {
  state.randomizeCycle = !state.randomizeCycle;
  event.currentTarget.setAttribute("aria-pressed", state.randomizeCycle);
  event.currentTarget.textContent = state.randomizeCycle ? "RECORRIDO ALEATORIO ON" : "RECORRIDO ALEATORIO";
  cycleProgress = 0;
  animationDistance = 0;
  cycleStartOffset = 0;
  if (state.randomizeCycle) {
    state.seed += 1;
    cycleStartOffset = seeded(state.seed * 4099 + 17)();
    randomizeCompleteRoute();
    regenerate();
  }
  renderDirty = true;
});
document.querySelector("#projectionToggle").addEventListener("click", event => {
  window.projectionEnabled = !window.projectionEnabled;
  document.body.classList.toggle("trajectory-projection-disabled", !window.projectionEnabled);
  event.currentTarget.setAttribute("aria-pressed", window.projectionEnabled);
  event.currentTarget.textContent = window.projectionEnabled ? "OCULTAR 3D" : "VISTAS 3D";
  lastProjectionSourceRender = -Infinity;
  renderDirty = true;
  requestAnimationFrame(resizeCanvas);
});
window.addEventListener("globalbackdropchange", () => {
  lastProjectionSourceRender = -Infinity;
  renderDirty = true;
});

function svgPath(path, layout) {
  if (!path.primitives.length) return "";
  const map = point => [layout.left + point.x * layout.unit, layout.top + point.y * layout.unit];
  const first = map(path.primitives[0].a);
  return path.primitives.reduce((data, primitive, index) => {
    if (primitive.type === "line") { const end = map(primitive.b); return `${data}${index ? "" : `M ${first[0].toFixed(3)} ${first[1].toFixed(3)} `}L ${end[0].toFixed(3)} ${end[1].toFixed(3)} `; }
    const end = map(primitive.b); const sweep = primitive.counterclockwise ? 0 : 1;
    return `${data}${index ? "" : `M ${first[0].toFixed(3)} ${first[1].toFixed(3)} `}A ${(primitive.radius * layout.unit).toFixed(3)} ${(primitive.radius * layout.unit).toFixed(3)} 0 0 ${sweep} ${end[0].toFixed(3)} ${end[1].toFixed(3)} `;
  }, "").trim();
}

function download(blob, name) {
  const url = URL.createObjectURL(blob); const link = document.createElement("a"); link.href = url; link.download = name; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function exportSVG() {
  const width = 1600; const height = 1000;
  const virtualCanvas = { clientWidth: width, clientHeight: height, width, height };
  const layout = currentLayout(virtualCanvas);
  const paths = state.rounded.map((path, index) => {
    const start = state.trimStart / 100;
    const end = state.trimEnd / 100;
    const full = Math.abs(end - start) >= 0.999;
    const visible = full ? 1 : ((end - start) % 1 + 1) % 1;
    const phase = index * state.phase / 100;
    const offset = start + state.trimOffset / 100 + cycleStartOffset + animationDistance / Math.max(path.length, 1e-6) + phase;
    const trim = full ? "" : ` stroke-dasharray="${(visible * path.length * layout.unit).toFixed(3)} ${((1 - visible) * path.length * layout.unit).toFixed(3)}" stroke-dashoffset="${(-offset * path.length * layout.unit).toFixed(3)}"`;
    const color = [state.pathColor1, state.pathColor2, state.pathColor3][index] || state.pathColor1;
    const maskAttribute = state.crossingEnabled && state.hiddenIntervals[index]?.length ? ` mask="url(#crossMask${index})"` : "";
    let markerSvg = "";
    if (state.endpointMarkers) {
      const points = state.paths[index];
      const radius = state.endpointMarkerSize * layout.unit * 0.08 + state.strokeWidth * 0.35;
      const alphas = markerAlphas(index);
      if (points?.length) {
        if (alphas.start > 0.001 && distanceVisibleAtOffset(path, 0, offset)) {
          const point = points[0];
          markerSvg += `\n  <circle cx="${(layout.left + point.x * layout.unit).toFixed(3)}" cy="${(layout.top + point.y * layout.unit).toFixed(3)}" r="${radius.toFixed(3)}" fill="${state.endpointStartColor}" fill-opacity="${alphas.start.toFixed(3)}"/>`;
        }
        if (alphas.head > 0.001 && distanceVisibleAtOffset(path, path.length, offset)) {
          const point = points[points.length - 1];
          markerSvg += `\n  <circle cx="${(layout.left + point.x * layout.unit).toFixed(3)}" cy="${(layout.top + point.y * layout.unit).toFixed(3)}" r="${radius.toFixed(3)}" fill="${state.endpointHeadColor}" fill-opacity="${alphas.head.toFixed(3)}"/>`;
        }
      }
    }
    return `<path d="${svgPath(path, layout)}" stroke="${color}"${trim}${maskAttribute}/>${markerSvg}`;
  }).join("\n  ");
  const masks = state.rounded.map((path, index) => {
    const gaps = state.crossings.filter(crossing => crossing.lowerPath === index).map(crossing => (
      `<circle cx="${(layout.left + crossing.point.x * layout.unit).toFixed(3)}" cy="${(layout.top + crossing.point.y * layout.unit).toFixed(3)}" r="${((0.06 + state.crossingGap / 100 * 0.42) * layout.unit).toFixed(3)}" fill="black"/>`
    )).join("");
    return `<mask id="crossMask${index}" maskUnits="userSpaceOnUse"><rect width="${width}" height="${height}" fill="white"/>${gaps}</mask>`;
  }).join("\n    ");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">\n  <defs>\n    ${masks}\n  </defs>\n  <rect width="100%" height="100%" fill="${state.backgroundColor}"/>\n  <g fill="none" stroke-width="${state.strokeWidth}" stroke-linecap="${state.strokeCap}" opacity="${state.opacity / 100}">\n  ${paths}\n  </g>\n</svg>`;
  download(new Blob([svg], { type: "image/svg+xml" }), `claustro-trayectorias-${state.seed}.svg`);
}

function exportRaster(type) {
  const output = document.createElement("canvas"); output.width = 1600; output.height = 1000;
  output.style.width = "1600px"; output.style.height = "1000px";
  renderFrame(output.getContext("2d"), output, performance.now(), false, type === "png");
  output.toBlob(blob => download(blob, `claustro-trayectorias-${state.seed}.${type === "png" ? "png" : "jpg"}`), `image/${type}`, 0.94);
}

buildControls();
resizeCanvas();
regenerate();
window.addEventListener("resize", resizeCanvas);
new ResizeObserver(resizeCanvas).observe(canvas);
requestAnimationFrame(animate);

window.trajectoryDebug = {
  regenerate,
  getState: () => ({ ...state, mask: mask.map(row => row.slice()) }),
  allowedTurn(previousDirection, nextDirection) {
    return Core.allowedTurn(previousDirection, nextDirection);
  },
  segmentIntersection,
};
