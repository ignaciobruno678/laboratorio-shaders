# Caracteres WebGL

Port web de `caracteres.tox` para navegadores con WebGL2.

## Ejecutar

Serví la carpeta `dist` con cualquier servidor HTTP estático. Por ejemplo:

```powershell
node server.mjs
```

La página incluye una fuente generativa para probar el efecto sin los videos originales. Podés cargar o arrastrar un video local; el archivo se procesa en el navegador y no se sube a ningún servidor.

## Correspondencia con TouchDesigner

- `Movie File In TOP` + `Switch TOP`: selector de archivo local / muestra generativa.
- `Fit TOP`: escenario cuadrado adaptable.
- `GLSL TOP`: shader WebGL2 con la misma fuente bitmap 5×7 y los diez glifos originales.
- `Bloom COMP`: extracción de emisión con soft knee, pirámide Dual Kawase a 1/4 y 1/8 de resolución, reconstrucción tent y mezcla post FX en modo pantalla. El halo queda continuo mientras los glifos permanecen nítidos.
- `HSV Adjust TOP` + `Level TOP`: tono, saturación, brillo y contraste en el pase final.

Los videos referenciados por el TOX estaban fuera del componente y no forman parte del archivo exportado.
