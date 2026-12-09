(function exposeTrajectoryCore(root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  root.TrajectoryCore = api;
}(typeof globalThis !== "undefined" ? globalThis : this, function createTrajectoryCore() {
  "use strict";

  const TAU = Math.PI * 2;
  const DIRECTIONS = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];

  function seeded(seed) {
    let value = seed >>> 0;
    return () => {
      value += 0x6D2B79F5;
      let result = value;
      result = Math.imul(result ^ result >>> 15, result | 1);
      result ^= result + Math.imul(result ^ result >>> 7, result | 61);
      return ((result ^ result >>> 14) >>> 0) / 4294967296;
    };
  }

  function clamp(value, minimum, maximum) { return Math.max(minimum, Math.min(maximum, value)); }
  function distance(a, b) { return Math.hypot(b.x - a.x, b.y - a.y); }

  function directionIndex(a, b) {
    const dx = Math.sign(b.x - a.x);
    const dy = Math.sign(b.y - a.y);
    return DIRECTIONS.findIndex(([x, y]) => x === dx && y === dy);
  }

  function allowedTurn(previousDirection, nextDirection) {
    const difference = Math.abs(previousDirection - nextDirection);
    return Math.min(difference, 8 - difference) <= 2;
  }

  function validatePath(points) {
    if (!Array.isArray(points) || points.length < 2) return false;
    const directions = [];
    for (let index = 1; index < points.length; index += 1) {
      const dx = Math.abs(points[index].x - points[index - 1].x);
      const dy = Math.abs(points[index].y - points[index - 1].y);
      if (Math.max(dx, dy) !== 1 || (dx === 0 && dy === 0)) return false;
      directions.push(directionIndex(points[index - 1], points[index]));
    }
    return directions.every((direction, index) => index === 0 || allowedTurn(directions[index - 1], direction));
  }

  function pointOnPerimeter(point, rows, columns) {
    return point.x === 0 || point.y === 0 || point.x === columns || point.y === rows;
  }

  function mirrorPoint(point, columns) {
    return { x: columns - point.x, y: point.y };
  }

  function advanceReveal(value, deltaSeconds, durationSeconds = 0.5) {
    return clamp(value + Math.max(deltaSeconds, 0) / Math.max(durationSeconds, 0.0001), 0, 1);
  }

  function easeCycle(value, mode = 0) {
    const progress = clamp(value, 0, 1);
    if (mode === 1) return progress * progress * progress;
    if (mode === 2) return 1 - Math.pow(1 - progress, 3);
    if (mode === 3) return progress < 0.5
      ? 4 * progress * progress * progress
      : 1 - Math.pow(-2 * progress + 2, 3) / 2;
    if (mode === 4) return 0.5 - Math.cos(progress * Math.PI) * 0.5;
    return progress;
  }

  function segmentIntersection(a, b, c, d) {
    const denominator = (b.x - a.x) * (d.y - c.y) - (b.y - a.y) * (d.x - c.x);
    if (Math.abs(denominator) < 1e-9) return null;
    const t = ((c.x - a.x) * (d.y - c.y) - (c.y - a.y) * (d.x - c.x)) / denominator;
    const u = ((c.x - a.x) * (b.y - a.y) - (c.y - a.y) * (b.x - a.x)) / denominator;
    if (t < -1e-9 || t > 1 + 1e-9 || u < -1e-9 || u > 1 + 1e-9) return null;
    return { x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y), t, u, proper: t > 1e-7 && t < 1 - 1e-7 && u > 1e-7 && u < 1 - 1e-7 };
  }

  function roundedPrimitives(points, radiusPercent) {
    if (points.length < 2) return [];
    const primitives = [];
    let cursor = { ...points[0] };
    for (let index = 1; index < points.length - 1; index += 1) {
      const previous = points[index - 1]; const vertex = points[index]; const next = points[index + 1];
      const incomingLength = distance(previous, vertex); const outgoingLength = distance(vertex, next);
      const incoming = { x: (vertex.x - previous.x) / incomingLength, y: (vertex.y - previous.y) / incomingLength };
      const outgoing = { x: (next.x - vertex.x) / outgoingLength, y: (next.y - vertex.y) / outgoingLength };
      const cosine = clamp(incoming.x * outgoing.x + incoming.y * outgoing.y, -1, 1);
      const turnAngle = Math.acos(cosine);
      if (turnAngle < 1e-5 || radiusPercent <= 0) continue;
      const tangentFactor = Math.tan(turnAngle / 2);
      const requestedRadius = Math.min(incomingLength, outgoingLength) * 0.72 * radiusPercent / 100;
      const radius = Math.min(requestedRadius, Math.min(incomingLength, outgoingLength) * 0.485 / Math.max(tangentFactor, 1e-6));
      const trim = radius * tangentFactor;
      const start = { x: vertex.x - incoming.x * trim, y: vertex.y - incoming.y * trim };
      const end = { x: vertex.x + outgoing.x * trim, y: vertex.y + outgoing.y * trim };
      if (distance(cursor, start) > 1e-7) primitives.push({ type: "line", a: cursor, b: start, length: distance(cursor, start) });
      const sign = Math.sign(incoming.x * outgoing.y - incoming.y * outgoing.x);
      const normal = sign > 0 ? { x: -incoming.y, y: incoming.x } : { x: incoming.y, y: -incoming.x };
      const center = { x: start.x + normal.x * radius, y: start.y + normal.y * radius };
      const startAngle = Math.atan2(start.y - center.y, start.x - center.x);
      let endAngle = Math.atan2(end.y - center.y, end.x - center.x);
      if (sign > 0 && endAngle < startAngle) endAngle += TAU;
      if (sign < 0 && endAngle > startAngle) endAngle -= TAU;
      primitives.push({ type: "arc", a: start, b: end, center, radius, startAngle, endAngle, counterclockwise: sign < 0, length: Math.abs(endAngle - startAngle) * radius });
      cursor = end;
    }
    const last = points[points.length - 1];
    if (distance(cursor, last) > 1e-7) primitives.push({ type: "line", a: cursor, b: last, length: distance(cursor, last) });
    return primitives;
  }

  return { DIRECTIONS, seeded, clamp, distance, directionIndex, allowedTurn, validatePath, pointOnPerimeter, mirrorPoint, advanceReveal, easeCycle, segmentIntersection, roundedPrimitives };
}));
