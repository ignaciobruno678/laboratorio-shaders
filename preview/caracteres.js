const canvas = document.querySelector('#output');
const video = document.querySelector('#video');
const sourceCanvas = document.querySelector('#sourceCanvas');
const sourceContext = sourceCanvas.getContext('2d');
const noiseCanvas = document.createElement('canvas');
noiseCanvas.width = 128;
noiseCanvas.height = 128;
const noiseContext = noiseCanvas.getContext('2d', { alpha: false });
const noiseImage = noiseContext.createImageData(noiseCanvas.width, noiseCanvas.height);
const sourceLabel = document.querySelector('#sourceLabel');
const errorMessage = document.querySelector('#errorMessage');
const dropZone = document.querySelector('#dropZone');

const gl = canvas.getContext('webgl2', {
  alpha: false,
  antialias: false,
  depth: false,
  preserveDrawingBuffer: false,
});

if (!gl) {
  errorMessage.hidden = false;
  errorMessage.textContent = 'Este navegador no ofrece WebGL2. Probá una versión reciente de Chrome, Edge, Firefox o Safari.';
  throw new Error('WebGL2 no disponible');
}

const vertexSource = `#version 300 es
layout(location = 0) in vec2 aPosition;
out vec2 vUV;
void main() {
  vUV = aPosition * 0.5 + 0.5;
  gl_Position = vec4(aPosition, 0.0, 1.0);
}`;

const asciiSource = `#version 300 es
precision highp float;
precision highp int;
in vec2 vUV;
out vec4 fragColor;
uniform sampler2D uSource;
uniform vec2 uInputResolution;
uniform vec2 uOutputResolution;
uniform float uColumns;
uniform float uCharAspect;
uniform float uCharScale;
uniform float uGamma;
uniform float uContrast;
uniform float uGain;
uniform float uInvert;
uniform vec3 uDarkColor;
uniform vec3 uBrightColor;

const uint FONT[70] = uint[70](
  0u,0u,0u,0u,0u,0u,0u,
  0u,0u,0u,0u,0u,0u,4u,
  0u,0u,4u,0u,0u,4u,0u,
  0u,0u,0u,14u,0u,0u,0u,
  0u,0u,14u,0u,14u,0u,0u,
  0u,4u,4u,31u,4u,4u,0u,
  0u,21u,14u,4u,14u,21u,0u,
  25u,26u,4u,8u,11u,19u,0u,
  10u,10u,31u,10u,31u,10u,10u,
  14u,17u,23u,21u,23u,16u,14u
);

float luminance(vec3 color) {
  return dot(color, vec3(0.2126, 0.7152, 0.0722));
}

vec3 sourceSample(vec2 outputUV) {
  float outputAspect = uOutputResolution.x / max(uOutputResolution.y, 1.0);
  float inputAspect = uInputResolution.x / max(uInputResolution.y, 1.0);
  vec2 sourceUV = vec2((outputUV.x - 0.5) * outputAspect / inputAspect + 0.5, outputUV.y);
  float inside = step(0.0, sourceUV.x) * step(sourceUV.x, 1.0)
    * step(0.0, sourceUV.y) * step(sourceUV.y, 1.0);
  return texture(uSource, clamp(sourceUV, 0.0, 1.0)).rgb * inside;
}

float cellLuminance(vec2 center, vec2 size) {
  float total = 0.0;
  for (int y = -1; y <= 1; ++y) {
    for (int x = -1; x <= 1; ++x) {
      vec2 offset = vec2(float(x), float(y)) * size * 0.25;
      total += luminance(sourceSample(center + offset));
    }
  }
  return total / 9.0;
}

float glyphMask(int glyphIndex, vec2 cellUV) {
  vec2 glyphUV = (cellUV - 0.5) / clamp(uCharScale, 0.1, 1.0) + 0.5;
  if (glyphUV.x < 0.0 || glyphUV.x >= 1.0 || glyphUV.y < 0.0 || glyphUV.y >= 1.0) return 0.0;
  ivec2 fontPixel = ivec2(floor(glyphUV * vec2(5.0, 7.0)));
  int column = clamp(fontPixel.x, 0, 4);
  int row = clamp(6 - fontPixel.y, 0, 6);
  uint rowBits = FONT[glyphIndex * 7 + row];
  return float((rowBits >> uint(4 - column)) & 1u);
}

void main() {
  float columns = max(floor(uColumns), 1.0);
  float rows = max(floor(columns * uOutputResolution.y / uOutputResolution.x / max(uCharAspect, 0.1)), 1.0);
  vec2 gridSize = vec2(columns, rows);
  vec2 cellSize = 1.0 / gridSize;
  vec2 gridPosition = vUV * gridSize;
  vec2 cellUV = fract(gridPosition);
  vec2 cellCenter = (floor(gridPosition) + 0.5) * cellSize;
  float light = cellLuminance(cellCenter, cellSize);
  light = clamp((light - 0.5) * max(uContrast, 0.0) + 0.5, 0.0, 1.0);
  light = clamp(pow(light, max(uGamma, 0.001)) * max(uGain, 0.0), 0.0, 1.0);
  light = mix(light, 1.0 - light, step(0.5, uInvert));
  int glyphIndex = min(int(floor(light * 10.0)), 9);
  float mask = glyphMask(glyphIndex, cellUV);
  fragColor = vec4(mix(uDarkColor, uBrightColor, mask), 1.0);
}`;

