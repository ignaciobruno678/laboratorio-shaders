/*{"CREDIT":"Claustro","DESCRIPTION":"Trayectorias monolineales limpias para salida laser.","TAGS":"laser,path,monoline,trim,procedural","VSN":"1.4","INPUTS":[{"LABEL":"Generacion/Seed","NAME":"mat_seed","TYPE":"float","MIN":1,"MAX":999999,"DEFAULT":1701},{"LABEL":"Generacion/Trazos","NAME":"mat_pathCount","TYPE":"long","VALUES":[1,2,3],"LABELS":["1","2","3"],"DEFAULT":2},{"LABEL":"Generacion/Longitud","NAME":"mat_pathLength","TYPE":"float","MIN":0.25,"MAX":1,"DEFAULT":0.72},{"LABEL":"Generacion/Cruces","NAME":"mat_crossingProbability","TYPE":"float","MIN":0,"MAX":1,"DEFAULT":0.28},{"LABEL":"Forma/Espejado","NAME":"mat_mirrorPaths","TYPE":"long","VALUES":[0,1],"LABELS":["No","Si"],"DEFAULT":0},{"LABEL":"Forma/Separacion espejo","NAME":"mat_mirrorOffsetX","TYPE":"float","MIN":-0.5,"MAX":0.5,"DEFAULT":0},{"LABEL":"Forma/Escala","NAME":"mat_scale","TYPE":"float","MIN":0.1,"MAX":1,"DEFAULT":0.88},{"LABEL":"Forma/Rotacion","NAME":"mat_rotation","TYPE":"float","MIN":-180,"MAX":180,"DEFAULT":0},{"LABEL":"Forma/Posicion X","NAME":"mat_positionX","TYPE":"float","MIN":-0.75,"MAX":0.75,"DEFAULT":0},{"LABEL":"Forma/Posicion Y","NAME":"mat_positionY","TYPE":"float","MIN":-0.75,"MAX":0.75,"DEFAULT":0},{"LABEL":"Geometria/Suavidad","NAME":"mat_cornerRadius","TYPE":"float","MIN":0,"MAX":3,"DEFAULT":0.65},{"LABEL":"Geometria/Wave","NAME":"mat_waveAmount","TYPE":"float","MIN":0,"MAX":0.32,"DEFAULT":0},{"LABEL":"Geometria/Frecuencia wave","NAME":"mat_waveFrequency","TYPE":"float","MIN":1,"MAX":10,"DEFAULT":3},{"LABEL":"Crossing/Efecto","NAME":"mat_crossingEnabled","TYPE":"long","VALUES":[0,1],"LABELS":["No","Si"],"DEFAULT":1},{"LABEL":"Crossing/Espacio","NAME":"mat_crossingGap","TYPE":"float","MIN":0.002,"MAX":0.12,"DEFAULT":0.04},{"LABEL":"Animacion/Trim inicio","NAME":"mat_trimStart","TYPE":"float","MIN":0,"MAX":1,"DEFAULT":0},{"LABEL":"Animacion/Trim fin","NAME":"mat_trimEnd","TYPE":"float","MIN":0,"MAX":1,"DEFAULT":0.62},{"LABEL":"Animacion/Offset","NAME":"mat_trimOffset","TYPE":"float","MIN":-2,"MAX":2,"DEFAULT":0},{"LABEL":"Animacion/Velocidad","NAME":"mat_speed","TYPE":"float","MIN":0,"MAX":5,"DEFAULT":0.3},{"LABEL":"Animacion/Desfase","NAME":"mat_phase","TYPE":"float","MIN":0,"MAX":1,"DEFAULT":0.18},{"LABEL":"Animacion/Aceleracion","NAME":"mat_easing","TYPE":"long","VALUES":[0,1,2,3,4],"LABELS":["Lineal","Ease In","Ease Out","Ease In Out","Seno suave"],"DEFAULT":0},{"LABEL":"Animacion/Ciclo aleatorio","NAME":"mat_randomizeCycle","TYPE":"long","VALUES":[0,1],"LABELS":["No","Si"],"DEFAULT":0},{"LABEL":"Animacion/Trail","NAME":"mat_trail","TYPE":"float","MIN":0,"MAX":1,"DEFAULT":0},{"LABEL":"Animacion/Filo cola","NAME":"mat_trailSharpness","TYPE":"float","MIN":0,"MAX":1,"DEFAULT":0.55},{"LABEL":"Color/Trazo 1","NAME":"mat_color1","TYPE":"color","DEFAULT":[0.956863,0.945098,0.92549,1],"FLAGS":["no_alpha"]},{"LABEL":"Color/Trazo 2","NAME":"mat_color2","TYPE":"color","DEFAULT":[1,0.188235,0.188235,1],"FLAGS":["no_alpha"]},{"LABEL":"Color/Trazo 3","NAME":"mat_color3","TYPE":"color","DEFAULT":[0.556863,0.545098,0.537255,1],"FLAGS":["no_alpha"]},{"LABEL":"Color/Brillo","NAME":"mat_opacity","TYPE":"float","MIN":0,"MAX":1,"DEFAULT":1}],"GENERATORS":[{"NAME":"mat_time","TYPE":"time_base","PARAMS":{"speed":"mat_speed","speed_curve":1,"link_speed_to_global_bpm":false}}],"RENDER_SETTINGS":{"POINT_COUNT":1680}}*/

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

