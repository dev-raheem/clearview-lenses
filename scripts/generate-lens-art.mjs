// Generates the default storefront artwork (lens renders) into public/images.
// Run: node scripts/generate-lens-art.mjs
// Admins can replace any of these from the dashboard with real photography.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const OUT = join(process.cwd(), "public", "images");
mkdirSync(OUT, { recursive: true });

const palettes = {
  dark: { bg1: "#232323", bg2: "#0b0b0b", floor: "#000000", ring: "#D8B45A", ringOpacity: 0.55, glass: "#ffffff" },
  light: { bg1: "#ffffff", bg2: "#ECE7DA", floor: "#7a6a45", ring: "#B8943E", ringOpacity: 0.5, glass: "#ffffff" },
  cream: { bg1: "#FBF9F4", bg2: "#E9E3D3", floor: "#6b5a35", ring: "#B8943E", ringOpacity: 0.45, glass: "#ffffff" },
};

// Coating reflections (the coloured sheen you see on AR-coated lenses)
const coatings = {
  ar: ["#7fd6a6", "#9b8cff"],
  blue: ["#5aa9ff", "#7b5cff"],
  premium: ["#f0d58a", "#7fd6c9"],
  clear: ["#cfe3ff", "#f4e6c4"],
  photo: ["#8a7560", "#c9b089"],
};

function ticks(cx, cy, r, count, len, color, opacity) {
  let s = "";
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    const major = i % 5 === 0;
    const l = major ? len * 1.8 : len;
    const x1 = cx + Math.cos(a) * r;
    const y1 = cy + Math.sin(a) * r;
    const x2 = cx + Math.cos(a) * (r + l);
    const y2 = cy + Math.sin(a) * (r + l);
    s += `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${color}" stroke-opacity="${major ? opacity : opacity * 0.55}" stroke-width="${major ? 1.4 : 0.9}"/>`;
  }
  return s;
}

