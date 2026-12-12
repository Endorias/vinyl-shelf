// The turntable above the shelves: a spinning record and a tonearm.
// Click the record to lower or lift the needle, drag it to scratch;
// drag the arm to choose where the needle lands.

const deck = document.getElementById("deck");
const turntableArt = document.getElementById("turntable-art");
const vinyl = document.getElementById("vinyl");
const grooves = document.getElementById("vinyl-bands");
const labelArt = document.getElementById("vinyl-label");
const arm = document.getElementById("tonearm");
const playButton = document.getElementById("deck-play");
const flipSideButton = document.getElementById("deck-flip");
const volumeSlider = document.getElementById("volume");
const volumeBox = document.getElementById("volume-box");
const flipper = document.getElementById("vinyl-flip");
const timeRow = document.getElementById("deck-time");
const timeNow = document.getElementById("deck-now");
const timeBar = document.getElementById("deck-progress");
const timeLength = document.getElementById("deck-length");
let flipAnimation = null;

// Measurements in the drawing's own units.
const CENTRE = { x: 52, y: 52 };
const PIVOT = { x: 110, y: 16 };
const ARM_LENGTH = 66;
const OUTER = 45; // radius where a side starts
const INNER = 21; // and where it ends
const REST_ANGLE = 91; // arm parked beside the record
const RPM_DEGREES = (100 / 3) * 6; // 33⅓ turns a minute, in degrees a second

const reach = Math.hypot(CENTRE.x - PIVOT.x, CENTRE.y - PIVOT.y);
const toCentre = (Math.atan2(CENTRE.y - PIVOT.y, CENTRE.x - PIVOT.x) * 180) / Math.PI;

// The arm angle that puts the needle a given distance from the middle.
function armAngle(radius) {
  const cosine = (reach ** 2 + ARM_LENGTH ** 2 - radius ** 2) / (2 * reach * ARM_LENGTH);
  return toCentre - (Math.acos(cosine) * 180) / Math.PI;
}

// And the other way round.
function needleRadius(angle) {
  const turn = ((toCentre - angle) * Math.PI) / 180;
  return Math.sqrt(reach ** 2 + ARM_LENGTH ** 2 - 2 * reach * ARM_LENGTH * Math.cos(turn));
}

let spin = 0; // how far round the record is
let speed = 0;
let angle = REST_ANGLE; // the arm
let dragging = false;
let hand = null; // the pointer that is on the record
let frame = null;
let lastFrame = 0;
let shownSide = "";

function targetAngle() {
  if (turntable.stopped) return REST_ANGLE;
  const { done, total } = sideProgress();
  return armAngle(OUTER - (OUTER - INNER) * Math.min(done / total, 1));
}

// Move the record and arm a little; stop once nothing is changing.
function animate(time) {
  const seconds = Math.min((time - lastFrame) / 1000, 0.1);
  lastFrame = time;

  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const wanted = turntable.playing && !still ? RPM_DEGREES : 0;
  speed += (wanted - speed) * Math.min(seconds * 3, 1); // spins up and runs down
  if (!hand?.scratching) turnRecord(speed * seconds); // otherwise the hand turns it

  if (!dragging) angle += (targetAngle() - angle) * Math.min(seconds * 6, 1);
  arm.setAttribute("transform", `rotate(${angle} ${PIVOT.x} ${PIVOT.y})`);
  showTime();

  const settled = !turntable.playing && !dragging && speed < 1 && Math.abs(targetAngle() - angle) < 0.1;
  frame = settled ? null : requestAnimationFrame(animate);
}

function turnRecord(degrees) {
  spin = (spin + degrees + 360) % 360;
  vinyl.setAttribute("transform", `rotate(${spin} ${CENTRE.x} ${CENTRE.y})`);
}

// How far into the song we are. (clock() is in search.js.)
function showTime() {
  const known = !turntable.stopped && turntable.duration > 0;
  timeRow.classList.toggle("unknown", !known); // keeps its space, so nothing jumps
  if (!known) return;
  const at = songPosition();
  timeNow.textContent = clock(at);
  timeLength.textContent = clock(turntable.duration);
  timeBar.value = at / turntable.duration;
}

function wake() {
  if (frame) return;
  lastFrame = performance.now();
  frame = requestAnimationFrame(animate);
}

// A ring for each gap between songs, like the grooves on a real record.
function drawBands() {
  const total = turntable.tracks.reduce((sum, track) => sum + track.ms, 0);
  let done = 0;
  grooves.replaceChildren(...turntable.tracks.slice(0, -1).map((track) => {
    done += track.ms;
    const ring = document.createElementNS("http://www.w3.org/2000/svg", "circle");
    ring.setAttribute("cx", CENTRE.x);
    ring.setAttribute("cy", CENTRE.y);
    ring.setAttribute("r", OUTER - (OUTER - INNER) * (done / total));
    return ring;
  }));
}