const bloomDownSource = `#version 300 es
precision highp float;
in vec2 vUV;
out vec4 fragColor;
uniform sampler2D uImage;
uniform vec2 uTexel;
uniform float uOffset;
uniform float uThreshold;
uniform float uKnee;
uniform float uExtract;

vec3 emission(vec2 uv) {
  vec3 color = texture(uImage, uv).rgb;
  float peak = max(max(color.r, color.g), color.b);
  float knee = max(uKnee, 0.0001);
  float soft = clamp(peak - uThreshold + knee, 0.0, 2.0 * knee);
  soft = soft * soft / (4.0 * knee + 0.0001);
  float contribution = max(peak - uThreshold, soft) / max(peak, 0.0001);
  float extracted = peak * contribution;
  return vec3(mix(peak, extracted, uExtract));
}

void main() {
  vec2 halfPixel = uTexel * uOffset;
  vec3 color = emission(vUV) * 4.0;
  color += emission(vUV + vec2( halfPixel.x,  halfPixel.y));
  color += emission(vUV + vec2(-halfPixel.x,  halfPixel.y));
  color += emission(vUV + vec2( halfPixel.x, -halfPixel.y));
  color += emission(vUV + vec2(-halfPixel.x, -halfPixel.y));
  fragColor = vec4(color / 8.0, 1.0);
}`;

const bloomUpSource = `#version 300 es
precision highp float;
in vec2 vUV;
out vec4 fragColor;
uniform sampler2D uLow;
uniform sampler2D uHigh;
uniform vec2 uLowTexel;
uniform vec2 uHighTexel;
uniform float uOffset;

vec3 tentLow(vec2 uv) {
  vec2 p = uLowTexel * uOffset;
  vec3 color = vec3(0.0);
  color += texture(uLow, uv + vec2(-2.0 * p.x,  0.0)).rgb;
  color += texture(uLow, uv + vec2(-p.x,  p.y)).rgb * 2.0;
  color += texture(uLow, uv + vec2( 0.0,  2.0 * p.y)).rgb;
  color += texture(uLow, uv + vec2( p.x,  p.y)).rgb * 2.0;
  color += texture(uLow, uv + vec2( 2.0 * p.x,  0.0)).rgb;
  color += texture(uLow, uv + vec2( p.x, -p.y)).rgb * 2.0;
  color += texture(uLow, uv + vec2( 0.0, -2.0 * p.y)).rgb;
  color += texture(uLow, uv + vec2(-p.x, -p.y)).rgb * 2.0;
  return color / 12.0;
}

vec3 softHigh(vec2 uv) {
  vec2 p = uHighTexel * (0.75 + uOffset * 0.35);
  vec3 color = texture(uHigh, uv + vec2( p.x,  p.y)).rgb;
  color += texture(uHigh, uv + vec2(-p.x,  p.y)).rgb;
  color += texture(uHigh, uv + vec2( p.x, -p.y)).rgb;
  color += texture(uHigh, uv + vec2(-p.x, -p.y)).rgb;
  return color * 0.25;
}

void main() {
  vec3 wide = tentLow(vUV);
  vec3 medium = softHigh(vUV);
  fragColor = vec4(wide * 0.72 + medium * 0.28, 1.0);
}`;

