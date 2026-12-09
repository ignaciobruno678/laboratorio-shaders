/*{
    "CREDIT": "Claustro",
    "DESCRIPTION": "Trayectorias monolineales deterministas sobre reticula modular con trim continuo.",
    "TAGS": "laser,path,grid,monoline,procedural,trim,geometry",
    "VSN": "1.0",
    "INPUTS": [
        {"LABEL":"Generacion/Semilla","NAME":"mat_seed","TYPE":"float","MIN":1,"MAX":999999,"DEFAULT":1701},
        {"LABEL":"Generacion/Trayectorias","NAME":"mat_pathCount","TYPE":"long","VALUES":[1,2,3],"LABELS":["1","2","3"],"DEFAULT":2},
        {"LABEL":"Generacion/Espejado simetrico","NAME":"mat_mirrorPaths","TYPE":"long","VALUES":[0,1],"LABELS":["No","Si"],"DEFAULT":0},
        {"LABEL":"Generacion/Desplazamiento X","NAME":"mat_mirrorOffsetX","TYPE":"float","MIN":-0.5,"MAX":0.5,"DEFAULT":0},
        {"LABEL":"Geometria/Escala","NAME":"mat_scale","TYPE":"float","MIN":0.2,"MAX":1,"DEFAULT":0.88},
        {"LABEL":"Geometria/Rotacion","NAME":"mat_rotation","TYPE":"float","MIN":-180,"MAX":180,"DEFAULT":0},
        {"LABEL":"Trim/Inicio","NAME":"mat_trimStart","TYPE":"float","MIN":0,"MAX":1,"DEFAULT":0},
        {"LABEL":"Trim/Fin","NAME":"mat_trimEnd","TYPE":"float","MIN":0,"MAX":1,"DEFAULT":0.62},
        {"LABEL":"Trim/Offset","NAME":"mat_trimOffset","TYPE":"float","MIN":-2,"MAX":2,"DEFAULT":0},
        {"LABEL":"Trim/Velocidad","NAME":"mat_speed","TYPE":"float","MIN":0,"MAX":5,"DEFAULT":0.3},
        {"LABEL":"Trim/Desfase","NAME":"mat_phase","TYPE":"float","MIN":0,"MAX":1,"DEFAULT":0.18},
        {"LABEL":"Trim/Trail","NAME":"mat_trail","TYPE":"float","MIN":0,"MAX":1,"DEFAULT":0},
        {"LABEL":"Trim/Filo de la cola","NAME":"mat_trailSharpness","TYPE":"float","MIN":0,"MAX":1,"DEFAULT":0.55},
        {"LABEL":"Color/Trazo 1","NAME":"mat_color1","TYPE":"color","DEFAULT":[0.956863,0.945098,0.92549,1],"FLAGS":["no_alpha"]},
        {"LABEL":"Color/Trazo 2","NAME":"mat_color2","TYPE":"color","DEFAULT":[1,0.188235,0.188235,1],"FLAGS":["no_alpha"]},
        {"LABEL":"Color/Trazo 3","NAME":"mat_color3","TYPE":"color","DEFAULT":[0.556863,0.545098,0.537255,1],"FLAGS":["no_alpha"]},
        {"LABEL":"Color/Brillo","NAME":"mat_opacity","TYPE":"float","MIN":0,"MAX":1,"DEFAULT":1}
    ],
    "GENERATORS": [
        {"NAME":"mat_time","TYPE":"time_base","PARAMS":{"speed":"mat_speed","speed_curve":1,"link_speed_to_global_bpm":false}}
    ],
    "RENDER_SETTINGS": {"POINT_COUNT":1680}
}*/

#define MAX_PATHS 3
#define POINTS_PER_PATH 560
#define PI 3.14159265358979323846

float sat(float value) { return clamp(value, 0.0, 1.0); }
float hash1(float value) { return fract(sin(value * 127.1 + 311.7) * 43758.5453123); }

mat2 rotate2d(float angle)
{
    float cosine = cos(angle);
    float sine = sin(angle);
    return mat2(cosine, -sine, sine, cosine);
}

