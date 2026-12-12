// Search Spotify for albums and put them on the shelf.
// Spotify only allows searching while logged in (see account.js).

const addDialog = document.getElementById("add-dialog");
const searchInput = document.getElementById("search-input");
const searchStatus = document.getElementById("search-status");
const searchResults = document.getElementById("search-results");
const moreButton = document.getElementById("search-more");
const searchLogin = document.getElementById("search-login");

const PAGE_SIZE = 10; // the most Spotify returns at once
const MINUTES_PER_SIDE = 26; // roughly what fits on one side of an LP

let searchRequest = 0; // goes up on every search, so late answers are ignored
let nextOffset = 0;
let typingTimer = null;

function openSearch() {
  searchLogin.hidden = Boolean(tokens) || !spotifyAllowed();
  searchInput.disabled = !tokens;
  if (!tokens) {
    searchStatus.textContent = spotifyAllowed()
      ? "Log in with Spotify to search for albums."
      : "Sign in to your profile, then log in with Spotify, to search for albums.";
  }
  else if (!searchResults.children.length) searchStatus.textContent = "Type an album or artist name.";
  setBehind(true);
  addDialog.show(); // not showModal, so the turntable stays usable
}

function closeSearch() {
  setBehind(false);
  addDialog.close();
}

async function askSpotify(address) {
  const token = await getToken();
  if (!token) throw new Error("Please log in to Spotify again.");

  const url = address.startsWith("https://") ? address : `https://api.spotify.com/v1/${address}`;
  if (!url.startsWith("https://api.spotify.com/")) throw new Error("Unexpected address from Spotify.");

  const response = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  if (response.ok) return response.json();

  if (response.status === 401) throw new Error("Please log out of Spotify and log in again.");
  if (response.status === 429) throw new Error("Spotify says too many requests. Wait a minute and try again.");
  throw new Error(`Spotify refused the request (error ${response.status}).`);
}

// ---- Turning a Spotify album into a record for the shelf ----

const cleanAlbumTitle = (title) =>
  title.replace(/\s*[([][^()[\]]*remaster[^()[\]]*[)\]]$/i, "");

const cleanTrackTitle = (title) =>
  title.replace(/\s+-\s+(\d{4}\s+)?(digital(ly)?\s+)?remaster(ed)?(\s+version)?(\s+\d{4})?$/i, "");

// 245000 -> "4:05"
function clock(ms) {
  const seconds = Math.round(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

// Spotify doesn't know about vinyl sides, so share the tracks out by running time.
function splitSides(tracks) {
  const total = tracks.reduce((sum, track) => sum + track.ms, 0);
  let count = Math.max(2, Math.ceil(total / (MINUTES_PER_SIDE * 60_000)));
  count += count % 2; // records have two sides each
  count = Math.min(count, tracks.length);

  const sides = {};
  let start = 0;
  let remaining = total;
  for (let side = 0; side < count; side += 1) {
    const sidesAfter = count - side - 1;
    const target = remaining / (sidesAfter + 1);
    let end = start + 1;
    let length = tracks[start].ms;
    // Take the next track while that brings this side closer to its share.
    while (end < tracks.length - sidesAfter && (sidesAfter === 0 || length + tracks[end].ms / 2 <= target)) {
      length += tracks[end].ms;
      end += 1;
    }
    sides[String.fromCharCode(65 + side)] = tracks
      .slice(start, end)
      .map((track) => [track.title, clock(track.ms), track.id]);
    start = end;
    remaining -= length;
  }
  return sides;
}

async function fetchRecord(albumId) {
  const album = await askSpotify(`albums/${encodeURIComponent(albumId)}`);
  const items = [...album.tracks.items];
  for (let next = album.tracks.next; next; ) {
    const page = await askSpotify(next);
    items.push(...page.items);
    next = page.next;
  }
  return {
    ...describe(album),
    sides: splitSides(items.map((item) => ({
      title: cleanTrackTitle(item.name),
      ms: item.duration_ms,
      id: item.id,
    }))),
  };
}

// The parts of a record that a search result already tells us.
function describe(album) {
  return {
    title: cleanAlbumTitle(album.name),
    artist: album.artists.map((artist) => artist.name).join(", "),
    year: Number(album.release_date?.slice(0, 4)) || "",
    cover: album.images[0]?.url ?? "", // Spotify lists the largest first
  };
}

// ---- The search box ----

function resultRow(album) {
  const summary = describe(album);
  const item = document.createElement("li");

  const image = make("img");
  image.src = album.images.at(-1)?.url ?? "";
  image.alt = "";

  const text = make("span", "", "result-text");
  const details = [summary.artist, summary.year, `${album.total_tracks} tracks`];
  text.append(make("strong", summary.title), make("span", details.filter(Boolean).join(" · ")));

  const button = make("button", onShelf(summary) ? "On shelf" : "Add");
  button.type = "button";
  button.disabled = onShelf(summary);
  button.setAttribute("aria-label", `${button.textContent}: ${summary.title} by ${summary.artist}`);
  button.addEventListener("click", async () => {
    button.disabled = true;
    button.textContent = "Adding…";
    try {
      addRecord(await fetchRecord(album.id));
      renderShelf();
      button.textContent = "On shelf";
      searchStatus.textContent =
        `Added ${summary.title}. Its vinyl sides are estimated from the track lengths.`;
    } catch (error) {
      button.disabled = false;
      button.textContent = "Add";
      searchStatus.textContent = error.message;
    }
  });

  item.append(image, text, button);
  return item;
}

async function runSearch(offset = 0) {
  const query = searchInput.value.trim();
  const thisRequest = ++searchRequest;
  if (offset === 0) searchResults.replaceChildren();
  moreButton.hidden = true;
  if (!query) {
    searchStatus.textContent = "Type an album or artist name.";
    return;
  }

  searchStatus.textContent = "Searching…";
  try {
    const parameters = new URLSearchParams({ q: query, type: "album", limit: PAGE_SIZE, offset });
    const { albums } = await askSpotify(`search?${parameters}`);
    if (thisRequest !== searchRequest) return;

    searchResults.append(...albums.items.filter(Boolean).map(resultRow));
    nextOffset = offset + PAGE_SIZE;
    moreButton.hidden = !albums.next;
    searchStatus.textContent = searchResults.children.length ? "" : "No albums found.";
  } catch (error) {
    if (thisRequest === searchRequest) searchStatus.textContent = error.message;
  }
}

// Search shortly after typing stops, or at once on Enter.
searchInput.addEventListener("input", () => {
  clearTimeout(typingTimer);
  typingTimer = setTimeout(runSearch, 400);
});

document.getElementById("search-form").addEventListener("submit", (event) => {
  event.preventDefault();
  clearTimeout(typingTimer);
  runSearch();
});

moreButton.addEventListener("click", () => runSearch(nextOffset));
document.getElementById("add-album").addEventListener("click", openSearch);
document.getElementById("search-close").addEventListener("click", closeSearch);

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && addDialog.open) closeSearch();
});

searchLogin.addEventListener("click", () => {
  closeSearch();
  accountButton.click();
});
