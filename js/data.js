"use strict";
// Catalogues: palettes (shared with Tapiz), backgrounds, patterns, shapes and quick styles.
const PALETTES = [
  ["costa", "Costa", ["#14233f", "#29385f", "#e8632c", "#f49560", "#f5d3b1", "#dab284", "#93b1cc", "#6096c2", "#115e9b", "#023060"]],
  ["atardecer", "Atardecer", ["#10232f", "#1e3c44", "#365f62", "#d6ae7f", "#d6843a", "#c9642a", "#b33a1a", "#7a1e0d"]],
  ["retro", "Retro", ["#264653", "#2a9d8f", "#8ab17d", "#e9c46a", "#f4a261", "#e76f51"]],
  ["oceano", "Océano", ["#04192b", "#0b3352", "#145a80", "#2a8aaa", "#6fc2c9", "#c9e8df", "#f4efdc"]],
  ["bosque", "Bosque", ["#0f2018", "#1f3b2b", "#3d6347", "#8aa66f", "#d8d3a1", "#e9b770", "#c8743a"]],
  ["lavanda", "Lavanda", ["#1b1533", "#2e2557", "#51438a", "#8a7cc7", "#c7b9ec", "#f0c9d6", "#e58fa6"]],
  ["neon", "Neón", ["#0d0221", "#261447", "#541388", "#d90368", "#f75c03", "#f1c40f"]],
  ["menta", "Menta", ["#0b2b26", "#163832", "#235347", "#8eb69b", "#daf1de", "#f6fbf4"]],
  ["arena", "Arena", ["#3b2f2f", "#6b4f3f", "#a47551", "#d0b49f", "#e4d4c8", "#f6efe8"]],
  ["bauhaus", "Bauhaus", ["#f1e9da", "#1f1f1f", "#2b4c7e", "#e9c46a", "#e85d3a"]],
  ["aurora", "Aurora", ["#0b1026", "#1b2a4a", "#1f5f6b", "#2fa38a", "#7be0a8", "#d4f5c9"]],
  ["sorbete", "Sorbete", ["#2d2a4a", "#6c5b9e", "#c9a7eb", "#ffb3c6", "#ffd6a5", "#fdffb6"]],
  ["mediterraneo", "Mediterráneo", ["#0a2540", "#124e78", "#1f8fb5", "#f2e8cf", "#f4a259", "#bc4b51"]],
  ["miel", "Miel", ["#2b1d0e", "#5c3a12", "#a8641c", "#e09f3e", "#f3c969", "#fff1cf"]],
  ["granada", "Granada", ["#1a0a12", "#3d0f22", "#7a1b3a", "#c0394f", "#f28c7d", "#fcd5c9"]],
  ["tropical", "Tropical", ["#062925", "#044a42", "#3a9188", "#b8e1dd", "#f9e0ae", "#fc8b5e", "#ea5455"]],
  ["grafito", "Grafito", ["#111418", "#232a31", "#3a4652", "#6b7a87", "#aab6bf", "#e3e8ec"]],
  ["brisa", "Brisa", ["#0f172a", "#1e3a8a", "#3b82f6", "#22d3ee", "#a7f3d0", "#f0fdfa"]],
  ["melocoton", "Melocotón", ["#2a1a2e", "#7a2e4f", "#ff6f61", "#ff9a8b", "#ffc3a0", "#ffe5d9"]],
  ["ultravioleta", "Ultravioleta", ["#10002b", "#3c096c", "#7b2cbf", "#c77dff", "#ff6ad5", "#ffd6ff"]],
  ["citrico", "Cítrico", ["#14213d", "#1d4e5f", "#2a9d8f", "#b5e48c", "#ffd60a", "#ff9f1c"]],
  ["nordico", "Nórdico", ["#2e3440", "#3b4252", "#5e81ac", "#88c0d0", "#a3be8c", "#eceff4"]],
  ["vino", "Vino", ["#1b0a10", "#4a0e23", "#8c1c3a", "#d1495b", "#edae49", "#f9e0b7"]],
  ["lima", "Lima", ["#0b1d13", "#1b4332", "#2d6a4f", "#52b788", "#b7e4c7", "#f7fee7"]],
  ["cereza", "Cereza", ["#22031f", "#5c0b3a", "#b31a4c", "#ff4d6d", "#ffb3c1", "#fff0f3"]],
  ["arcilla", "Arcilla", ["#2f1e1a", "#6d3b2a", "#b5651d", "#d9a066", "#efd3b5", "#f8efe6"]],
  ["hielo", "Hielo", ["#0a1128", "#1c3d5a", "#3e7cb1", "#81a4cd", "#dbe4ee", "#ffffff"]],
  ["vaporwave", "Vaporwave", ["#1a1040", "#3d2c8d", "#916bbf", "#ff71ce", "#01cdfe", "#fffb96"]],
  ["selva", "Selva", ["#081c15", "#1b4332", "#40916c", "#e9c46a", "#e76f51", "#9d0208"]],
];

