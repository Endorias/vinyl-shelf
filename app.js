const shelf = document.getElementById("shelf");
const detail = document.getElementById("detail");
const tracklist = document.getElementById("tracklist");
const cover = document.getElementById("detail-cover");
const sleeve = detail.querySelector(".sleeve");
const card = detail.querySelector(".card");
const back = detail.querySelector(".back");
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const flipTime = 600; // matches the .card transition in style.css
const discTime = 250; // time for the disc to slip back in

let picked = null; // shelf slot of the record currently in your hands
let openRecord = null; // and the record itself
let flight = null; // the running pick-up or put-back animation
let turning = false;
let closing = false;
let visit = 0; // goes up on every close, so unfinished animations can stop

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Create an element with optional text and class name.
function make(tag, text = "", className = "") {
  const element = document.createElement(tag);
  element.textContent = text;
  if (className) element.className = className;
  return element;
}

// Total running time, or "" if any track has no length.
function runtime(record) {
  const lengths = Object.values(record.sides).flat().map(([, length]) => length);
  if (lengths.some((length) => !length)) return "";
  const seconds = lengths.reduce((total, length) => {
    const [min, sec] = length.split(":").map(Number);
    return total + min * 60 + sec;
  }, 0);
  return `${Math.round(seconds / 60)} min`;
}

// Move the sleeve between its shelf slot and the middle of the screen.
// "normal" picks the record up, "reverse" puts it back.
function fly(direction) {
  flight?.cancel();
  const from = picked.getBoundingClientRect();
  const to = sleeve.getBoundingClientRect();
  const x = from.left + from.width / 2 - (to.left + to.width / 2);
  const y = from.top + from.height / 2 - (to.top + to.height / 2);
  const scale = from.width / to.width;

  const lean = (degrees) => `perspective(900px) rotateX(${degrees}deg)`;
  flight = sleeve.animate(
    [
      // resting on the shelf, lifted out and tilted, then held up close
      { transform: `translate(${x}px, ${y}px) scale(${scale}) rotate(0deg) ${lean(13)}`, easing: "ease-out" },
      { transform: `translate(${x}px, ${y - 45}px) scale(${scale * 1.1}) rotate(-6deg) ${lean(0)}`, offset: 0.35, easing: "ease-in-out" },
      { transform: `translate(0px, 0px) scale(1) rotate(0deg) ${lean(0)}` },
    ],
    { duration: 750, direction, fill: "both" }
  );
  // A cancelled flight rejects; the close handler has already cleaned up then.
  return flight.finished.catch(() => {});
}

function setSide(showBack) {
  detail.classList.toggle("flipped", showBack);
  back.inert = !showBack;
}

// Turn the sleeve over, with the disc tucked in while it moves.
async function turn(showBack) {
  if (turning || closing || flight?.playState === "running") return;
  if (reduceMotion.matches) {
    setSide(showBack);
    return;
  }

  turning = true;
  const thisVisit = visit;
  const stopped = () => thisVisit !== visit || closing;

  if (detail.classList.contains("sliding")) {
    detail.classList.remove("sliding");
    await wait(discTime);
    if (stopped()) return;
  }
  setSide(showBack);
  await wait(flipTime);
  if (stopped()) return;
  detail.classList.add("sliding");
  turning = false;
}

async function showRecord(record, slot) {
  cover.src = record.cover;
  cover.alt = `Cover of ${record.title}`;
  document.getElementById("detail-title").textContent = record.title;
  document.getElementById("detail-meta").textContent =
    [record.artist, record.year, runtime(record)].filter(Boolean).join(" · ");

  tracklist.replaceChildren();
  for (const [side, tracks] of Object.entries(record.sides)) {
    const list = make("ol");
    tracks.forEach(([title, length, spotifyId], index) => {
      // A track with a Spotify id is a button that plays its preview.
      const row = make(spotifyId ? "button" : "span", "", "track");
      row.append(
        make("span", `${side}${index + 1}`, "number"),
        make("span", title, "name"),
        make("span", length || "", "length")
      );
      if (spotifyId) {
        row.type = "button";
        row.dataset.trackId = spotifyId;
        row.dataset.side = side;
        row.addEventListener("click", () => playTrack(record, side, spotifyId));
      }
      const item = make("li");
      item.append(row);
      list.append(item);
    });
    const section = make("section");
    section.append(make("h3", `Side ${side}`), list);
    tracklist.append(section);
  }

  picked = slot;
  openRecord = record;
  closing = false;
  turning = false;
  const thisVisit = visit;
  setSide(false);
  setBehind(true);
  detail.show(); // not showModal, so the turntable stays usable
  placePlayer(); // the player shrinks to make room, before the record is measured
  markRows();
  document.getElementById("play-side").hidden = !playableSides(record).length;
  back.scrollTop = 0;

  if (reduceMotion.matches) {
    setSide(true);
    detail.classList.add("shown", "sliding");
    return;
  }

  const arrived = fly("normal");
  picked.classList.add("empty");
  detail.classList.add("shown");
  await arrived;
  if (thisVisit === visit && !closing) turn(true);
}

