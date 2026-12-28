# Asmoday Chibi — Busto, visor 60 Hz

Visor **independiente** y sin conexión. No sustituye la cadencia del formato nativo de mascotas de ChatGPT. La skin de Dot conserva los fotogramas y los estados admitidos por su reproductor; este visor es una animación separada.

## Usar

1. Extrae todos los archivos y conserva todos los archivos `assets-data-XX.js` junto al HTML.
2. Abre `index.html` en Edge, Chrome o un navegador compatible con WebGL 2.
3. Elige Reposo, Saludar, Alegría, En espera, Pensando, Revisando, Preocupada, Desplazar izquierda/derecha o Mirada. En Mirada, mueve el puntero alrededor del personaje para elegir una dirección intermedia entre las 16 poses.
4. Demo reproduce los estados con sus ritmos propios. No usa cámara, micrófono, internet, ni bibliotecas remotas.

El visor usa `requestAnimationFrame`, con ritmo objetivo de 60 Hz en una pantalla de 60 Hz. La tasa real depende del equipo, navegador, GPU y pantalla. El visor muestra la tasa observada y puede reducir internamente la resolución para proteger la fluidez en equipos lentos. El MP4 se genera con exactamente 60 instantes de animación por segundo.

## Qué cambia de verdad

- 57 poses artísticas originales en los nueve estados y 16 direcciones de mirada; se conserva la identidad del busto.
- Los fotogramas intermedios se calculan a partir de campos de desplazamiento bidireccionales estimados desde poses reales. El render interpola en el GPU con muestreo de texturas y tratamiento de alfa premultiplicado. No consiste en replicar cada fotograma del atlas a 60 FPS.
- El parpadeo usa los estados artísticos de ojos abiertos, semicerrados y cerrados; además, la respiración, la cola de caballo y puntas del cabello tienen movimiento continuo de pequeña amplitud con desfase temporal.
- Todo se deriva de píxeles del arte original. No es Live2D Cubism, no es un modelo tridimensional y no promete seguimiento facial o sincronización labial con audio. Pueden apreciarse pequeñas transiciones de textura entre poses dibujadas distintas.

## Archivos

- `index.html`, `motion.js`: visor y motor WebGL.
- `assets.js` y `manifest.json`: secuencias, campos, huellas SHA-256 y origen de las texturas.
- `assets-data-XX.js`: poses PNG y campos de movimiento originales, empaquetados como datos para abrir sin servidor; cada fragmento es menor de 2 MB.
- `integrity.json`: huellas SHA-256 de las texturas PNG empaquetadas.
- `tools/build_assets.py` y `tools/source_resolution.py`: generan las texturas del visor a partir del atlas final aprobado (y, opcionalmente, tiras originales transparentes de mayor resolución con correspondencia comprobada).
- `tools/test_ui.cjs`, `tools/render_demo.cjs`: prueba local de navegador y render de video con un cálculo independiente por fotograma.

Los scripts de reconstrucción son opcionales y se incluyen en el kit de desarrollo por separado; para usar esta carpeta no hace falta instalarlos ni ejecutar un servidor.

## Reconstruir el visor (opcional)

Entorno de desarrollo: Python 3.12 con NumPy, SciPy y Pillow. Node.js, Playwright, Chromium y FFmpeg para la captura. No se requieren secretos ni autenticación.

```sh
python -m pip install numpy scipy pillow
python tools/build_assets.py --atlas ruta/al/atlas-final.png --decoded ruta/a/las/tiras-originales --assets assets
npm install --no-save playwright
npx playwright install chromium
CHROMIUM=/ruta/a/chromium node tools/test_ui.cjs
CHROMIUM=/ruta/a/chromium node tools/render_demo.cjs Asmoday_Chibi_Busto_60fps.mp4
```

El atlas nativo no lo modifica el visor. Conserve intacta la versión anterior de cuerpo completo.
