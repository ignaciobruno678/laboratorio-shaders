"use strict";

const assert = require("node:assert/strict");
const core = require("../preview/trajectory-core.js");

const first = core.seeded(1701);
const second = core.seeded(1701);
assert.deepEqual(Array.from({ length: 8 }, first), Array.from({ length: 8 }, second), "la seed debe ser reproducible");

assert.equal(core.allowedTurn(0, 0), true, "continuar recto es válido");
assert.equal(core.allowedTurn(0, 1), true, "un giro de 45° es válido");
assert.equal(core.allowedTurn(0, 2), true, "un giro de 90° es válido");
assert.equal(core.allowedTurn(0, 3), false, "un giro de 135° está prohibido");
assert.equal(core.allowedTurn(0, 4), false, "un retroceso de 180° está prohibido");

assert.equal(core.validatePath([{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 2, y: 1 }, { x: 2, y: 2 }]), true);
assert.equal(core.validatePath([{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 0, y: 1 }]), false);
assert.equal(core.pointOnPerimeter({ x: 0, y: 3 }, 8, 10), true);
assert.equal(core.pointOnPerimeter({ x: 4, y: 3 }, 8, 10), false);
assert.deepEqual(core.mirrorPoint({ x: 2, y: 3 }, 10), { x: 8, y: 3 });
assert.deepEqual(core.mirrorPoint(core.mirrorPoint({ x: 2, y: 3 }, 10), 10), { x: 2, y: 3 }, "espejar dos veces debe recuperar el punto original");
assert.equal(core.advanceReveal(0, 0.25), 0.5, "a los 250 ms la línea debe estar recuperada a la mitad");
assert.equal(core.advanceReveal(0, 0.5), 1, "a los 500 ms la línea debe estar completa");

const crossing = core.segmentIntersection({ x: 0, y: 0 }, { x: 2, y: 2 }, { x: 0, y: 2 }, { x: 2, y: 0 });
assert.equal(crossing.proper, true, "un cruce X interior debe ser propio");
const cornerContact = core.segmentIntersection({ x: 0, y: 0 }, { x: 1, y: 1 }, { x: 1, y: 1 }, { x: 2, y: 1 });
assert.equal(cornerContact.proper, false, "un contacto sobre esquina no debe clasificarse como cruce propio");

const rounded = core.roundedPrimitives([{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 2, y: 1 }], 100);
assert.ok(rounded.some(primitive => primitive.type === "arc"), "la redondez máxima debe producir arcos");
assert.ok(rounded.every(primitive => primitive.length >= 0 && Number.isFinite(primitive.length)), "ninguna primitiva puede retroceder o tener longitud inválida");
assert.ok(rounded.filter(primitive => primitive.type === "arc").every(primitive => primitive.radius <= 0.485 + 1e-9), "el radio local debe respetar el segmento compartido");

console.log("Trayectorias: 17 comprobaciones geométricas superadas.");