float easedCycle(float progress)
{
    progress = sat(progress);
    if(mat_easing == 1) return progress * progress * progress;
    if(mat_easing == 2) return 1.0 - pow(max(1.0 - progress, 0.0), 3.0);
    if(mat_easing == 3) {
        if(progress < 0.5) return 4.0 * progress * progress * progress;
        return 1.0 - pow(max(-2.0 * progress + 2.0, 0.0), 3.0) * 0.5;
    }
    if(mat_easing == 4) return 0.5 - cos(progress * PI) * 0.5;
    return progress;
}

vec2 routePoint(float distanceValue, int variant)
{
    float diagonal = 1.41421356237;
    float total = 11.0 + 3.0 * diagonal;
    float distanceOnRoute = sat(distanceValue) * total;
    vec2 point = vec2(-4.0, -3.0);

    if(distanceOnRoute <= 2.0) point += vec2(distanceOnRoute, 0.0);
    else {
        distanceOnRoute -= 2.0; point = vec2(-2.0, -3.0);
        if(distanceOnRoute <= diagonal) point += vec2(distanceOnRoute / diagonal, distanceOnRoute / diagonal);
        else {
            distanceOnRoute -= diagonal; point = vec2(-1.0, -2.0);
            if(distanceOnRoute <= 2.0) point += vec2(0.0, distanceOnRoute);
            else {
                distanceOnRoute -= 2.0; point = vec2(-1.0, 0.0);
                if(distanceOnRoute <= diagonal) point += vec2(distanceOnRoute / diagonal, distanceOnRoute / diagonal);
                else {
                    distanceOnRoute -= diagonal; point = vec2(0.0, 1.0);
                    if(distanceOnRoute <= 2.0) point += vec2(distanceOnRoute, 0.0);
                    else {
                        distanceOnRoute -= 2.0; point = vec2(2.0, 1.0);
                        if(distanceOnRoute <= diagonal) point += vec2(distanceOnRoute / diagonal, -distanceOnRoute / diagonal);
                        else {
                            distanceOnRoute -= diagonal; point = vec2(3.0, 0.0);
                            point += vec2(0.0, -min(distanceOnRoute, 3.0));
                        }
                    }
                }
            }
        }
    }

    if(variant == 1) point = vec2(point.y, -point.x);
    if(variant == 2) point.y *= -1.0;
    return point;
}