const BG_TYPES = [
  ["solid", "Liso"], ["linear", "Lineal"], ["radial", "Radial"], ["conic", "Cónico"], ["mesh", "Malla"],
  ["art", "Arte"], ["pattern", "Patrón"], ["tiles", "Mosaico"], ["photo", "Foto desenfocada"], ["image", "Tu imagen"], ["none", "Transparente"],
];
const PATTERNS = [
  ["dots", "Lunares"], ["halftone", "Trama"], ["stripes", "Rayas"], ["grid", "Cuadrícula"], ["checker", "Damero"],
  ["rays", "Rayos"], ["rings", "Ondas"], ["waves", "Olas"], ["zigzag", "Zigzag"], ["plus", "Cruces"], ["confetti", "Confeti"],
  // from Tapiz
  ["panal", "Panal"], ["rombos", "Rombos"], ["placa", "Chapa"], ["triangulos", "Triángulos"], ["escamas", "Escamas"],
  ["ladrillo", "Ladrillo"], ["fibra", "Fibra"], ["hexagonos", "Hexágonos"], ["destellos", "Destellos"],
  ["laberinto", "Laberinto"], ["meandro", "Meandro"], ["terrazo", "Terrazo"],
];
const TAPIZ_PATTERNS = new Set(["panal", "rombos", "placa", "triangulos", "escamas", "ladrillo", "fibra", "hexagonos", "destellos", "laberinto", "meandro", "terrazo"]);
// Tapiz's gradient and abstract designs, rendered by Tapiz's own code in js/art-worker.js.
const ART = [
  ["seda", "Seda"], ["malla", "Malla"], ["aurora", "Aurora"], ["orbes", "Orbes"], ["granulado", "Granulado"], ["halo", "Halo"],
  ["holografico", "Holográfico"], ["mercurio", "Mercurio"], ["campos", "Campos"], ["capas", "Capas"], ["lineal", "Lineal"],
  ["alba", "Alba"], ["haz", "Haz"], ["eco", "Eco"], ["filo", "Filo"], ["puntos", "Puntos"],
  ["liquido", "Líquido"], ["papel", "Papel"], ["memphis", "Memphis"], ["topografia", "Topográfico"], ["curvas", "Curvas"],
  ["textil", "Textil"], ["pinceladas", "Pinceladas"],
];
const ART_ABSTRACT = new Set(["liquido", "papel", "memphis", "topografia", "curvas", "textil", "pinceladas"]);
// Tapiz "Material" designs, drawn by drawTiles().
const TILES = [
  ["truchet", "Truchet"], ["bauhaus", "Bauhaus"], ["pastillas", "Pastillas"], ["bloques", "Bloques"],
  ["dianas", "Dianas"], ["tejido", "Tejido"], ["colcha", "Colcha"], ["abanicos", "Abanicos"],
];
const SHAPE_LIST = [
  ["circle", "Círculo"], ["squircle", "Squircle"], ["rounded", "Redondeado"], ["square", "Cuadrado"],
  ["arch", "Arco"], ["hexagon", "Hexágono"], ["scallop", "Sello"], ["blob", "Orgánico"],
];

// Everything the user can tweak. Keys match the data-k attributes in index.html.
const DEFAULTS = {
  cutMode: "auto", model: "isnet_quint8", cleanEdges: true, feather: 3, choke: 0,
  bgType: "solid", c1: "#f2a65a", c2: "#e8632c", c3: "#2a9d8f", use3: false, angle: 135,
  pattern: "dots", art: "seda", artScale: 22, tile: "truchet", tiles: 5, inks: ["#e85d3a", "#2b4c7e", "#e9c46a", "#1f1f1f"], patScale: 9, patWeight: 40, patAlpha: 35, bgBlur: 50, bgDim: 0, grain: 0, seed: 7,
  shape: "circle", frame: 100, popout: false, outside: "clear", outsideColor: "#ffffff",
  ringW: 0, ringStyle: "solid", ring1: "#ffffff", ring2: "#c4410f", gapW: 0, gapColor: "#ffffff", gapClear: false,
  scale: 100, x: 0.5, y: 0.5, rot: 0, flip: false,
  outlineW: 0, outlineColor: "#ffffff", outline2W: 0, outline2Color: "#1d1d1f",
  shadow: 25, shadowY: 12, shadowColor: "#000000", glow: 0, glowColor: "#7df9ff",
  tone: "color", duo1: "#1b1340", duo2: "#ff7eb6", bright: 100, contrast: 100, sat: 100,
  exportSize: "1024", fmt: "png",
};
// Keys a quick style or "Surprise me" may change (not the photo, its position, the cut-out or the export).
const STYLE_KEYS = Object.keys(DEFAULTS).filter((k) =>
  !["cutMode", "model", "cleanEdges", "feather", "choke", "scale", "x", "y", "rot", "flip", "exportSize", "fmt"].includes(k));

