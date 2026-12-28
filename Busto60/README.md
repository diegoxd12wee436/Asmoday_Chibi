# Asmoday Chibi · Busto 60 FPS

Versión superior (busto, sin piernas) de Asmoday Chibi: cabello marfil, pupilas doradas en rombo, capa granate y negra con armadura blanca y detalles dorados. La versión previa de cuerpo completo queda conservada en el repositorio.

## Abrir y jugar sin conexión

Descarga esta carpeta completa, abre [viewer/index.html](viewer/index.html) localmente en Edge o Chrome (WebGL 2). No hace falta servidor, internet ni cuenta. Los 11 fragmentos de texturas tienen que permanecer junto al HTML.

- Reposo: respiración suave, parpadeo, cabello con leve desfase.
- Saludo, salto, espera, trabajo, revisión y preocupación.
- Desplazamiento lateral izquierdo y derecho con gestos.
- 16 posiciones de mirada, con interpolación continua si mueves el puntero.
- Demo reúne los estados.

El visor calcula cuadros intermedios con flujos bidireccionales entre poses dibujadas y movimiento continuo local. Objetivo 60 Hz mediante `requestAnimationFrame`, sujeto a GPU, equipo, pantalla y navegador. No es Cubism ni captura facial.

## Dos reproducciones diferentes

- [Video del visor independiente a 60 FPS](demo/Asmoday_Chibi_Busto_60fps.mp4): 1367 cuadros decodificados únicos, 22.783 segundos, 60 cuadros por segundo, sin audio.
- [Movimiento nativo Dot](demo/Asmoday_Chibi_Busto_Movimiento_Dot.mp4): prueba directa de las celdas originales. Dot utiliza el ritmo nativo de mascotas, que no se cambia a 60 FPS con este PNG.
- [Atlas v2 transparente para la skin nativa](art/Asmoday_Chibi_Busto_v2.png): 1536×2288, celdas 192×208, 9 estados (57 poses), 16 posiciones de mirada y una pose neutral.
- [Seis gestos reales del atlas](demo/Asmoday_Chibi_Busto_Seis_Gestos.png) y [lámina de 16 miradas](demo/Asmoday_Chibi_Busto_Miradas.png).

## Fuentes y verificación

El PNG de base está en `art/`; las 11 tiras transparentes de las que se derivaron las texturas están en `source-strips/`. La carpeta `viewer/` contiene el motor, todas sus texturas autónomas y scripts opcionales de reconstrucción. Verifica la integridad del paquete con `node viewer/verify_pack.cjs` ejecutado según las instrucciones de su README. Todos los datos se usan localmente.

La validación nativa oficial del atlas fue satisfactoria. Tres revisiones independientes a ciegas validaron las direcciones. En la prueba de navegador cloud hubo 152 callbacks en 2.5166 segundos (~60 Hz), p95 16.8 ms, 0 errores JavaScript y 0 solicitudes de red. Esto no significa una garantía de 60 FPS en cualquier computadora. Algunas miradas diagonales son sutiles y los límites entre las dos tiras de miradas presentan una pequeña diferencia de silueta revisada; los informes íntegros están en `qa/`.

SHA256 atlas: `06a4e2147742bc081406129d1d137c28a1a44dd32cfb7c12a1778dcb41636599`

SHA256 video 60 FPS: `3fab4825568dad2f244e22685324256c9b850e7b65455443c24d8011bb1a6219`