vec2 routeVertex(int index, int variant)
{
    vec2 point = vec2(-4.0, -3.0);
    if(index == 1) point = vec2(-2.0, -3.0);
    else if(index == 2) point = vec2(-1.0, -2.0);
    else if(index == 3) point = vec2(-1.0, 0.0);
    else if(index == 4) point = vec2(0.0, 1.0);
    else if(index == 5) point = vec2(2.0, 1.0);
    else if(index == 6) point = vec2(3.0, 0.0);
    else if(index >= 7) point = vec2(3.0, -3.0);
    if(variant == 1) point = vec2(point.y, -point.x);
    if(variant == 2) point.y *= -1.0;
    return point;
}

float cross2d(vec2 a, vec2 b)
{
    return a.x * b.y - a.y * b.x;
}

void roundedCorner(
    vec2 previous,
    vec2 vertex,
    vec2 next,
    float smoothAmount,
    out vec2 startPoint,
    out vec2 endPoint,
    out vec2 center,
    out float radius,
    out float startAngle,
    out float sweepAngle
)
{
    float incomingLength = max(length(vertex - previous), 0.000001);
    float outgoingLength = max(length(next - vertex), 0.000001);
    vec2 incoming = (vertex - previous) / incomingLength;
    vec2 outgoing = (next - vertex) / outgoingLength;
    float cosine = clamp(dot(incoming, outgoing), -1.0, 1.0);
    float turnAngle = acos(cosine);
    if(turnAngle < 0.00001 || smoothAmount <= 0.00001) {
        startPoint = vertex;
        endPoint = vertex;
        center = vertex;
        radius = 0.0;
        startAngle = 0.0;
        sweepAngle = 0.0;
        return;
    }
    float tangentFactor = tan(turnAngle * 0.5);
    float shortestSegment = min(incomingLength, outgoingLength);
    float requestedRadius = shortestSegment * 0.72 * smoothAmount;
    radius = min(requestedRadius, shortestSegment * 0.485 / max(tangentFactor, 0.000001));
    float trimDistance = radius * tangentFactor;
    startPoint = vertex - incoming * trimDistance;
    endPoint = vertex + outgoing * trimDistance;
    float turnSign = cross2d(incoming, outgoing) >= 0.0 ? 1.0 : -1.0;
    vec2 normal = turnSign > 0.0 ? vec2(-incoming.y, incoming.x) : vec2(incoming.y, -incoming.x);
    center = startPoint + normal * radius;
    startAngle = atan(startPoint.y - center.y, startPoint.x - center.x);
    float endAngle = atan(endPoint.y - center.y, endPoint.x - center.x);
    if(turnSign > 0.0 && endAngle < startAngle) endAngle += PI * 2.0;
    if(turnSign < 0.0 && endAngle > startAngle) endAngle -= PI * 2.0;
    sweepAngle = endAngle - startAngle;
}

