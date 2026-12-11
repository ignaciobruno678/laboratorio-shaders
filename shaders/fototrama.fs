#version 450

// TouchDesigner / MadMapper image-to-photomosaic shader
// Input 0: image or video
// Inspired by Eduardo Joselevich and Fanny Fingermann.

layout(location = 0) out vec4 fragColor;

// ---------------------------------------------------------------------------
// Defaults
// ---------------------------------------------------------------------------
const float DEFAULT_GRID_SIZE       = 42.0;
const float DEFAULT_GRID_WIDTH      = 1.00;
const float DEFAULT_DOT_SIZE        = 1.00;
const float DEFAULT_CONTRAST        = 1.10;
const int   DEFAULT_MODE            = 0;
const int   DEFAULT_INVERT          = 0;

uniform int   uUseUniforms;
uniform float uGridSize;
uniform float uGridWidth;
uniform float uDotSize;
uniform float uContrast;
uniform int   uMode;
uniform int   uInvert;

float luminance(vec3 color)
{
    return dot(color, vec3(0.299, 0.587, 0.114));
}

float sdCircle(vec2 p, float radius)
{
    return length(p) - radius;
}

void main()
{
    bool useUniforms = (uUseUniforms != 0);

    float gridSize  = useUniforms ? max(uGridSize, 8.0) : DEFAULT_GRID_SIZE;
    float gridWidth = useUniforms ? clamp(uGridWidth, 0.0, 4.0) : DEFAULT_GRID_WIDTH;
    float dotSize   = useUniforms ? clamp(uDotSize, 0.25, 2.0) : DEFAULT_DOT_SIZE;
    float contrast  = useUniforms ? clamp(uContrast, 0.25, 3.0) : DEFAULT_CONTRAST;
    int mode        = useUniforms ? clamp(uMode, 0, 1) : DEFAULT_MODE;
    bool invert     = useUniforms ? (uInvert != 0) : (DEFAULT_INVERT != 0);

    ivec2 sourceSizeI = textureSize(sTD2DInputs[0], 0);
    vec2 sourceSize = max(vec2(sourceSizeI), vec2(1.0));
    vec2 pixel = vUV.st * sourceSize;

    vec2 columnsRows = vec2(gridSize, gridSize * sourceSize.y / sourceSize.x);
    vec2 cellSize = sourceSize / columnsRows;
    ivec2 cell = ivec2(floor(pixel / cellSize));
    vec2 cellPixel = mod(pixel, cellSize);
    vec2 cellUV = cellPixel / max(cellSize, vec2(1.0));
    vec2 cellCenter = (vec2(cell) + 0.5) * cellSize;
    vec2 sampleUV = clamp(cellCenter / sourceSize, 0.0, 1.0);

    vec3 source = texture(sTD2DInputs[0], sampleUV).rgb;
    float tone = luminance(source);
    tone = clamp((tone - 0.5) * contrast + 0.5, 0.0, 1.0);
    if (invert)
        tone = 1.0 - tone;

    vec3 col = vec3(0.035);
    vec3 light = vec3(0.96);
    vec3 lineColor = vec3(0.50);

    if (mode == 0) {
        float ink = 1.0 - tone;
        float radius = mix(0.035, 0.46, ink) * dotSize;
        float distanceToCenter = sdCircle(cellUV - 0.5, radius);
        float pixelEpsilon = 1.5 / min(cellSize.x, cellSize.y);
        float dotMask = 1.0 - smoothstep(-pixelEpsilon, pixelEpsilon, distanceToCenter);

        float innerRadius = radius * 0.24;
        float innerDistance = sdCircle(cellUV - 0.5, innerRadius);
        float innerMask = 1.0 - smoothstep(-pixelEpsilon, pixelEpsilon, innerDistance);

        col = light;
        col = mix(col, vec3(0.035), dotMask);
        col = mix(col, light, innerMask * step(0.72, ink));

        float edgeX = min(cellUV.x, 1.0 - cellUV.x);
        float edgeY = min(cellUV.y, 1.0 - cellUV.y);
        float edge = min(edgeX, edgeY) * min(cellSize.x, cellSize.y);
        float gridLine = 1.0 - smoothstep(gridWidth * 0.25, gridWidth, edge);
        col = mix(col, lineColor, gridLine * 0.38);
    } else {
        float threshold = 0.58;
        float high = smoothstep(threshold, threshold + 0.10, tone);
        float low = 1.0 - smoothstep(threshold - 0.18, threshold - 0.08, tone);

        float radius = mix(0.10, 0.34, low);
        float distanceToCenter = sdCircle(cellUV - 0.5, radius);
        float pixelEpsilon = 1.5 / min(cellSize.x, cellSize.y);
        float circleMask = 1.0 - smoothstep(-pixelEpsilon, pixelEpsilon, distanceToCenter);

        col = mix(vec3(0.035), light, high);
        col = mix(col, vec3(0.035), circleMask * low);

        float edgeX = min(cellUV.x, 1.0 - cellUV.x);
        float edgeY = min(cellUV.y, 1.0 - cellUV.y);
        float edge = min(edgeX, edgeY) * min(cellSize.x, cellSize.y);
        float gridLine = 1.0 - smoothstep(gridWidth * 0.25, gridWidth, edge);
        col = mix(col, lineColor, gridLine);

        float bands = step(0.84, fract(cellUV.x * 2.0));
        col = mix(col, light, bands * high * 0.18);
    }

    fragColor = TDOutputSwizzle(vec4(clamp(col, 0.0, 1.0), 1.0));
}