const compositeSource = `#version 300 es
precision highp float;
in vec2 vUV;
out vec4 fragColor;
uniform sampler2D uBase;
uniform sampler2D uBloom;
uniform float uBloomStrength;
uniform vec3 uGlowColor;
uniform float uHue;
uniform float uSaturation;
uniform float uBrightness;
uniform float uFinalContrast;
uniform vec2 uResolution;
uniform float uTime;
uniform float uChromatic;
uniform float uLens;
uniform float uVintage;

float hash21(vec2 p) {
  p = fract(p * vec2(234.34, 435.345));
  p += dot(p, p + 34.23);
  return fract(p.x * p.y);
}

vec3 safeSample(sampler2D image, vec2 uv) {
  float inside = step(0.0, uv.x) * step(uv.x, 1.0)
    * step(0.0, uv.y) * step(uv.y, 1.0);
  return texture(image, clamp(uv, 0.0, 1.0)).rgb * inside;
}

vec3 rgb2hsv(vec3 c) {
  vec4 K = vec4(0.0, -1.0/3.0, 2.0/3.0, -1.0);
  vec4 p = mix(vec4(c.bg, K.wz), vec4(c.gb, K.xy), step(c.b, c.g));
  vec4 q = mix(vec4(p.xyw, c.r), vec4(c.r, p.yzx), step(p.x, c.r));
  float d = q.x - min(q.w, q.y);
  float e = 1.0e-10;
  return vec3(abs(q.z + (q.w - q.y)/(6.0*d + e)), d/(q.x + e), q.x);
}

vec3 hsv2rgb(vec3 c) {
  vec3 p = abs(fract(c.xxx + vec3(0.0, 2.0/3.0, 1.0/3.0)) * 6.0 - 3.0);
  return c.z * mix(vec3(1.0), clamp(p - 1.0, 0.0, 1.0), c.y);
}

void main() {
  float signalJitter = sin(vUV.y * 173.0 + uTime * 17.0)
    * sin(vUV.y * 47.0 - uTime * 6.0) * 0.0028 * uVintage;
  vec2 centered = vUV * 2.0 - 1.0;
  centered.x += signalJitter;
  float radius2 = dot(centered, centered);
  vec2 uv = centered * (1.0 + uLens * radius2) * 0.5 + 0.5;
  vec2 direction = radius2 > 0.00001 ? normalize(centered) : vec2(0.0);
  vec2 chromaOffset = direction * uChromatic * (0.0015 + radius2 * 0.0085);
  vec3 centerSample = safeSample(uBase, uv);
  vec3 base = centerSample;
  if (uChromatic > 0.001) {
    base.r = safeSample(uBase, uv + chromaOffset).r;
    base.b = safeSample(uBase, uv - chromaOffset).b;
  }
  vec3 hsv = rgb2hsv(max(base, 0.0));
  hsv.x = fract(hsv.x + uHue / 360.0);
  hsv.y = clamp(hsv.y * uSaturation, 0.0, 1.0);
  vec3 color = hsv2rgb(hsv);
  color = (color - 0.5) * uFinalContrast + 0.5;
  color *= uBrightness;

  // Post FX: extrae la emisión ya desenfocada y la aplica después
  // de la corrección de color. El centro conserva el glifo nítido.
  float halo = pow(max(safeSample(uBloom, uv).r, 0.0), 0.72);
  vec3 glow = uGlowColor * halo * uBloomStrength * 1.4;
  color = 1.0 - (1.0 - clamp(color, 0.0, 1.0)) * (1.0 - clamp(glow, 0.0, 0.96));
  color += glow * 0.1;

  float scanline = 0.9 + 0.1 * sin(vUV.y * uResolution.y * 3.14159265);
  float grain = hash21(gl_FragCoord.xy + floor(uTime * 24.0)) - 0.5;
  vec2 vignetteUV = vUV * (1.0 - vUV.yx);
  float vignette = pow(max(vignetteUV.x * vignetteUV.y * 15.0, 0.0), 0.22);
  vec3 phosphor = vec3(dot(color, vec3(0.26, 0.67, 0.07))) * vec3(1.08, 0.94, 0.76);
  color = mix(color, phosphor, uVintage * 0.18);
  color *= mix(1.0, scanline * mix(1.0, vignette, 0.48), uVintage);
  color += grain * uVintage * 0.075;
  fragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
}`;

