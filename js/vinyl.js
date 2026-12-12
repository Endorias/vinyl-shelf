// The Settings window, and your own vinyl: a pattern and two colors. It's used
// for every record, on the turntable and coming out of its sleeve.

const VINYL_KEY = "vinylShelf.vinyl";
const PLAIN_VINYL = { pattern: "solid", color: "#0c0b0b", color2: "#e6e0d4" };
const PATTERNS = {
  solid: "Solid", split: "Half and half", splatter: "Splatter",
  swirl: "Swirl", rings: "Rings", pinwheel: "Pinwheel",
};
const PRESETS = {
  Black: "#0c0b0b", Red: "#8f1d24", Orange: "#b8660f", Green: "#1d6440",
  Blue: "#1c4a86", Purple: "#55297a", White: "#e6e0d4",
};

const settingsDialog = document.getElementById("settings");
const vinylArt = document.getElementById("vinyl-art");
const previewArt = document.getElementById("preview-art");
let drawnVinyl = "";

// Keep only what could have been chosen here: it ends up inside a drawing.
function tidyVinyl(design) {
  const color = (value, otherwise) => (/^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() : otherwise);
  return {
    pattern: Object.hasOwn(PATTERNS, design?.pattern) ? design.pattern : PLAIN_VINYL.pattern,
    color: color(design?.color, PLAIN_VINYL.color),
    color2: color(design?.color2, PLAIN_VINYL.color2),
  };
}

function savedVinyl(owner) {
  try {
    return tidyVinyl(JSON.parse(localStorage.getItem(scoped(VINYL_KEY, owner))));
  } catch {
    return { ...PLAIN_VINYL };
  }
}

function changeVinyl(change) {
  localStorage.setItem(scoped(VINYL_KEY), JSON.stringify(tidyVinyl({ ...savedVinyl(), ...change })));
  shelfChanged();
  showVinyl();
}

// ---- Drawing it ----

// The same "random" spots every time, so the splatter doesn't jump about.
function spots() {
  let seed = 7;
  const next = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  return Array.from({ length: 170 }, (_, i) => {
    const reach = 48 * Math.sqrt(next());
    const around = next() * 2 * Math.PI;
    const size = i < 14 ? 2.5 + next() * 3.5 : 0.4 + next() * 1.6;
    return `<circle cx="${(48 + reach * Math.cos(around)).toFixed(1)}" cy="${(48 + reach * Math.sin(around)).toFixed(1)}" r="${size.toFixed(1)}"/>`;
  }).join("");
}

// The pattern in the second color, over a disc of the first.
function patternShapes(pattern, color2) {
  const turned = (count, shape) =>
    Array.from({ length: count }, (_, i) => `<path transform="rotate(${(360 / count) * i} 48 48)" d="${shape}"/>`).join("");
  if (pattern === "split") return `<path d="M48 0 H96 V96 H48 Z"/>`;
  if (pattern === "splatter") return spots();
  if (pattern === "swirl") return turned(5, "M48 48 C58 30 78 24 96 30 L100 56 C82 38 62 36 48 48 Z");
  if (pattern === "pinwheel") return turned(6, "M48 48 L96 20.3 L96 48 L96 48 Z");
  if (pattern === "rings") {
    return [25, 33, 41].map((r) => `<circle cx="48" cy="48" r="${r}" fill="none" stroke="${color2}" stroke-width="4"/>`).join("");
  }
  return "";
}

function vinylPicture({ pattern, color, color2 }) {
  const drawing = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" width="384" height="384">`
    + `<rect width="96" height="96" fill="${color}"/><g fill="${color2}">${patternShapes(pattern, color2)}</g></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(drawing)}`;
}

// How light a color looks, from 0 to 1.
const brightness = (color) =>
  [0.299, 0.587, 0.114].reduce((sum, part, i) => sum + part * parseInt(color.slice(1 + i * 2, 3 + i * 2), 16), 0) / 255;

// Signed out, the vinyl is plain black.
function showVinyl() {
  const design = signedIn() ? savedVinyl() : PLAIN_VINYL;
  if (JSON.stringify(design) === drawnVinyl) return;
  drawnVinyl = JSON.stringify(design);

  const picture = vinylPicture(design);
  vinylArt.setAttribute("href", picture);
  previewArt.setAttribute("href", picture);
  document.body.style.setProperty("--art", `url("${picture}")`);
  document.body.classList.toggle("light-vinyl", brightness(design.color) > 0.55); // dark grooves

  for (const choice of document.querySelectorAll('[name="pattern"]')) choice.checked = choice.value === design.pattern;
  for (const slot of ["color", "color2"]) {
    for (const choice of document.querySelectorAll(`[name="${slot}"]`)) choice.checked = choice.value === design[slot];
    document.getElementById(`own-${slot}`).value = design[slot];
  }
  document.getElementById("second-color").hidden = design.pattern === "solid";
}

// ---- The choices ----

function radio(name, value, label) {
  const input = document.createElement("input");
  Object.assign(input, { type: "radio", name, value, title: label });
  input.setAttribute("aria-label", label);
  input.addEventListener("change", () => changeVinyl({ [name]: value }));
  return input;
}

document.getElementById("patterns").append(...Object.entries(PATTERNS).map(([value, name]) => {
  const label = document.createElement("label");
  label.append(radio("pattern", value, name), name);
  return label;
}));

for (const slot of ["color", "color2"]) {
  const own = document.getElementById(`own-${slot}`);
  own.parentElement.before(...Object.entries(PRESETS).map(([name, value]) => {
    const swatch = radio(slot, value, name);
    swatch.className = "swatch";
    swatch.style.setProperty("--swatch", value);
    return swatch;
  }));
  own.addEventListener("input", () => changeVinyl({ [slot]: own.value }));
}

// ---- The window ----

document.getElementById("settings-button").addEventListener("click", () => settingsDialog.showModal());
document.getElementById("settings-close").addEventListener("click", () => settingsDialog.close());
document.getElementById("sign-out").addEventListener("click", () => {
  settingsDialog.close();
  signOut();
});
