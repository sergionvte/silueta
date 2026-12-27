<p align="center"><img src="icon.svg" width="96" alt="Icono de Silueta"></p>

<h1 align="center">Silueta</h1>

<p align="center">Fotos de perfil con el fondo que quieras.</p>

<p align="center"><a href="https://sergionvte.github.io/silueta/"><b>Abrir Silueta</b></a> · <a href="README.md">English</a> · Español</p>

<p align="center"><img src="cover.webp" width="760" alt="Una silueta con contorno blanco sobre un fondo Bauhaus"></p>

Silueta es una web que recorta a una persona, mascota u objeto de una foto y le pone fondo, marco, contorno y sombra. **Tu foto nunca sale de tu dispositivo.** No hay que instalar nada. Está en inglés, con un botón para pasarla a español.

## Cómo se usa

1. Sube una foto. El fondo se quita solo.
2. Elige uno de los 17 estilos rápidos, que se ven con tu propia foto, o pulsa **Sorpréndeme**.
3. Ajusta lo que quieras y guárdala.

La primera vez descarga el modelo de recorte: unos 40 MB el rápido u 80 MB el de alta calidad. Después se queda en el navegador.

## Qué hace

| Sección | Opciones |
|---|---|
| **Foto** | Recorte automático con limpieza de bordes, pincel para borrar o recuperar, bordes más suaves, y contraer o ampliar el recorte |
| **Fondo** | Liso, 4 tipos de degradado, 23 diseños de arte y 8 mosaicos de [Tapiz](https://github.com/sergionvte/tapiz), 23 patrones, tu foto desenfocada, otra imagen o transparente. 29 paletas y grano |
| **Marco** | 8 formas, aro liso, degradado o arcoíris, y la opción de que la cabeza sobresalga |
| **Sujeto** | Tamaño, giro, espejo, dos contornos tipo pegatina, sombra, resplandor, blanco y negro, duotono, brillo, contraste y saturación |
| **Guardar** | PNG o JPG a 512, 1024 o 2048 px. En el móvil abre el menú de compartir |

La vista previa enseña también cómo queda a tamaño de avatar. Las imágenes que ya son transparentes se usan tal cual.

## Privacidad

La foto se procesa en tu navegador y no se sube a ningún sitio. Para funcionar, la página descarga la librería de recorte y su modelo, y las tipografías de Google Fonts. El estilo se recuerda en el navegador; la foto, no.

## Límites conocidos

- El primer recorte necesita conexión a internet.
- En teléfonos antiguos tarda más. El modelo rápido ayuda.
- El pelo fino, o un fondo parecido al sujeto, puede necesitar un retoque con el pincel.

## Desarrollo

HTML, CSS y JavaScript, sin compilación. Hay que servir la carpeta, porque usa Web Workers:

```bash
python3 -m http.server 8766
```

Después, abre <http://localhost:8766>.

| Archivo | Qué hace |
|---|---|
| `js/data.js` | Catálogos, valores por defecto y estilos rápidos |
| `js/cutout-worker.js` | Recorte, fuera del hilo principal |
| `js/compose.js` | Limpieza de bordes y dibujo |
| `js/art-worker.js`, `js/tapiz/` | Fondos de arte, con una copia del dibujo de Tapiz |
| `js/app.js` | Interfaz, pincel y exportación |
| `js/i18n.js` | Español e inglés |

Al cambiar un archivo JS o CSS, sube el número `?v=` en `index.html`; los workers tienen el suyo en `js/app.js` y `js/art-worker.js`. Cada subida a `main` se publica con GitHub Pages.

## Créditos y licencia

El recorte usa [@imgly/background-removal](https://github.com/imgly/background-removal-js), con licencia AGPL-3.0. Su código y el de esta web son públicos. Todavía no se ha elegido una licencia para el código propio de Silueta.

---

Una de [mis herramientas](https://github.com/sergionvte/tools/blob/main/README.es.md).