function compile(type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const message = gl.getShaderInfoLog(shader);
    gl.deleteShader(shader);
    throw new Error(message);
  }
  return shader;
}

function program(fragmentSource) {
  const result = gl.createProgram();
  gl.attachShader(result, compile(gl.VERTEX_SHADER, vertexSource));
  gl.attachShader(result, compile(gl.FRAGMENT_SHADER, fragmentSource));
  gl.linkProgram(result);
  if (!gl.getProgramParameter(result, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(result));
  return result;
}

const asciiProgram = program(asciiSource);
const bloomDownProgram = program(bloomDownSource);
const bloomUpProgram = program(bloomUpSource);
const compositeProgram = program(compositeSource);

const quad = gl.createBuffer();
gl.bindBuffer(gl.ARRAY_BUFFER, quad);
gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 1,-1, -1,1, 1,1]), gl.STATIC_DRAW);

const vao = gl.createVertexArray();
gl.bindVertexArray(vao);
const positionLocation = gl.getAttribLocation(asciiProgram, 'aPosition');
gl.enableVertexAttribArray(positionLocation);
gl.vertexAttribPointer(positionLocation, 2, gl.FLOAT, false, 0, 0);

function texture() {
  const value = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, value);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return value;
}

const sourceTexture = texture();
const renderTextures = [texture(), texture(), texture(), texture()];
const framebuffers = renderTextures.map((renderTexture) => {
  const framebuffer = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, renderTexture, 0);
  return framebuffer;
});

let renderWidth = 0;
let renderHeight = 0;
let bloomWidth = 0;
let bloomHeight = 0;
let bloomSmallWidth = 0;
let bloomSmallHeight = 0;
let sourceKind = 'internal';
let sourceUrl = null;
let previousNoiseUpdate = -Infinity;

const defaults = {
  noiseLayers: 3, noiseScale: 4.5, noiseSpeed: 0.35, noiseContrast: 1.4,
  columns: 150, aspect: 1.7, scale: 0.8, gamma: 0.9, contrast: 1.15,
  gain: 1.05, invert: false, bloom: 0.69, threshold: 0.23, radius: 2,
  brightColor: '#ff4d4d', glowColor: '#5dff00', hue: -145, saturation: 0.69,
  chromatic: 0, lens: 0, vintage: 0,
};

const controls = Object.fromEntries(Object.keys(defaults).map((key) => [key, document.querySelector(`#${key}`)]));

function value(key) {
  return controls[key].type === 'checkbox' ? Number(controls[key].checked) : Number(controls[key].value);
}

function rgb(hex) {
  const number = Number.parseInt(hex.slice(1), 16);
  return [(number >> 16 & 255) / 255, (number >> 8 & 255) / 255, (number & 255) / 255];
}

function uniform(programObject, name, ...values) {
  const location = gl.getUniformLocation(programObject, name);
  if (values.length === 1) gl.uniform1f(location, values[0]);
  else if (values.length === 2) gl.uniform2f(location, values[0], values[1]);
  else if (values.length === 3) gl.uniform3f(location, values[0], values[1], values[2]);
}

function bindTexture(programObject, name, value, unit) {
  gl.activeTexture(gl.TEXTURE0 + unit);
  gl.bindTexture(gl.TEXTURE_2D, value);
  gl.uniform1i(gl.getUniformLocation(programObject, name), unit);
}