// Lift the record off the platter, turn it over and set it back down.
async function animateFlip(turnOver) {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    turnOver();
    return;
  }
  await wait(450); // first the arm swings out of the way and the record slows
  if (!turntable.flipping) return;

  const flat = "drop-shadow(0 0 0 rgb(0 0 0 / 0))";
  const lifted = "drop-shadow(0 9px 5px rgb(0 0 0 / 0.7))";
  flipAnimation = flipper.animate(
    [
      { transform: "translateY(0px) scale(1, 1)", filter: flat },
      { transform: "translateY(-6px) scale(1.08, 1.08)", filter: lifted, offset: 0.25 },
      { transform: "translateY(-8px) scale(1.08, 0.04)", filter: lifted, offset: 0.5 },
      { transform: "translateY(-6px) scale(1.08, 1.08)", filter: lifted, offset: 0.75 },
      { transform: "translateY(0px) scale(1, 1)", filter: flat },
    ],
    { duration: 1000, easing: "ease-in-out" }
  );
  const halfway = setTimeout(turnOver, 500);
  // A cancelled animation rejects: something else was put on meanwhile.
  await flipAnimation.finished.catch(() => clearTimeout(halfway));
}

function showDeck() {
  const { record, side, stopped, playing, loading, flipping, mode, message } = turntable;
  if (!flipping) flipAnimation?.cancel();
  document.getElementById("vinyl-side").textContent = side;
  const track = currentTrack();
  const side_ = record ? `${recordKey(record)} ${side}` : "";
  if (side_ !== shownSide) {
    shownSide = side_;
    drawBands();
  }

  deck.classList.toggle("empty-deck", !record);
  deck.classList.toggle("needle-up", !playing && !hand?.held); // held songs keep the needle down
  if (record) labelArt.setAttribute("href", record.cover);
  else labelArt.removeAttribute("href");

  const title = document.getElementById("deck-title");
  title.textContent = !record ? "Nothing on the turntable" : stopped ? record.title : track.title;
  let link = "";
  if (record && !stopped) {
    if (!isClip(track.id)) link = `https://open.spotify.com/track/${track.id}`;
    else if (String(record.link).startsWith("https://music.apple.com/")) link = record.link;
  }
  if (link) title.href = link;
  else title.removeAttribute("href");

  document.getElementById("deck-meta").textContent = message
    || (!record ? "Pick up a record and choose a track."
      : [record.artist, `Side ${side}`, loading ? "Loading…" : mode === "preview" ? "Preview" : mode === "clip" ? "Apple preview" : ""]
        .filter(Boolean).join(" · "));

  playButton.disabled = !record || flipping;
  playButton.textContent = playing ? "❚❚" : "▶";
  playButton.setAttribute("aria-label", playing ? "Pause" : "Play");
  flipSideButton.disabled = !record || flipping || playableSides(record).length < 2;

  // Spotify's preview player has no volume control.
  const locked = !fullSongsReady() && mode !== "clip";
  volumeSlider.disabled = locked;
  document.getElementById("volume-note").hidden = !locked; // so it doesn't just look broken
  volumeBox.title = locked
    ? "Volume works with full songs. For previews, use your computer's volume."
    : "Volume";

  showVinyl();
  markRows();
  wake();
}

// Show on the back of the open sleeve which song the needle is on.
function markRows() {
  const { record, side, stopped, playing } = turntable;
  const here = record && openRecord && !stopped && recordKey(record) === recordKey(openRecord);
  for (const row of document.querySelectorAll("#tracklist button.track")) {
    const chosen = Boolean(here && row.dataset.side === side && row.dataset.trackId === currentTrack().id);
    row.classList.toggle("chosen", chosen);
    row.classList.toggle("playing", chosen && playing);
  }
}

// ---- The arm ----

function pointerAngle(event) {
  const point = new DOMPoint(event.clientX, event.clientY)
    .matrixTransform(turntableArt.getScreenCTM().inverse());
  const degrees = (Math.atan2(point.y - PIVOT.y, point.x - PIVOT.x) * 180) / Math.PI;
  return Math.min(Math.max(degrees, REST_ANGLE), armAngle(INNER));
}

arm.addEventListener("pointerdown", (event) => {
  if (!turntable.record || turntable.flipping) return;
  event.preventDefault();
  dragging = true;
  arm.setPointerCapture(event.pointerId);
  deck.classList.add("dragging");
  wake();
});

arm.addEventListener("pointermove", (event) => {
  if (dragging) angle = pointerAngle(event);
});

arm.addEventListener("pointerup", (event) => {
  if (!dragging) return;
  dragging = false;
  deck.classList.remove("dragging");
  const radius = needleRadius(pointerAngle(event));
  if (radius > OUTER + 2) {
    if (turntable.playing) togglePlay(); // parked off the record
  } else {
    dropNeedle(Math.min(Math.max((OUTER - radius) / (OUTER - INNER), 0), 1));
  }
  wake();
});