vec2 roundedRoutePoint(float distanceValue, int variant)
{
    float smoothAmount = sat(mat_cornerRadius / 3.0);
    if(smoothAmount <= 0.00001) return routePoint(distanceValue, variant);

    float totalLength = 0.0;
    vec2 cursor = routeVertex(0, variant);
    for(int cornerIndex = 1; cornerIndex < 7; cornerIndex++) {
        vec2 startPoint;
        vec2 endPoint;
        vec2 center;
        float radius;
        float startAngle;
        float sweepAngle;
        roundedCorner(
            routeVertex(cornerIndex - 1, variant),
            routeVertex(cornerIndex, variant),
            routeVertex(cornerIndex + 1, variant),
            smoothAmount,
            startPoint,
            endPoint,
            center,
            radius,
            startAngle,
            sweepAngle
        );
        totalLength += length(startPoint - cursor) + abs(sweepAngle) * radius;
        cursor = endPoint;
    }
    totalLength += length(routeVertex(7, variant) - cursor);

    float targetDistance = sat(distanceValue) * max(totalLength, 0.000001);
    float accumulated = 0.0;
    cursor = routeVertex(0, variant);
    for(int cornerIndex = 1; cornerIndex < 7; cornerIndex++) {
        vec2 startPoint;
        vec2 endPoint;
        vec2 center;
        float radius;
        float startAngle;
        float sweepAngle;
        roundedCorner(
            routeVertex(cornerIndex - 1, variant),
            routeVertex(cornerIndex, variant),
            routeVertex(cornerIndex + 1, variant),
            smoothAmount,
            startPoint,
            endPoint,
            center,
            radius,
            startAngle,
            sweepAngle
        );
        float lineLength = length(startPoint - cursor);
        if(targetDistance <= accumulated + lineLength) {
            float lineT = (targetDistance - accumulated) / max(lineLength, 0.000001);
            return mix(cursor, startPoint, sat(lineT));
        }
        accumulated += lineLength;
        float arcLength = abs(sweepAngle) * radius;
        if(arcLength > 0.000001 && targetDistance <= accumulated + arcLength) {
            float arcT = (targetDistance - accumulated) / arcLength;
            float angle = startAngle + sweepAngle * sat(arcT);
            return center + vec2(cos(angle), sin(angle)) * radius;
        }
        accumulated += arcLength;
        cursor = endPoint;
    }
    vec2 finalPoint = routeVertex(7, variant);
    float finalLength = length(finalPoint - cursor);
    float finalT = (targetDistance - accumulated) / max(finalLength, 0.000001);
    return mix(cursor, finalPoint, sat(finalT));
}

vec2 cleanRoutePoint(float distanceValue, int variant)
{
    return roundedRoutePoint(distanceValue, variant);
}

vec2 proceduralRoute(float t, int sourceIndex, float activeSeed)
{
    float routeLength = mix(0.25, 1.0, mat_pathLength);
    float routeT = sat(t) * routeLength;
    int variant = int(floor(hash1(activeSeed + float(sourceIndex) * 13.7) * 3.0));
    vec2 point = cleanRoutePoint(routeT, variant);
    if(mat_waveAmount <= 0.00001) return point;
    float tangentStep = 0.003;
    vec2 previous = cleanRoutePoint(max(routeT - tangentStep, 0.0), variant);
    vec2 next = cleanRoutePoint(min(routeT + tangentStep, 1.0), variant);
    vec2 tangent = next - previous;
    float tangentLength = max(length(tangent), 0.000001);
    vec2 normal = vec2(-tangent.y, tangent.x) / tangentLength;
    float wavePhase = hash1(activeSeed * 2.3 + float(sourceIndex) * 31.1) * PI * 2.0;
    float wave = sin(routeT * mat_waveFrequency * PI * 2.0 + wavePhase);
    float envelope = sin(PI * sat(routeT / max(routeLength, 0.0001)));
    point += normal * wave * envelope * mat_waveAmount;
    return point;
}

vec2 smoothedRoute(float t, int sourceIndex, float activeSeed)
{
    return proceduralRoute(t, sourceIndex, activeSeed);
}

vec2 centerPathPosition(float t, int pathIndex, int activePaths, float activeSeed)
{
    bool mirroredPair = mat_mirrorPaths == 1 && activePaths == 2;
    int sourceIndex = mirroredPair ? 0 : pathIndex;
    float seedAngle = floor(hash1(activeSeed + float(sourceIndex) * 19.31) * 4.0) * PI * 0.5;
    float reflection = hash1(activeSeed * 1.7 + float(sourceIndex) * 7.9) > 0.5 ? -1.0 : 1.0;
    vec2 route = smoothedRoute(t, sourceIndex, activeSeed) / 4.5;
    route.x *= reflection;
    float pathScale = mat_scale * (1.0 - float(sourceIndex) * 0.13);
    float pathRotation = radians(mat_rotation) + seedAngle;
    if(!mirroredPair) pathRotation += float(pathIndex) * PI * 0.5;
    vec2 position = rotate2d(pathRotation) * route * pathScale;
    if(mirroredPair) {
        if(pathIndex == 0) position.x -= mat_mirrorOffsetX;
        else position.x = -position.x + mat_mirrorOffsetX;
    }
    position += vec2(mat_positionX, mat_positionY);
    return position;
}

