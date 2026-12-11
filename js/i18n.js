"use strict";
// ---------- language ----------
// English by default; the header button switches to Spanish (remembered in this browser).
const LANG = (() => {
  try { if (localStorage.getItem("silueta-lang") === "es") return "es"; } catch (e) {}
  return "en";
})();
document.documentElement.lang = LANG;
const EN = LANG === "en";

// UI strings used from JS. Each entry is [es, en]; functions take arguments.
const STR = {
  loadingLib: ["Preparando el recorte…", "Getting the cut-out ready…"],
  downloading: [(p) => `Descargando modelo… ${p}%`, (p) => `Downloading model… ${p}%`],
  cutting: [(s) => `Recortando… ${s} s`, (s) => `Cutting out… ${s} s`],
  cleaning: ["Limpiando bordes…", "Cleaning up the edges…"],
  cutDone: ["Fondo quitado. Arrastra para colocar y retoca si hace falta.", "Background removed. Drag to place it and touch up if needed."],
  cutAlpha: ["La imagen ya era transparente: se usa tal cual.", "The image was already transparent: using it as is."],
  cutFail: ["No se pudo quitar el fondo (¿sin conexión la primera vez?). Se usa la foto entera.", "Couldn't remove the background (offline the first time?). Using the whole photo."],
  readFail: ["No se pudo abrir esa imagen. Prueba con JPG, PNG o WebP.", "Couldn't open that image. Try JPG, PNG or WebP."],
  noSubject: ["No se encontró a nadie en la foto: se usa entera. Puedes retocar a mano.", "No subject found: using the whole photo. You can touch it up by hand."],
  placeholder: ["Sube una foto para empezar. Mientras, puedes ir diseñando el fondo.", "Upload a photo to start. Meanwhile you can design the background."],
  retouchOn: ["Pinta sobre la foto para borrar o recuperar zonas. Lo atenuado es lo que está quitado.", "Paint over the photo to erase or bring back areas. The faded parts are removed."],
  presetApplied: [(n) => `Estilo «${n}» aplicado.`, (n) => `“${n}” style applied.`],
  generating: [(n) => `Generando ${n} × ${n} px…`, (n) => `Generating ${n} × ${n} px…`],
  shared: ["Listo. Elige «Guardar imagen» para llevarla a Fotos.", "Done. Choose “Save Image” to add it to Photos."],
  cancelled: ["Cancelado.", "Cancelled."],
  downloaded: [(f) => `Descargado: ${f}`, (f) => `Downloaded: ${f}`],
  failed: ["No se pudo generar la imagen. Prueba con un tamaño menor.", "Couldn't generate the image. Try a smaller size."],
  sheetReady: ["Imagen lista: guárdala desde la vista ampliada.", "Image ready: save it from the enlarged view."],
  save: [(f) => `Guardar ${f}`, (f) => `Save ${f}`],
  bgFile: ["Imagen cargada.", "Image loaded."],
  base: ["Fondo", "Background"],
  patColor: ["Patrón", "Pattern"],
  color1: ["Color 1", "Colour 1"],
  ink: [(i) => `Color ${i} del mosaico`, (i) => `Tile colour ${i}`],
  color2: ["Color 2", "Colour 2"],
  maskReset: ["Recorte automático restaurado.", "Automatic cut-out restored."],
  hintMove: ["Arrastra para mover · rueda o pellizco para acercar", "Drag to move · scroll or pinch to zoom"],
  hintBrush: ["Pinta para borrar o restaurar · rueda o pellizco para acercar", "Paint to erase or restore · scroll or pinch to zoom"],
};
const t = (key, ...args) => { const v = STR[key][EN ? 1 : 0]; return typeof v === "function" ? v(...args) : v; };