function lens({ id, cx, cy, r, coating, tint, zones, screen, shade = 0.18 }) {
  const [c1, c2] = coatings[coating];
  const defs = `
  <radialGradient id="${id}-glass" cx="46%" cy="44%" r="62%">
    <stop offset="0" stop-color="#ffffff" stop-opacity="0.025"/>
    <stop offset="0.7" stop-color="#ffffff" stop-opacity="0.06"/>
    <stop offset="0.9" stop-color="#e6eef6" stop-opacity="0.16"/>
    <stop offset="1" stop-color="#ffffff" stop-opacity="0.38"/>
  </radialGradient>
  <radialGradient id="${id}-coat" cx="88%" cy="86%" r="70%">
    <stop offset="0" stop-color="${c2}" stop-opacity="0.55"/>
    <stop offset="0.45" stop-color="${c2}" stop-opacity="0.12"/>
    <stop offset="1" stop-color="${c2}" stop-opacity="0"/>
  </radialGradient>
  <radialGradient id="${id}-coat2" cx="10%" cy="14%" r="55%">
    <stop offset="0" stop-color="${c1}" stop-opacity="0.32"/>
    <stop offset="1" stop-color="${c1}" stop-opacity="0"/>
  </radialGradient>
  <linearGradient id="${id}-thick" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#5d646b" stop-opacity="0.5"/>
    <stop offset="0.6" stop-color="#c9d0d6" stop-opacity="0.85"/>
    <stop offset="1" stop-color="#7d858c" stop-opacity="0.9"/>
  </linearGradient>
  <linearGradient id="${id}-edge" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#ffffff" stop-opacity="0.95"/>
    <stop offset="0.35" stop-color="#9aa3ad" stop-opacity="0.7"/>
    <stop offset="0.6" stop-color="#ffffff" stop-opacity="0.9"/>
    <stop offset="1" stop-color="#6d747c" stop-opacity="0.8"/>
  </linearGradient>
  <linearGradient id="${id}-tint" x1="0" y1="0" x2="1" y2="0">
    <stop offset="0" stop-color="#3b3128" stop-opacity="0.78"/>
    <stop offset="0.5" stop-color="#5a4a39" stop-opacity="0.42"/>
    <stop offset="1" stop-color="#ffffff" stop-opacity="0"/>
  </linearGradient>
  <linearGradient id="${id}-zones" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#ffffff" stop-opacity="0.0"/>
    <stop offset="0.5" stop-color="#E8D39B" stop-opacity="0.10"/>
    <stop offset="1" stop-color="#D8B45A" stop-opacity="0.22"/>
  </linearGradient>
  <clipPath id="${id}-clip"><circle cx="${cx}" cy="${cy}" r="${r}"/></clipPath>
  <filter id="${id}-blur" filterUnits="userSpaceOnUse" x="${cx - r * 2}" y="${cy - r * 2}" width="${r * 4}" height="${r * 4}"><feGaussianBlur stdDeviation="${(r * 0.045).toFixed(1)}"/></filter>
  <filter id="${id}-soft" filterUnits="userSpaceOnUse" x="${cx - r * 2}" y="${cy - r * 2}" width="${r * 4}" height="${r * 4}"><feGaussianBlur stdDeviation="${(r * 0.12).toFixed(1)}"/></filter>`;

  const zoneLines = zones
    ? `<g clip-path="url(#${id}-clip)"><rect x="${cx - r}" y="${cy - r}" width="${2 * r}" height="${2 * r}" fill="url(#${id}-zones)"/>
       <path d="M${cx - r} ${cy - r * 0.05} Q ${cx} ${cy + r * 0.12} ${cx + r} ${cy - r * 0.05}" stroke="#ffffff" stroke-opacity="0.28" stroke-width="1.2" fill="none" stroke-dasharray="4 6"/>
       <path d="M${cx - r} ${cy + r * 0.42} Q ${cx} ${cy + r * 0.55} ${cx + r} ${cy + r * 0.42}" stroke="#ffffff" stroke-opacity="0.28" stroke-width="1.2" fill="none" stroke-dasharray="4 6"/></g>`
    : "";
  const tintLayer = tint ? `<g clip-path="url(#${id}-clip)"><rect x="${cx - r}" y="${cy - r}" width="${2 * r}" height="${2 * r}" fill="url(#${id}-tint)"/></g>` : "";
  const screenLayer = screen
    ? `<g clip-path="url(#${id}-clip)" opacity="0.5"><rect x="${cx - r * 0.55}" y="${cy - r * 0.62}" width="${r * 0.9}" height="${r * 0.55}" rx="${r * 0.04}" fill="#7fb4ff" fill-opacity="0.22" stroke="#bcd7ff" stroke-opacity="0.5"/>
       <rect x="${cx - r * 0.47}" y="${cy - r * 0.54}" width="${r * 0.42}" height="${r * 0.05}" rx="2" fill="#ffffff" fill-opacity="0.35"/>
       <rect x="${cx - r * 0.47}" y="${cy - r * 0.44}" width="${r * 0.6}" height="${r * 0.04}" rx="2" fill="#ffffff" fill-opacity="0.22"/></g>`
    : "";

  const body = `
  <ellipse cx="${cx}" cy="${cy + r * 1.08}" rx="${r * 0.82}" ry="${r * 0.11}" fill="#000" opacity="0.32" filter="url(#${id}-soft)"/>
  <circle cx="${cx + r * 0.035}" cy="${cy + r * 0.045}" r="${r}" fill="url(#${id}-thick)"/>
  <circle cx="${cx}" cy="${cy}" r="${r}" fill="#0e0e0e" fill-opacity="${shade}"/>
  <circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#${id}-glass)"/>
  ${zoneLines}
  ${tintLayer}
  ${screenLayer}
  <circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#${id}-coat)"/>
  <circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#${id}-coat2)"/>
  <g clip-path="url(#${id}-clip)">
    <path d="M ${cx - r * 0.78} ${cy - r * 0.28} A ${r * 0.86} ${r * 0.86} 0 0 1 ${cx + r * 0.2} ${cy - r * 0.84}" stroke="#ffffff" stroke-opacity="0.75" stroke-width="${r * 0.06}" fill="none" stroke-linecap="round" filter="url(#${id}-blur)"/>
    <path d="M ${cx + r * 0.55} ${cy + r * 0.62} A ${r * 0.9} ${r * 0.9} 0 0 0 ${cx + r * 0.86} ${cy + r * 0.12}" stroke="#ffffff" stroke-opacity="0.35" stroke-width="${r * 0.035}" fill="none" stroke-linecap="round" filter="url(#${id}-blur)"/>
    <ellipse cx="${cx - r * 0.36}" cy="${cy - r * 0.42}" rx="${r * 0.09}" ry="${r * 0.045}" transform="rotate(-38 ${cx - r * 0.36} ${cy - r * 0.42})" fill="#ffffff" opacity="0.55" filter="url(#${id}-blur)"/>
  </g>
  <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="url(#${id}-edge)" stroke-width="${Math.max(3, r * 0.028).toFixed(1)}"/>
  <circle cx="${cx}" cy="${cy}" r="${(r * 0.965).toFixed(1)}" fill="none" stroke="#ffffff" stroke-opacity="0.25" stroke-width="1"/>`;
  return { defs, body };
}