float trimMask(float value, float startValue, float endValue);
float trailMask(float pathPosition, float head);

float crossingVisibility(vec2 position, int pathIndex, int activePaths, float activeSeed)
{
    if(mat_crossingEnabled == 0 || pathIndex == 0) return 1.0;
    if(hash1(activeSeed + float(pathIndex) * 73.1) > mat_crossingProbability) return 1.0;
    float cover = 0.0;
    float cycleIndex = floor(mat_time);
    float cycleProgress = fract(mat_time);
    float randomStart = mat_randomizeCycle == 1 ? hash1(activeSeed + 91.7) : 0.0;
    float innerGap = max(mat_crossingGap * 0.58, 0.0001);
    for(int upperPath = 0; upperPath < MAX_PATHS; upperPath++) {
        if(upperPath >= pathIndex || upperPath >= activePaths) continue;
        for(int sampleIndex = 0; sampleIndex < 32; sampleIndex++) {
            float sampleT = float(sampleIndex) / 31.0;
            vec2 otherPosition = centerPathPosition(sampleT, upperPath, activePaths, activeSeed);
            float proximity = 1.0 - smoothstep(innerGap, mat_crossingGap, length(position - otherPosition));
            float upperOffset = mat_trimOffset + cycleIndex + easedCycle(cycleProgress)
                + randomStart + float(upperPath) * mat_phase;
            float upperPosition = fract(sampleT - upperOffset + 20.0);
            float upperBrightness = trimMask(upperPosition, mat_trimStart, mat_trimEnd);
            upperBrightness = max(upperBrightness, trailMask(upperPosition, mat_trimEnd));
            cover = max(cover, proximity * sat(upperBrightness * 2.0));
        }
    }
    return 1.0 - cover;
}

float trimMask(float value, float startValue, float endValue)
{
    if(abs(endValue - startValue) >= 0.999) return 1.0;
    float softness = 0.006;
    float start = fract(startValue + 10.0);
    float end = fract(endValue + 10.0);
    float position = fract(value + 10.0);
    if(start <= end) return smoothstep(start - softness, start + softness, position)
        * (1.0 - smoothstep(end - softness, end + softness, position));
    return max(smoothstep(start - softness, start + softness, position),
        1.0 - smoothstep(end - softness, end + softness, position));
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
    float cycleIndex = floor(mat_time);
    float rawProgress = fract(mat_time);
    float activeSeed = mat_seed;
    if(mat_randomizeCycle == 1) activeSeed += cycleIndex * 37.0;

    vec2 centerPosition = centerPathPosition(t, pathIndex, activePaths, activeSeed);
    pos = centerPosition;

    float randomStart = mat_randomizeCycle == 1 ? hash1(activeSeed + 91.7) : 0.0;
    float animatedOffset = mat_trimOffset + cycleIndex + easedCycle(rawProgress)
        + randomStart + float(pathIndex) * mat_phase;
    float shiftedPosition = fract(t - animatedOffset + 20.0);
    float brightness = trimMask(shiftedPosition, mat_trimStart, mat_trimEnd);
    brightness = max(brightness, trailMask(shiftedPosition, mat_trimEnd));
    brightness *= crossingVisibility(centerPosition, pathIndex, activePaths, activeSeed);
    brightness *= mat_opacity;

    vec3 pathColor = mat_color1.rgb;
    if(pathIndex == 1) pathColor = mat_color2.rgb;
    if(pathIndex == 2) pathColor = mat_color3.rgb;

    color = vec4(pathColor * brightness, 1.0);
    shapeNumber = pathIndex;
    userData = vec4(t, rawProgress, float(pathIndex) / 2.0, brightness);
}