// English names for catalogue entries, by id (Spanish names live in data.js).
const NAMES_EN = {
  // backgrounds
  solid: "Solid", linear: "Linear", radial: "Radial", conic: "Conic", mesh: "Mesh", pattern: "Pattern",
  photo: "Blurred photo", image: "Your image", none: "Transparent",
  // patterns
  dots: "Polka dots", halftone: "Halftone", stripes: "Stripes", grid: "Grid", checker: "Checker", rays: "Rays",
  rings: "Rings", waves: "Waves", zigzag: "Zigzag", plus: "Crosses", confetti: "Confetti",
  tiles: "Tiles", art: "Art",
  seda: "Silk", malla: "Mesh", orbes: "Orbs", granulado: "Grainy", halo: "Halo", holografico: "Holographic", mercurio: "Liquid metal",
  campos: "Colour fields", capas: "Layers", lineal: "Linear", alba: "Dawn", haz: "Beam", eco: "Echo", filo: "Edge", puntos: "Points",
  liquido: "Liquid", papel: "Paper", memphis: "Memphis", topografia: "Topographic", curvas: "Contours", textil: "Textile", pinceladas: "Brushstrokes",
  holo: "Holo",
  panal: "Honeycomb", rombos: "Diamonds", placa: "Tread plate", triangulos: "Triangles", escamas: "Scales",
  ladrillo: "Brick", fibra: "Fibre", hexagonos: "Hexagons", destellos: "Sparkles", laberinto: "Maze", meandro: "Meander", terrazo: "Terrazzo",
  // Tapiz tiles
  truchet: "Truchet", pastillas: "Pills", bloques: "Blocks", dianas: "Targets", tejido: "Weave", colcha: "Quilt", abanicos: "Fans",
  // shapes
  circle: "Circle", squircle: "Squircle", rounded: "Rounded", square: "Square", arch: "Arch", hexagon: "Hexagon",
  scallop: "Badge", blob: "Organic",
  // quick styles
  clasico: "Classic", sticker: "Sticker", pop: "Pop", neon: "Neon", duotono: "Duotone", retrato: "Portrait",
  historia: "Story", rayos: "Sunburst", trama: "Halftone", arco: "Arch", bn: "B&W",
  // palettes
  costa: "Coast", atardecer: "Sunset", retro: "Retro", oceano: "Ocean", bosque: "Forest", lavanda: "Lavender",
  menta: "Mint", arena: "Sand", bauhaus: "Bauhaus", aurora: "Aurora", sorbete: "Sorbet", mediterraneo: "Mediterranean",
  miel: "Honey", granada: "Pomegranate", tropical: "Tropical", grafito: "Graphite", brisa: "Breeze", melocoton: "Peach",
  ultravioleta: "Ultraviolet", citrico: "Citrus", nordico: "Nordic", vino: "Wine", lima: "Lime", cereza: "Cherry",
  arcilla: "Clay", hielo: "Ice", vaporwave: "Vaporwave", selva: "Jungle",
};
const tn = (id, es) => (EN && NAMES_EN[id]) || es;

