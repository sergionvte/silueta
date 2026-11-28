# Silueta

Web app para hacer fotos de perfil: recorta a la persona (o mascota, u objeto) y ponle fondo, marco, contorno y sombra.

- **Recorte automático en el navegador** con [@imgly/background-removal](https://github.com/imgly/background-removal-js) en un Web Worker: la foto no sale del dispositivo. Modelo rápido (~40 MB) o de calidad alta (~80 MB), que se descarga la primera vez y queda en caché. Las PNG que ya traen transparencia se usan tal cual.
- **Retoque a mano**: pincel para borrar o restaurar (tamaño y dureza, deshacer), suavizar el borde y contraer o expandir el recorte.
- **Fondo**: liso, lineal, radial, cónico, malla, 11 patrones, foto original desenfocada, tu propia imagen o transparente; 28 paletas, grano.
- **Marco**: 8 formas (círculo, squircle, redondeado, cuadrado, arco, hexágono, sello, orgánico), tamaño, cabeza que sobresale del marco, anillo liso, en degradado o arcoíris con separación, y color exterior.
- **Sujeto**: tamaño, giro, espejo, dos contornos tipo sticker, sombra, resplandor, B/N, duotono, brillo, contraste y saturación.
- 12 estilos rápidos con vista previa de tu propia foto, «Sorpréndeme», vista previa a tamaño de avatar y guía circular.
- Exporta PNG o JPG a 512, 1024 o 2048 px (en el móvil abre el menú de compartir).
- Español e inglés según el sistema.

Todo es HTML, CSS y JavaScript sin compilar. Código: `js/data.js` (catálogos y estilos), `js/compose.js` (dibujo), `js/cutout-worker.js` (recorte), `js/app.js` (interfaz), `js/i18n.js` (idiomas).

La librería de recorte se distribuye con licencia AGPL-3.0; su código y el de esta app son públicos.
