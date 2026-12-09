"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const { performance } = require("node:perf_hooks");
const core = require("../preview/trajectory-core.js");

const visualizerSource = fs.readFileSync(require.resolve("../preview/trayectorias.js"), "utf8");
const globalSource = fs.readFileSync(require.resolve("../preview/lab-globals.js"), "utf8");

assert.match(visualizerSource, /projectionFrameInterval\s*=\s*1000\s*\/\s*15/);
assert.match(visualizerSource, /projectionSampleWidth\s*=\s*160/);
assert.match(visualizerSource, /projectionSourceFixedResolution\s*=\s*true/);
assert.doesNotMatch(visualizerSource, /disableGlobalShaderBackdrop\s*=\s*true/);
assert.match(visualizerSource, /projectionEnabled\s*=\s*false/);
assert.match(visualizerSource, /const displayRatio = 1/);
assert.match(globalSource, /globalShaderBackdropEnabled/);
assert.match(globalSource, /globalBgToggle/);
assert.match(visualizerSource, /window\.projectionEnabled \|\| window\.globalShaderBackdropEnabled/);
assert.doesNotMatch(visualizerSource, /\[\.\.\.globalSegments,\s*\.\.\.localSegments\]/);
assert.match(visualizerSource, /renderFrame\(projectionSourceContext, projectionSourceCanvas, now, false, true, true\)/);
assert.doesNotMatch(visualizerSource, /pingPong|positionX|positionY|strokeColor/);
assert.match(visualizerSource, /crossingEnabled/);
assert.match(visualizerSource, /pathColor1/);
assert.match(visualizerSource, /EDITAR GRILLA/);
assert.match(visualizerSource, /speed:\s*6/);
assert.match(visualizerSource, /mirrorPaths/);
assert.match(visualizerSource, /mirrorOffsetX/);
assert.match(visualizerSource, /trailSharpness/);
assert.match(visualizerSource, /Core\.advanceReveal\(crossing\.reveal, delta, 0\.5\)/);
assert.match(visualizerSource, /globalAlpha\s*=\s*state\.opacity\s*\/\s*100\s*\*\s*Math\.sqrt\(revealProgress\)/);
assert.match(visualizerSource, /function branchVisible/);
assert.match(visualizerSource, /if \(crossing\.reveal <= 0\) return/);
assert.doesNotMatch(visualizerSource, /\["seed",\s*"Seed",\s*"number"/);
assert.match(visualizerSource, /actionButton\("SEED"/);
assert.match(visualizerSource, /function nodeInsideActiveRegion/);
assert.doesNotMatch(visualizerSource, /\["direction",\s*"Dirección"/);
assert.doesNotMatch(visualizerSource, /TODO ACTIVO|TODO INACTIVO|actionButton\("INVERTIR"/);

const shaderSource = fs.readFileSync(require.resolve("../shaders/trayectorias-configurada.fs"), "utf8");
const metadataMatch = shaderSource.match(/^\/\*([\s\S]*?)\*\//);
assert.ok(metadataMatch, "el GLSL debe contener metadata");
const metadata = JSON.parse(metadataMatch[1]);
const exportedParameters = metadata.INPUTS.map(input => input.NAME);
assert.ok(exportedParameters.includes("mat_trail"));
assert.ok(exportedParameters.includes("mat_mirrorPaths"));
assert.ok(exportedParameters.includes("mat_mirrorOffsetX"));
assert.ok(exportedParameters.includes("mat_trailSharpness"));
assert.ok(exportedParameters.includes("mat_color1") && exportedParameters.includes("mat_color2") && exportedParameters.includes("mat_color3"));
["mat_showGrid", "mat_debug", "mat_rows", "mat_columns", "mat_mask"].forEach(name => assert.ok(!exportedParameters.includes(name), `${name} no debe exportarse`));

const path = [
  { x: 0, y: 0 }, { x: 1, y: 0 }, { x: 2, y: 1 }, { x: 2, y: 2 },
  { x: 3, y: 3 }, { x: 4, y: 3 }, { x: 5, y: 2 }, { x: 5, y: 1 },
];
const start = performance.now();
for (let index = 0; index < 20000; index += 1) core.roundedPrimitives(path, index % 101);
const duration = performance.now() - start;
assert.ok(duration < 1500, `el núcleo geométrico tardó demasiado: ${duration.toFixed(1)} ms`);

console.log(`Rendimiento: configuración liviana verificada; 20.000 redondeos en ${duration.toFixed(1)} ms.`);