const PRESETS = [
  ["clasico", "Clásico", { bgType: "solid", c1: "#f2a65a" }],
  ["sticker", "Sticker", { bgType: "pattern", pattern: "dots", c1: "#ffd6a5", c2: "#ff6f61", patAlpha: 45, outlineW: 22, shadow: 35, shadowY: 10 }],
  ["pop", "Pop", { bgType: "linear", c1: "#ff4d6d", c2: "#ffb3c1", angle: 160, frame: 84, popout: true, outlineW: 8, shadow: 30, shape: "circle" }],
  ["neon", "Neón", { bgType: "radial", c1: "#2b1055", c2: "#07020f", outlineW: 5, outlineColor: "#7df9ff", glow: 70, glowColor: "#00e5ff", shadow: 0, tone: "color", sat: 120 }],
  ["duotono", "Duotono", { bgType: "solid", c1: "#ffb3c6", tone: "duo", duo1: "#2d0a4e", duo2: "#ffd6e7", contrast: 115, shadow: 0 }],
  ["retrato", "Retrato", { bgType: "photo", bgBlur: 65, bgDim: 10, shadow: 30, shadowY: 8 }],
  ["historia", "Historia", { bgType: "solid", c1: "#fafafa", ringW: 46, ringStyle: "rainbow", gapW: 22, gapColor: "#ffffff", shadow: 15 }],
  ["rayos", "Rayos", { bgType: "pattern", pattern: "rays", c1: "#ffb703", c2: "#fb8500", patAlpha: 70, shape: "scallop", outlineW: 14, shadow: 30 }],
  ["aurora", "Aurora", { bgType: "mesh", c1: "#1b2a4a", c2: "#2fa38a", c3: "#d4f5c9", use3: true, shape: "squircle", grain: 25, shadow: 30 }],
  ["trama", "Trama", { bgType: "pattern", pattern: "halftone", c1: "#f1e9da", c2: "#1f1f1f", patAlpha: 85, tone: "gray", contrast: 125, outlineW: 10, shadow: 0 }],
  ["arco", "Arco", { bgType: "conic", c1: "#264653", c2: "#e9c46a", c3: "#e76f51", use3: true, shape: "arch", frame: 92, shadow: 35 }],
  ["truchet", "Truchet", { bgType: "tiles", tile: "truchet", tiles: 6, c1: "#f1e9da", inks: ["#e85d3a", "#2b4c7e", "#e9c46a", "#1f1f1f"], shape: "rounded", outlineW: 12, shadow: 30 }],
  ["bauhaus", "Bauhaus", { bgType: "tiles", tile: "bauhaus", tiles: 4, c1: "#f1e9da", inks: ["#e9c46a", "#2b4c7e", "#e85d3a", "#1f1f1f"], shape: "circle", outlineW: 14, shadow: 35 }],
  ["seda", "Seda", { bgType: "art", art: "seda", c1: "#2e1d19", inks: ["#6d3b2a", "#b5651d", "#d9a066", "#efd3b5"], outlineW: 10, shadow: 35 }],
  ["holo", "Holo", { bgType: "art", art: "holografico", c1: "#f6f1ff", inks: ["#b8c0ff", "#ffc8dd", "#bde0fe", "#caffbf", "#fdffb6"], shape: "squircle", shadow: 25 }],
  ["orbes", "Orbes", { bgType: "art", art: "orbes", c1: "#0b1026", inks: ["#2fa38a", "#7be0a8", "#9296ff", "#ff6ad5"], shadow: 30, glow: 30, glowColor: "#7be0a8" }],
  ["bn", "B/N", { bgType: "radial", c1: "#5b5f66", c2: "#1d1f22", tone: "gray", contrast: 120, shadow: 45, shadowY: 16, grain: 30 }],
];