async function closeRecord() {
  if (!detail.open || closing) return;
  if (reduceMotion.matches) {
    putAway();
    return;
  }

  closing = true;
  const thisVisit = visit;
  detail.classList.remove("shown", "sliding");

  if (flight?.playState === "running") {
    // Closed mid pick-up: turn around from wherever the record is.
    flight.reverse();
    await flight.finished.catch(() => {});
  } else {
    // Disc back in, sleeve front side up, then onto the shelf.
    await wait(discTime);
    if (thisVisit !== visit) return;
    if (detail.classList.contains("flipped")) {
      setSide(false);
      await wait(flipTime);
      if (thisVisit !== visit) return;
    }
    await fly("reverse");
  }

  if (thisVisit === visit) putAway();
}

// While something is open over the shelf, the shelf can't be used.
function setBehind(behind) {
  document.querySelector("header").inert = behind;
  document.querySelector("main").inert = behind;
}

function putAway() {
  setBehind(false); // first, so focus can return to the record
  detail.close();
}

function shelfRecord(record) {
  const button = make("button", "", "record");
  button.type = "button";

  const image = make("img");
  image.src = record.cover;
  image.alt = "";
  image.loading = "lazy";

  const slot = make("span", "", "slot");
  slot.append(image);
  const plate = make("span", "", "plate");
  plate.append(make("strong", record.title), make("span", record.artist));

  button.title = `${record.title} – ${record.artist}`;
  button.append(slot, plate);
  button.addEventListener("click", () => showRecord(record, slot));
  return button;
}

// The empty space after your last record.
function addSpace() {
  const button = make("button", "", "record add-space");
  button.type = "button";

  const slot = make("span", "", "slot");
  slot.append(make("span", "+", "empty-sleeve"));
  const plate = make("span", "", "plate");
  plate.append(make("strong", "Add an album"));

  button.append(slot, plate);
  button.addEventListener("click", () => openSearch());
  return button;
}

// Draw the shelf; the grid adds another ledge whenever one fills up.
function renderShelf() {
  const list = collection();
  shelf.replaceChildren(...list.map(shelfRecord), ...(sharedRecords ? [] : [addSpace()]));
  document.getElementById("count").textContent =
    `${list.length} ${list.length === 1 ? "record" : "records"}`;
}

renderShelf();

// Removing takes two clicks, so a slip doesn't lose a record.
const removeButton = document.getElementById("remove");
removeButton.addEventListener("click", () => {
  if (!removeButton.classList.contains("sure")) {
    removeButton.classList.add("sure");
    removeButton.textContent = "Click again to remove";
    return;
  }
  const record = openRecord;
  putAway();
  if (turntable.record && recordKey(turntable.record) === recordKey(record)) stopMusic();
  removeRecord(record);
  renderShelf();
});

function resetRemoveButton() {
  removeButton.classList.remove("sure");
  removeButton.textContent = "Remove";
}

document.getElementById("close").addEventListener("click", closeRecord);
document.getElementById("flip").addEventListener("click", () => turn(!detail.classList.contains("flipped")));
card.addEventListener("click", (event) => {
  // Choosing a track must not turn the sleeve over.
  if (!event.target.closest("button")) turn(!detail.classList.contains("flipped"));
});

// Esc puts the record back.
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && detail.open && !document.querySelector("#add-dialog[open], #settings[open], #setup[open], #profile-dialog[open], #share-dialog[open]")) {
    event.preventDefault();
    closeRecord();
  }
});

document.getElementById("play-side").addEventListener("click", () => playRecord(openRecord));

// Reset everything however the record was put away.
detail.addEventListener("close", () => {
  placePlayer();
  visit += 1;
  closing = false;
  turning = false;
  flight?.cancel();
  flight = null;
  detail.classList.remove("shown", "flipped", "sliding");
  picked?.classList.remove("empty");
  resetRemoveButton();
});

// A click on the dimmed area around the record puts it back.
detail.addEventListener("click", (event) => {
  if (event.target === detail) closeRecord();
});