function sizeTargets() {
  const bounds = canvas.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  const nextWidth = Math.max(2, Math.round(bounds.width * dpr));
  const nextHeight = Math.max(2, Math.round(bounds.height * dpr));
  if (nextWidth === renderWidth && nextHeight === renderHeight) return;
  renderWidth = canvas.width = nextWidth;
  renderHeight = canvas.height = nextHeight;
  bloomWidth = Math.max(2, Math.round(renderWidth / 4));
  bloomHeight = Math.max(2, Math.round(renderHeight / 4));
  bloomSmallWidth = Math.max(2, Math.round(renderWidth / 8));
  bloomSmallHeight = Math.max(2, Math.round(renderHeight / 8));

  gl.bindTexture(gl.TEXTURE_2D, renderTextures[0]);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, renderWidth, renderHeight, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);

  gl.bindTexture(gl.TEXTURE_2D, renderTextures[1]);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, bloomWidth, bloomHeight, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  gl.bindTexture(gl.TEXTURE_2D, renderTextures[2]);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, bloomSmallWidth, bloomSmallHeight, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  gl.bindTexture(gl.TEXTURE_2D, renderTextures[3]);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, bloomWidth, bloomHeight, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
}

function noiseHash(x, y, seed) {
  let hash = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 69069);
  hash = Math.imul(hash ^ (hash >>> 13), 1274126177);
  return ((hash ^ (hash >>> 16)) >>> 0) / 4294967295;
}

function smoothNoise(x, y, seed) {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const tx = x - x0;
  const ty = y - y0;
  const sx = tx * tx * (3 - 2 * tx);
  const sy = ty * ty * (3 - 2 * ty);
  const top = noiseHash(x0, y0, seed) * (1 - sx) + noiseHash(x0 + 1, y0, seed) * sx;
  const bottom = noiseHash(x0, y0 + 1, seed) * (1 - sx) + noiseHash(x0 + 1, y0 + 1, seed) * sx;
  return top * (1 - sy) + bottom * sy;
}

function drawInternalNoise(time) {
  if (time - previousNoiseUpdate < 1000 / 30) return;
  previousNoiseUpdate = time;

  const width = noiseCanvas.width;
  const height = noiseCanvas.height;
  const layers = Math.round(value('noiseLayers'));
  const scale = value('noiseScale');
  const speed = value('noiseSpeed');
  const contrast = value('noiseContrast');
  const seconds = time * 0.001 * speed;
  const descriptors = [];
  let weightTotal = 0;

  for (let layer = 0; layer < layers; layer += 1) {
    const angle = layer * 1.73 + 0.35;
    const weight = 1 / (1 + layer * 0.46);
    descriptors.push({
      cosine: Math.cos(angle),
      sine: Math.sin(angle),
      frequency: scale * (1 + layer * 0.82),
      drift: seconds * (0.42 + layer * 0.17),
      weight,
      seed: 31 + layer * 97,
    });
    weightTotal += weight;
  }

  const pixels = noiseImage.data;
  for (let y = 0; y < height; y += 1) {
    const ny = y / height - 0.5;
    for (let x = 0; x < width; x += 1) {
      const nx = x / width - 0.5;
      let total = 0;
      for (const layer of descriptors) {
        const rx = nx * layer.cosine - ny * layer.sine;
        const ry = nx * layer.sine + ny * layer.cosine;
        total += smoothNoise(
          rx * layer.frequency + layer.drift,
          ry * layer.frequency - layer.drift * 0.73,
          layer.seed
        ) * layer.weight;
      }

      const radius = Math.hypot(nx, ny);
      const interference = Math.sin((nx - ny) * scale * 13.8 + seconds * 2.2) * 0.055;
      let light = (total / weightTotal - 0.5) * contrast + 0.5 + interference;
      light *= Math.max(0.18, 1 - radius * 0.58);
      const shade = Math.round(Math.max(0, Math.min(1, light)) * 255);
      const index = (y * width + x) * 4;
      pixels[index] = shade;
      pixels[index + 1] = shade;
      pixels[index + 2] = shade;
      pixels[index + 3] = 255;
    }
  }

  noiseContext.putImageData(noiseImage, 0, 0);
  sourceContext.imageSmoothingEnabled = true;
  sourceContext.drawImage(noiseCanvas, 0, 0, sourceCanvas.width, sourceCanvas.height);
}

