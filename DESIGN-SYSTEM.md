# Sistema visual de interfaz — claustro

Guía para reproducir y mantener la estética de las interfaces del laboratorio de shaders. Los valores se documentan a partir de `preview/styles.css` y del marcado compartido de los previews.

## Dirección visual

- **Carácter:** laboratorio audiovisual, técnico y editorial; oscuro, sobrio y con una señal de color intensa.
- **Jerarquía:** la visualización ocupa el primer plano; los controles y datos funcionan como instrumentación.
- **Contraste:** negro como superficie dominante, texto claro y rojo reservado para selección, énfasis y acción.
- **Tratamiento:** superficies planas, divisores discretos, pocos contenedores redondeados y casi nada de sombra decorativa.
- **Movimiento:** transiciones breves y una animación de destello en la navegación; respetar siempre `prefers-reduced-motion`.

## Color

| Token | Valor | Uso |
| --- | --- | --- |
| `--black` | `#000000` | Fondo principal, lienzos y superficies oscuras |
| `--panel` | `#000000` | Token de panel definido en la hoja global |
| `--ink` | `#f4f1ec` | Texto primario cálido |
| `--muted` | `#8e8b89` | Etiquetas secundarias, valores y controles inactivos |
| `--dim` | `#5c5958` | Tono de baja prioridad disponible |
| `--red` | `#ff3030` | Acento, navegación activa, controles seleccionados y divisores |
| `--acid` | `#ffffff` | Realce de hover y foco |
| `--line` | `rgba(255, 255, 255, 0.11)` | Separadores sutiles |
| `--line-strong` | `rgba(255, 255, 255, 0.2)` | Separadores destacados |

Otros tonos presentes en componentes: gris del wordmark `#dddddd`, borde inactivo de pestaña `#676767`, gris de destello `#707070`, texto conceptual `#b4b1ae` y fondo translúcido de telemetría `rgba(0, 0, 0, 0.82)`. Son valores de implementación, no tokens principales.

### Reglas de uso

- Mantener las superficies principales negras; no introducir tarjetas claras ni gradientes decorativos.
- Usar el rojo con intención. El rojo con texto negro identifica selección o estado expandido, no debe convertirse en un color de fondo general.
- Para texto secundario, bajar el contraste con gris; conservar legibles los valores de controles y la información esencial.
- La grilla técnica usa líneas blancas al `5.5%` de opacidad, cada `40px`.

## Tipografía

| Uso | Familia | Tamaños observados |
| --- | --- | --- |
| Interfaz, títulos y controles | `IBM Plex Mono`, `monospace` | Texto general `12px`; secciones `13px`; títulos `clamp(1.15rem, 1.5vw, 1.65rem)` |
| Wordmark ASCII | `Courier New`, `monospace` | `clamp(7px, 0.58vw, 10px)`; `8px` en móvil estrecho |
| Navegación numerada | `IBM Plex Mono`, `monospace` | `10px` escritorio; `9px` en móvil |
| Telemetría y notas compactas | `IBM Plex Mono`, `monospace` | `9px` |

- Pesos habituales: `500`; encabezados de sección y botones de acción: `700`.
- Usar cifras tabulares (`font-variant-numeric: tabular-nums`) para lecturas que cambian.
- La interfaz importa IBM Plex Mono desde Google Fonts; definir `monospace` como fallback.

## Geometría y composición

- Ancho máximo de aplicación: `1800px`; altura de escritorio: viewport (`100dvh`).
- Encabezado de escritorio: `94px` de alto, con `24px` de padding horizontal.
- Escritorio: área visual flexible a la izquierda y panel de controles a la derecha (`minmax(360px, 30vw)`).
- El área visual combina lienzo principal, vistas de proyección y texto conceptual.
- Panel: padding de `20px 24px 32px`, separación vertical de `12px` y scroll independiente.
- Espaciado de grilla: `40px`; divisores horizontales o verticales, sin tarjetas envolventes.
- `--radius: 14px` está definido como token, pero la mayoría de los paneles actuales son cuadrados. Reservar radios para controles pequeños y elementos circulares, no redondear toda la interfaz.