function scene({ name, w, h, palette, coating, tint = false, zones = false, screen = false, pair = false, label }) {
  const p = palettes[palette];
  const r = Math.min(w, h) * (pair ? 0.26 : 0.32);
  const shade = palette === "dark" ? 0.18 : 0.04;
  const cy = h * 0.48;
  const lenses = pair
    ? [lens({ id: "l1", cx: w * 0.36, cy, r, coating, tint, zones, screen, shade }), lens({ id: "l2", cx: w * 0.66, cy: cy + r * 0.06, r: r * 0.9, coating, tint, zones, screen, shade })]
    : [lens({ id: "l1", cx: w / 2, cy, r, coating, tint, zones, screen, shade })];
  const ringR = (pair ? r * 1.05 : r) * 1.22;
  const ringCx = pair ? w * 0.36 : w / 2;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="${label}">
<defs>
  <radialGradient id="bg" cx="50%" cy="42%" r="75%"><stop offset="0" stop-color="${p.bg1}"/><stop offset="1" stop-color="${p.bg2}"/></radialGradient>
  <radialGradient id="glow" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#D8B45A" stop-opacity="${palette === "dark" ? 0.22 : 0.16}"/><stop offset="1" stop-color="#D8B45A" stop-opacity="0"/></radialGradient>
  ${lenses.map((l) => l.defs).join("\n")}
</defs>
<rect width="${w}" height="${h}" fill="url(#bg)"/>
<circle cx="${ringCx}" cy="${cy}" r="${ringR * 1.25}" fill="url(#glow)"/>
<circle cx="${ringCx}" cy="${cy}" r="${ringR}" fill="none" stroke="${p.ring}" stroke-opacity="${p.ringOpacity}" stroke-width="1"/>
<circle cx="${ringCx}" cy="${cy}" r="${(ringR * 1.08).toFixed(1)}" fill="none" stroke="${p.ring}" stroke-opacity="${p.ringOpacity * 0.4}" stroke-width="1" stroke-dasharray="2 7"/>
${ticks(ringCx, cy, ringR, 60, ringR * 0.025, p.ring, p.ringOpacity)}
${lenses.map((l) => l.body).join("\n")}
</svg>`;
  writeFileSync(join(OUT, `${name}.svg`), svg);
}

scene({ name: "hero-lens", w: 1200, h: 1000, palette: "dark", coating: "ar", label: "Premium anti-reflective prescription lens" });
scene({ name: "brand-clearview", w: 800, h: 600, palette: "dark", coating: "clear", pair: true, label: "ClearView everyday lenses" });
scene({ name: "brand-zeiss", w: 800, h: 600, palette: "dark", coating: "blue", pair: true, label: "ZEISS precision lenses" });
scene({ name: "brand-essilor", w: 800, h: 600, palette: "dark", coating: "premium", pair: true, label: "Essilor advanced lenses" });
scene({ name: "cat-single-vision", w: 800, h: 800, palette: "cream", coating: "ar", label: "Single vision lens" });
scene({ name: "cat-progressive", w: 800, h: 800, palette: "cream", coating: "premium", zones: true, label: "Progressive lens with vision zones" });
scene({ name: "cat-office", w: 800, h: 800, palette: "cream", coating: "blue", screen: true, label: "Office and digital lens" });
scene({ name: "cat-blue", w: 800, h: 800, palette: "light", coating: "blue", label: "Blue protection lens" });
scene({ name: "cat-photochromic", w: 800, h: 800, palette: "light", coating: "photo", tint: true, label: "Photochromic lens" });
scene({ name: "cat-premium", w: 800, h: 800, palette: "dark", coating: "premium", label: "Premium lens" });
scene({ name: "og-default", w: 1200, h: 630, palette: "dark", coating: "ar", label: "ClearView Lenses" });
console.log("Lens artwork written to", OUT);