vec2 routePoint(float distanceValue)
{
    // Longitudes acumuladas de una ruta con giros validos de 45 y 90 grados.
    float diagonal = 1.41421356237;
    float total = 11.0 + 3.0 * diagonal;
    float distanceOnRoute = sat(distanceValue) * total;
    vec2 point = vec2(-4.0, -3.0);
    if(distanceOnRoute <= 2.0) return point + vec2(distanceOnRoute, 0.0);
    distanceOnRoute -= 2.0; point = vec2(-2.0, -3.0);
    if(distanceOnRoute <= diagonal) return point + vec2(distanceOnRoute / diagonal, distanceOnRoute / diagonal);
    distanceOnRoute -= diagonal; point = vec2(-1.0, -2.0);
    if(distanceOnRoute <= 2.0) return point + vec2(0.0, distanceOnRoute);
    distanceOnRoute -= 2.0; point = vec2(-1.0, 0.0);
    if(distanceOnRoute <= diagonal) return point + vec2(distanceOnRoute / diagonal, distanceOnRoute / diagonal);
    distanceOnRoute -= diagonal; point = vec2(0.0, 1.0);
    if(distanceOnRoute <= 2.0) return point + vec2(distanceOnRoute, 0.0);
    distanceOnRoute -= 2.0; point = vec2(2.0, 1.0);
    if(distanceOnRoute <= diagonal) return point + vec2(distanceOnRoute / diagonal, -distanceOnRoute / diagonal);
    distanceOnRoute -= diagonal; point = vec2(3.0, 0.0);
    return point + vec2(0.0, -min(distanceOnRoute, 3.0));
}

float trimMask(float value, float startValue, float endValue)
{
    if(abs(endValue - startValue) >= 0.999) return 1.0;
    float softness = 0.006;
    float start = fract(startValue + 10.0);
    float end = fract(endValue + 10.0);
    float position = fract(value + 10.0);
    if(start <= end) return smoothstep(start - softness, start + softness, position) * (1.0 - smoothstep(end - softness, end + softness, position));
    return max(smoothstep(start - softness, start + softness, position), 1.0 - smoothstep(end - softness, end + softness, position));
}

float trailMask(float pathPosition, float head)
{
    if(mat_trail <= 0.0001) return 0.0;
    float distanceBehind = fract(head - pathPosition + 10.0);
    float normalizedTrail = 1.0 - smoothstep(0.0, max(mat_trail, 0.0001), distanceBehind);
    float tailExponent = mix(2.4, 0.3, mat_trailSharpness);
    return pow(max(normalizedTrail, 0.0), tailExponent) * 0.58;
}

void laserMaterialFunc(int pointNumber, int pointCount, out vec2 pos, out vec4 color, out int shapeNumber, out vec4 userData)
{
    int pathIndex = pointNumber / POINTS_PER_PATH;
    int localPoint = pointNumber - pathIndex * POINTS_PER_PATH;
    int activePaths = clamp(mat_pathCount, 1, MAX_PATHS);
    if(pathIndex >= activePaths) {
        pos = vec2(0.0);
        color = vec4(0.0);
        shapeNumber = -1;
        userData = vec4(0.0);
        return;
    }

    float t = float(localPoint) / float(POINTS_PER_PATH - 1);
    bool mirroredPair = mat_mirrorPaths == 1 && activePaths == 2;
    int sourceIndex = mirroredPair ? 0 : pathIndex;
    float seedAngle = floor(hash1(mat_seed + float(sourceIndex) * 19.31) * 4.0) * PI * 0.5;
    float reflection = hash1(mat_seed * 1.7 + float(sourceIndex) * 7.9) > 0.5 ? -1.0 : 1.0;
    vec2 route = routePoint(t) / 4.5;
    route.x *= reflection;
    float pathScale = mat_scale * (1.0 - float(sourceIndex) * 0.13);
    float pathRotation = radians(mat_rotation) + seedAngle;
    if(!mirroredPair) pathRotation += float(pathIndex) * PI * 0.5;
    pos = rotate2d(pathRotation) * route * pathScale;
    if(mirroredPair) {
        if(pathIndex == 0) pos.x -= mat_mirrorOffsetX;
        else pos.x = -pos.x + mat_mirrorOffsetX;
    }

    float animatedOffset = mat_trimOffset + mat_time + float(pathIndex) * mat_phase;
    float shiftedPosition = fract(t - animatedOffset + 20.0);
    float brightness = trimMask(shiftedPosition, mat_trimStart, mat_trimEnd);
    brightness = max(brightness, trailMask(shiftedPosition, mat_trimEnd));
    brightness *= mat_opacity;
    vec3 pathColor = mat_color1.rgb;
    if(pathIndex == 1) pathColor = mat_color2.rgb;
    if(pathIndex == 2) pathColor = mat_color3.rgb;
    color = vec4(pathColor * brightness, 1.0);
    shapeNumber = pathIndex;
    userData = vec4(t, animatedOffset, float(pathIndex) / 2.0, brightness);
}