// Static page text: Spanish source → English.
const PAGE_EN = {
  "Crea fotos de perfil: recorta a la persona automáticamente y ponle fondo, marco, contorno y sombra. Todo en tu navegador.":
    "Make profile pictures: cut out the subject automatically and add a background, frame, outline and shadow. All in your browser.",
  "Fotos de perfil: recorta a la persona y ponle fondo, marco, contorno y sombra. La foto no sale de tu dispositivo.":
    "Profile pictures: cut out the subject and add a background, frame, outline and shadow. Your photo never leaves your device.",
  "Elegir foto": "Choose photo", "Retocar recorte": "Touch up cut-out", "Guía circular": "Circle guide", "Deshacer": "Undo",
  "Encajar": "Fit", "Borrar": "Erase", "Restaurar": "Restore", "Pincel": "Brush", "Dureza": "Hardness", "Listo": "Done",
  "Suelta aquí una foto, pégala o elige una de tu dispositivo": "Drop a photo here, paste it or choose one from your device",
  "Funciona mejor con retratos de una persona, una mascota o un objeto.": "Works best with portraits of one person, a pet or an object.",
  "Arrastra para mover · rueda o pellizco para acercar": "Drag to move · scroll or pinch to zoom",
  "Foto": "Photo", "Fondo": "Background", "Marco": "Frame", "Sujeto": "Subject", "Exportar": "Export",
  "Estilos rápidos": "Quick styles",
  "Cambian fondo, marco y efectos; tu foto y su posición se quedan.": "They change background, frame and effects; your photo and its position stay.",
  "Recorte": "Cut-out", "Quitar fondo": "Remove background", "Foto entera": "Whole photo",
  "Calidad alta": "High quality", "Rápido": "Fast",
  "La primera vez se descarga el modelo de recorte (unos 40 MB; 80 MB en calidad alta) y después queda en caché. Recortar tarda unos segundos.":
    "The first time, the cut-out model is downloaded (about 40 MB; 80 MB for high quality) and then cached. Cutting out takes a few seconds.",
  "Borde del recorte": "Cut-out edge", "Suavizar": "Soften", "Contraer · expandir": "Shrink · grow",
  "Retocar a mano": "Touch up by hand",
  "Limpiar bordes: quita el halo del fondo original": "Clean edges: removes the halo from the original background", "Volver al recorte automático": "Back to automatic cut-out",
  "Patrón": "Pattern", "Tamaño": "Size", "Grosor": "Weight", "Intensidad": "Intensity", "Colores": "Colours",
  "Color 2": "Colour 2", "Color 3": "Colour 3", "Usar color 3": "Use colour 3", "Ángulo": "Angle",
  "Pulsa otra vez una paleta para probar otra combinación de sus colores.": "Tap a palette again to try another mix of its colours.",
  "Tu imagen": "Your image", "Añadir color": "Add colour", "Quitar color": "Remove colour",
  "Mosaico": "Tiles", "Arte": "Art", "Escala": "Scale",
  "Diseños de": "Designs from", ". Un fondo claro los vuelve pastel; uno oscuro, luminosos.": ". A light background makes them pastel; a dark one, luminous.",
  "Hasta 8 colores para el diseño, además del «Fondo». Al pulsar una paleta, sus colores pasan aquí.": "Up to 8 colours for the design, besides the “Background”. Tapping a palette loads its colours here.", "Piezas por lado": "Tiles per side",
  "Elegir imagen de fondo": "Choose background image", "Acabado": "Finish",
  "Desenfoque": "Blur", "Oscurecer": "Darken", "Grano": "Grain", "Nueva variación": "New variation",
  "Forma": "Shape", "Tamaño del marco": "Frame size", "Que la cabeza sobresalga del marco": "Let the head pop out of the frame",
  "Anillo": "Ring", "Liso": "Solid", "Degradado": "Gradient", "Arcoíris": "Rainbow", "Color": "Colour",
  "Separación": "Gap", "Color de la separación": "Gap colour", "Transparente": "Transparent",
  "Fuera de la forma": "Outside the shape", "Color exterior": "Outside colour",
  "Posición": "Position", "Giro": "Rotation", "Espejo": "Mirror", "Centrar": "Centre",
  "Contorno": "Outline", "Segundo contorno": "Second outline", "Sombra y brillo": "Shadow and glow", "Sombra": "Shadow",
  "Distancia": "Distance", "Color de la sombra": "Shadow colour", "Resplandor": "Glow", "Color del resplandor": "Glow colour",
  "B/N": "B&W", "Duotono": "Duotone", "Sombras": "Shadows", "Luces": "Highlights", "Brillo": "Brightness",
  "Contraste": "Contrast", "Saturación": "Saturation", "Restablecer color": "Reset colour",
  "Archivo": "File", "Formato": "Format",
  "JPG no admite transparencia: lo transparente se rellena con el color exterior.": "JPG has no transparency: transparent areas are filled with the outside colour.",
  "Así se verá": "How it will look", "Tu nombre": "Your name", "@usuario · hace 2 min": "@username · 2 min ago",
  "Guardar PNG": "Save PNG", "Variar": "Vary", "Sorpréndeme": "Surprise me", "Cerrar": "Close",
  "El recorte usa": "The cut-out uses", "(AGPL-3.0) y se ejecuta en tu navegador.": "(AGPL-3.0) and runs in your browser.", "Código": "Code",
  "Mantén pulsada la imagen y elige «Guardar en Fotos» (o clic derecho › Guardar imagen).":
    "Press and hold the image and choose “Save to Photos” (or right-click › Save Image).",
  // attributes
  "Vista previa": "Preview", "Vista previa de la foto de perfil": "Profile picture preview", "Secciones": "Sections",
  "Calidad del recorte": "Cut-out quality", "Estilo del anillo": "Ring style", "Tono": "Tone",
  "Nueva variación del fondo": "New background variation", "Combinación aleatoria": "Random combination",
  "Foto de perfil generada": "Generated profile picture",
};
function translatePage() {
  const btn = document.getElementById("lang");
  if (btn) {
    btn.textContent = EN ? "Español" : "English";
    btn.setAttribute("aria-label", EN ? "Cambiar a español" : "Switch to English");
    btn.addEventListener("click", () => {
      try { localStorage.setItem("silueta-lang", EN ? "es" : "en"); } catch (e) {}
      location.reload();
    });
  }
  if (!EN) return;
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n; (n = walk.nextNode());) {
    const k = n.nodeValue.trim();
    if (k && PAGE_EN[k]) n.nodeValue = n.nodeValue.replace(k, PAGE_EN[k]);
  }
  document.querySelectorAll("[aria-label],[title],[alt]").forEach((el) => {
    for (const a of ["aria-label", "title", "alt"]) { const v = el.getAttribute(a); if (v && PAGE_EN[v]) el.setAttribute(a, PAGE_EN[v]); }
  });
  const d = document.querySelector('meta[name="description"]');
  if (d && PAGE_EN[d.content]) d.content = PAGE_EN[d.content];
}
