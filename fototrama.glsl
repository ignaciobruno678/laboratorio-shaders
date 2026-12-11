// Fototrama
// Shadertoy image-to-halftone shader inspired by Eduardo Joselevich and
// Fanny Fingermann.

#define PI 3.1415926535897932384626433832795

float luma(vec3 c) {
    return dot(c, vec3(0.299, 0.587, 0.114));
}

float gridLine(vec2 cellUv, float width) {
    vec2 d = min(cellUv, 1.0 - cellUv);
    return 1.0 - smoothstep(width * 0.25, width, min(d.x, d.y));
}

float circle(vec2 p, float radius) {
    float aa = 2.0 / min(iResolution.x, iResolution.y);
    return 1.0 - smoothstep(radius - aa, radius + aa, length(p));
}

void mainImage(out vec4 fragColor, in vec2 fragCoord) {
    vec2 uv = fragCoord / iResolution.xy;

    float columns = iMouse.x > 10.0
        ? mix(12.0, 72.0, clamp(iMouse.x / iResolution.x, 0.0, 1.0))
        : 42.0;
    vec2 gridSize = vec2(columns, columns * iResolution.y / iResolution.x);
    vec2 cell = uv * gridSize;
    vec2 id = floor(cell);
    vec2 gv = fract(cell);

    vec2 center = (id + 0.5) / gridSize;
    vec3 source = texture(iChannel0, center).rgb;
    float tone = luma(source);

    float gridWidth = iMouse.y > 10.0
        ? mix(0.018, 0.006, clamp(iMouse.y / iResolution.y, 0.0, 1.0))
        : 0.012;

    bool geometricMode = iMouse.z > 0.5;

    vec3 col = vec3(0.035);
    vec3 lineColor = vec3(0.50);

    if (!geometricMode) {
        float ink = 1.0 - tone;
        float radius = mix(0.02, 0.46, ink);
        float dotMask = circle(gv - 0.5, radius);
        float inner = circle(gv - 0.5, radius * 0.24);

        col = vec3(1.0);
        col = mix(col, vec3(0.035), dotMask);
        col = mix(col, vec3(1.0), inner * step(0.72, ink));

        float line = gridLine(gv, gridWidth);
        col = mix(col, lineColor, line * 0.38);
    } else {
        float threshold = 0.58;
        float high = smoothstep(threshold, threshold + 0.10, tone);
        float low = 1.0 - smoothstep(threshold - 0.18, threshold - 0.08, tone);

        float circleMark = circle(gv - 0.5, mix(0.08, 0.36, low));

        col = mix(vec3(0.035), vec3(0.96), high);
        col = mix(col, vec3(0.035), circleMark * low);

        float line = gridLine(gv, gridWidth);
        col = mix(col, lineColor, line);

        float bands = step(0.84, fract(gv.x * 2.0));
        col = mix(col, vec3(0.96), bands * high * 0.18);
    }

    float grain = fract(sin(dot(fragCoord, vec2(12.9898, 78.233))) * 43758.5453);
    col += (grain - 0.5) * 0.008;

    fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