function uploadSource(time) {
  if (sourceKind === 'internal') drawInternalNoise(time);
  const element = sourceKind === 'video' && video.readyState >= 2 ? video : sourceCanvas;
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, sourceTexture);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, element);
  return element === video ? [video.videoWidth || 1, video.videoHeight || 1] : [sourceCanvas.width, sourceCanvas.height];
}

function render(time) {
  sizeTargets();
  const inputSize = uploadSource(time);
  gl.bindVertexArray(vao);
  gl.disable(gl.BLEND);

  gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffers[0]);
  gl.viewport(0, 0, renderWidth, renderHeight);
  gl.useProgram(asciiProgram);
  bindTexture(asciiProgram, 'uSource', sourceTexture, 0);
  uniform(asciiProgram, 'uInputResolution', ...inputSize);
  uniform(asciiProgram, 'uOutputResolution', renderWidth, renderHeight);
  uniform(asciiProgram, 'uColumns', value('columns'));
  uniform(asciiProgram, 'uCharAspect', value('aspect'));
  uniform(asciiProgram, 'uCharScale', value('scale'));
  uniform(asciiProgram, 'uGamma', value('gamma'));
  uniform(asciiProgram, 'uContrast', value('contrast'));
  uniform(asciiProgram, 'uGain', value('gain'));
  uniform(asciiProgram, 'uInvert', value('invert'));
  uniform(asciiProgram, 'uDarkColor', 0, 0, 0);
  uniform(asciiProgram, 'uBrightColor', ...rgb(controls.brightColor.value));
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

  gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffers[1]);
  gl.viewport(0, 0, bloomWidth, bloomHeight);
  gl.useProgram(bloomDownProgram);
  bindTexture(bloomDownProgram, 'uImage', renderTextures[0], 0);
  uniform(bloomDownProgram, 'uTexel', 1 / renderWidth, 1 / renderHeight);
  uniform(bloomDownProgram, 'uOffset', 2.0);
  uniform(bloomDownProgram, 'uThreshold', value('threshold'));
  uniform(bloomDownProgram, 'uKnee', 0.18);
  uniform(bloomDownProgram, 'uExtract', 1);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

  gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffers[2]);
  gl.viewport(0, 0, bloomSmallWidth, bloomSmallHeight);
  bindTexture(bloomDownProgram, 'uImage', renderTextures[1], 0);
  uniform(bloomDownProgram, 'uTexel', 1 / bloomWidth, 1 / bloomHeight);
  uniform(bloomDownProgram, 'uOffset', 1.0 + value('radius') * 0.22);
  uniform(bloomDownProgram, 'uExtract', 0);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

  gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffers[3]);
  gl.viewport(0, 0, bloomWidth, bloomHeight);
  gl.useProgram(bloomUpProgram);
  bindTexture(bloomUpProgram, 'uLow', renderTextures[2], 0);
  bindTexture(bloomUpProgram, 'uHigh', renderTextures[1], 1);
  uniform(bloomUpProgram, 'uLowTexel', 1 / bloomSmallWidth, 1 / bloomSmallHeight);
  uniform(bloomUpProgram, 'uHighTexel', 1 / bloomWidth, 1 / bloomHeight);
  uniform(bloomUpProgram, 'uOffset', 0.65 + value('radius') * 0.38);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.viewport(0, 0, renderWidth, renderHeight);
  gl.useProgram(compositeProgram);
  bindTexture(compositeProgram, 'uBase', renderTextures[0], 0);
  bindTexture(compositeProgram, 'uBloom', renderTextures[3], 1);
  uniform(compositeProgram, 'uBloomStrength', value('bloom'));
  uniform(compositeProgram, 'uGlowColor', ...rgb(controls.glowColor.value));
  uniform(compositeProgram, 'uHue', value('hue'));
  uniform(compositeProgram, 'uSaturation', value('saturation'));
  uniform(compositeProgram, 'uBrightness', 0.84);
  uniform(compositeProgram, 'uFinalContrast', 1.14);
  uniform(compositeProgram, 'uResolution', renderWidth, renderHeight);
  uniform(compositeProgram, 'uTime', time * 0.001);
  uniform(compositeProgram, 'uChromatic', value('chromatic'));
  uniform(compositeProgram, 'uLens', value('lens'));
  uniform(compositeProgram, 'uVintage', value('vintage'));
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

  requestAnimationFrame(render);
}