arm.addEventListener("pointercancel", () => {
  dragging = false;
  deck.classList.remove("dragging");
  wake();
});

// The arrow keys nudge the needle for keyboard users.
arm.addEventListener("keydown", (event) => {
  const step = { ArrowLeft: -0.05, ArrowUp: -0.05, ArrowRight: 0.05, ArrowDown: 0.05 }[event.key];
  if (!step || !turntable.record) return;
  event.preventDefault();
  const { done, total } = sideProgress();
  dropNeedle(Math.min(Math.max(done / total + step, 0), 1));
});

// ---- Scratching ----

const SCRATCH_AFTER = 4; // degrees of drag before a press stops being a click
let scratched = false; // so letting go after a scratch doesn't also count as a click

// Where the pointer is, as an angle around the middle of the record.
function recordAngle(event) {
  const point = new DOMPoint(event.clientX, event.clientY)
    .matrixTransform(turntableArt.getScreenCTM().inverse());
  return (Math.atan2(point.y - CENTRE.y, point.x - CENTRE.x) * 180) / Math.PI;
}

vinyl.addEventListener("pointerdown", (event) => {
  scratched = false;
  if (hand || event.button !== 0 || !turntable.record || turntable.flipping) return;
  event.preventDefault();
  vinyl.setPointerCapture(event.pointerId);
  hand = { id: event.pointerId, angle: recordAngle(event), turned: 0, scratching: false, held: null };
  // Sound may only be switched on by a press, so get it ready now.
  scratchSound.ready(turntable.stopped ? "" : currentTrack().id);
});

vinyl.addEventListener("pointermove", (event) => {
  if (hand?.id !== event.pointerId) return;
  const now = recordAngle(event);
  const step = ((now - hand.angle + 540) % 360) - 180; // the short way round
  hand.angle = now;
  hand.turned += step;
  if (!hand.scratching) {
    if (Math.abs(hand.turned) < SCRATCH_AFTER) return;
    hand.scratching = true;
    hand.held = holdRecord();
    deck.classList.add("scratching");
    if (hand.held) scratchSound.begin(currentTrack().id, hand.held.position, hand.held.duration);
    turnRecord(hand.turned);
  } else {
    turnRecord(step);
    if (hand.held) scratchSound.move(step / RPM_DEGREES);
  }
  if (hand.held) {
    windRecord(hand.held, woundTo(hand));
    wake();
  }
});

// Where in the song the record has been turned to: a full turn is 1.8 seconds, as on a real one.
const woundTo = ({ held, turned }) => held.position + (turned / RPM_DEGREES) * 1000;

function letGo(event) {
  if (hand?.id !== event.pointerId) return;
  const { scratching, held } = hand;
  const position = held && woundTo(hand);
  hand = null;
  if (!scratching) return;
  scratched = true;
  deck.classList.remove("scratching");
  if (held) {
    scratchSound.end();
    releaseRecord(held, position);
  }
  speed = 0; // the motor picks the record up again
  showDeck();
}

vinyl.addEventListener("pointerup", letGo);
vinyl.addEventListener("pointercancel", letGo);

// ---- Buttons ----

vinyl.addEventListener("click", () => {
  if (!scratched) togglePlay();
  scratched = false;
});
playButton.addEventListener("click", togglePlay);
flipSideButton.addEventListener("click", () => flipRecord(animateFlip));
volumeSlider.value = savedVolume();
volumeSlider.addEventListener("input", () => setVolume(Number(volumeSlider.value)));

// ---- Big on the wall, or a small bar ----

// The player hangs on the wall at full size. Once it has scrolled away, or a record
// or the search is open over the page, it becomes a small bar pinned to the top.
const deckSlot = document.getElementById("deck-slot");
let barHeight = 121; // measured whenever the bar is showing

function placePlayer() {
  const covered = Boolean(document.querySelector("#detail[open], #add-dialog[open]"));
  const compact = covered || deckSlot.getBoundingClientRect().bottom < barHeight;
  if (compact !== deck.classList.contains("compact")) {
    // Its place on the wall stays the same size, so nothing below moves.
    deckSlot.style.minHeight = compact ? `${deckSlot.offsetHeight}px` : "";
    deck.classList.toggle("compact", compact);
  }
  if (compact) barHeight = deck.offsetHeight;
  // Pop-ups sit below the bar.
  document.documentElement.style.setProperty("--deck-height", `${compact ? barHeight : 0}px`);
}

window.addEventListener("scroll", placePlayer, { passive: true });
window.addEventListener("resize", () => {
  deck.classList.remove("compact"); // measure afresh at the new size
  deckSlot.style.minHeight = "";
  placePlayer();
});
new ResizeObserver(placePlayer).observe(deck);

listeners.push(showDeck);
arm.setAttribute("transform", `rotate(${angle} ${PIVOT.x} ${PIVOT.y})`);
window.addEventListener("DOMContentLoaded", showDeck);