### Adaptación a pantallas

- Hasta `1080px`: el panel lateral pasa a `340px`.
- Hasta `820px`: composición de una columna; encabezado apilado y vistas con alturas mínimas de `420px` y `240px`.
- Hasta `560px`: pestañas centradas, navegación de `36px` y vistas de proyección apiladas.
- Mantener el scroll del documento habilitado en móvil; el panel puede conservar su scroll propio en escritorio.

## Componentes y estados

### Encabezado y navegación

- Wordmark ASCII en el lado izquierdo y navegación alineada al lado derecho.
- Cada shader usa una pestaña circular de `40 × 40px` (móvil: `36px`), borde gris fino y código `#001`, `#002`, etc.
- Estado inactivo: texto gris. Estado activo: fondo y borde rojos, código negro.
- Hover: destello corto blanco/negro; no usar el destello como estado persistente.

### Panel y acordeones

- Secciones `<details>` con títulos en mayúsculas, tracking amplio (`0.07em`) y un indicador `+`.
- Estado cerrado: panel transparente, texto claro y separadores mínimos.
- Estado abierto: bloque rojo con texto/controles negros. Conservar suficiente padding para que se lea como un estado temporal.
- Los campos separan etiqueta y valor; salidas numéricas en gris y alineadas.

### Controles

- `select`: alto mínimo `40px`, fondo rojo y texto negro.
- `range`: pista fina de `3px`; acento rojo, negro dentro del acordeón abierto.
- Selector de color: muestra compacta de `42 × 30px`.
- Acciones principales: botón rojo con texto negro, tipografía pequeña en negrita.
- Acciones secundarias (por ejemplo, elegir carpeta): fondo negro, texto y borde rojos.
- Zoom y controles de superficie: controles compactos, visualmente discretos; hover blanco y estado activo con fondo claro.

### Visualización, grilla y telemetría

- Lienzo negro y grilla ortogonal tenue como referencia espacial.
- Identidad de cada shader en rojo, arriba del lienzo, con código y nombre en mayúsculas.
- Telemetría anclada al lienzo: fondo negro translúcido, borde izquierdo rojo, etiquetas grises y valores claros.
- El movimiento del contenido gráfico es protagonista; la interfaz debe seguir quieta y legible.

## Interacción, accesibilidad y movimiento

- Foco de teclado visible: outline blanco de `2px` con separación de `3px`.
- No comunicar selección solo por color: mantener `aria-current`, `aria-pressed` y nombres accesibles.
- Mantener objetivos de interacción cómodos y sin tap highlight por defecto.
- Transiciones típicas: `160–180ms`; usar `ease` y evitar rebotes prolongados.
- Desactivar o reducir transiciones y animaciones con `prefers-reduced-motion: reduce`.
- No sacrificar contraste de texto pequeño por translucidez o por el fondo animado.

## Tokens CSS de referencia

```css
:root {
  color-scheme: dark;
  font-family: "IBM Plex Mono", monospace;
  --ink: #f4f1ec;
  --muted: #8e8b89;
  --dim: #5c5958;
  --red: #ff3030;
  --acid: #ffffff;
  --black: #000000;
  --panel: #000000;
  --line: rgba(255, 255, 255, 0.11);
  --line-strong: rgba(255, 255, 255, 0.2);
  --radius: 14px;
}
```

Al portar el sistema, toma estos tokens como base y conserva la jerarquía, los estados y las proporciones. Ajusta únicamente los puntos de quiebre si el nuevo producto requiere otra composición; evita añadir una segunda paleta o una tipografía decorativa sin una necesidad clara.

## Fuente de verdad

Los valores visuales activos están en [`preview/styles.css`](./preview/styles.css); los elementos comunes del encabezado están en las páginas HTML de `preview/`. Si esta guía y la implementación difieren, verificar el CSS antes de replicar valores.