function refreshOutputs() {
  for (const [key, control] of Object.entries(controls)) {
    const output = document.querySelector(`#${key}Value`);
    if (!output) continue;
    if (key === 'columns' || key === 'noiseLayers') output.value = control.value;
    else if (key === 'hue') output.value = `${Number(control.value) < 0 ? '−' : ''}${Math.abs(Number(control.value))}°`;
    else output.value = Number(control.value).toFixed(2);
  }
}

function loadVideo(file) {
  if (!file?.type.startsWith('video/')) {
    errorMessage.hidden = false;
    errorMessage.textContent = 'El archivo no parece ser un video compatible.';
    return;
  }
  errorMessage.hidden = true;
  if (sourceUrl) URL.revokeObjectURL(sourceUrl);
  sourceUrl = URL.createObjectURL(file);
  sourceKind = 'video';
  sourceLabel.textContent = file.name;
  video.src = sourceUrl;
  video.load();
  video.play().then(() => {
    errorMessage.hidden = true;
  }).catch(() => {
    errorMessage.hidden = false;
    errorMessage.textContent = 'El navegador bloqueó la reproducción. Tocá el monitor para iniciar el video.';
  });
}

document.querySelector('#videoInput').addEventListener('change', (event) => loadVideo(event.target.files[0]));
document.querySelector('#internalButton').addEventListener('click', () => {
  sourceKind = 'internal';
  previousNoiseUpdate = -Infinity;
  video.pause();
  sourceLabel.textContent = 'RUIDO INTERNO';
  errorMessage.hidden = true;
});

for (const eventName of ['dragenter', 'dragover']) {
  dropZone.addEventListener(eventName, (event) => {
    event.preventDefault();
    dropZone.classList.add('is-dragging');
  });
}
for (const eventName of ['dragleave', 'drop']) {
  dropZone.addEventListener(eventName, (event) => {
    event.preventDefault();
    dropZone.classList.remove('is-dragging');
  });
}
dropZone.addEventListener('drop', (event) => loadVideo(event.dataTransfer.files[0]));
dropZone.addEventListener('click', () => {
  if (sourceKind === 'video' && video.paused) {
    video.play().then(() => {
      errorMessage.hidden = true;
    }).catch(() => {
      errorMessage.hidden = false;
      errorMessage.textContent = 'No se pudo reproducir este archivo. Probá convertirlo a MP4 con video H.264.';
    });
  }
});

document.querySelector('#fullscreenButton').addEventListener('click', () => {
  if (!document.fullscreenElement) dropZone.requestFullscreen?.();
  else document.exitFullscreen?.();
});

document.querySelector('#controls').addEventListener('input', refreshOutputs);

const controlTabs = [...document.querySelectorAll('[data-control-tab]')];
const controlPanels = [...document.querySelectorAll('[data-control-panel]')];
for (const tab of controlTabs) {
  tab.addEventListener('click', () => {
    for (const candidate of controlTabs) {
      candidate.setAttribute('aria-selected', String(candidate === tab));
    }
    for (const panel of controlPanels) {
      panel.hidden = panel.dataset.controlPanel !== tab.dataset.controlTab;
    }
  });
}

window.addEventListener('beforeunload', () => {
  if (sourceUrl) URL.revokeObjectURL(sourceUrl);
});

refreshOutputs();
requestAnimationFrame(render);
