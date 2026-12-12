// Search for albums and put them on the shelf. Only for people signed in.
// Logged in to Spotify: Spotify's catalogue, playable in full.
// Otherwise: Apple's catalogue, which needs no account but only has 30-second previews.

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
let resultsFor = ""; // which catalogue and person the results on screen are for

function openSearch() {
  if (!signedIn()) return;
  const now = `${Boolean(tokens)} ${profileId}`;
  if (now !== resultsFor) {
    resultsFor = now;
    searchRequest += 1;
    searchInput.value = "";
    searchResults.replaceChildren();
    moreButton.hidden = true;
  }
  searchLogin.hidden = Boolean(tokens);
  if (!searchResults.children.length) {
    searchStatus.textContent = tokens
      ? "Type an album or artist name."
      : "Type an album or artist name. Without Spotify, albums you add play 30-second previews.";
  }
  setBehind(true);
  addDialog.show(); // not showModal, so the turntable stays usable
  placePlayer();
}

function closeSearch() {
  setBehind(false);
  addDialog.close();
  placePlayer();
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

// ---- The same from Apple, for when Spotify isn't connected ----

async function askApple(path, parameters) {
  let response;
  try {
    response = await fetch(`https://itunes.apple.com/${path}?${new URLSearchParams(parameters)}`);
  } catch {
    throw new Error("Couldn't reach Apple. Check your connection and try again.");
  }
  if (response.ok) return (await response.json()).results;
  if ([403, 429].includes(response.status)) throw new Error("Too many searches. Wait a minute and try again.");
  throw new Error(`Apple refused the search (error ${response.status}).`);
}

const describeApple = (album) => ({
  title: cleanAlbumTitle(album.collectionName),
  artist: album.artistName,
  year: Number(album.releaseDate?.slice(0, 4)) || "",
  cover: album.artworkUrl100?.replace("100x100bb", "600x600bb") ?? "",
  link: album.collectionViewUrl,
});

async function fetchAppleRecord(album) {
  const results = await askApple("lookup", { id: album.collectionId, entity: "song", limit: 200 });
  const songs = results
    .filter((item) => item.kind === "song")
    .sort((a, b) => a.discNumber - b.discNumber || a.trackNumber - b.trackNumber);
  if (!songs.some((song) => song.previewUrl)) throw new Error("There are no previews for this album.");
  return {
    ...describeApple(album),
    sides: splitSides(songs.map((song) => ({
      title: cleanTrackTitle(song.trackName),
      ms: song.trackTimeMillis || 210_000,
      id: song.previewUrl ?? "",
    }))),
  };
}

// ---- The search box ----

// One search result, from either catalogue.
const spotifyResult = (album) => ({
  summary: describe(album),
  thumbnail: album.images.at(-1)?.url ?? "",
  tracks: album.total_tracks,
  fetch: () => fetchRecord(album.id),
});

const appleResult = (album) => ({
  summary: describeApple(album),
  thumbnail: album.artworkUrl100 ?? "",
  tracks: album.trackCount,
  fetch: () => fetchAppleRecord(album),
});

function resultRow({ summary, thumbnail, tracks, fetch: fetchFull }) {
  const item = document.createElement("li");

  const image = make("img");
  image.src = thumbnail;
  image.alt = "";

  const text = make("span", "", "result-text");
  const details = [summary.artist, summary.year, `${tracks} tracks`];
  text.append(make("strong", summary.title), make("span", details.filter(Boolean).join(" · ")));

  const button = make("button", onShelf(summary) ? "On shelf" : "Add");
  button.type = "button";
  button.disabled = onShelf(summary);
  button.setAttribute("aria-label", `${button.textContent}: ${summary.title} by ${summary.artist}`);
  button.addEventListener("click", async () => {
    button.disabled = true;
    button.textContent = "Adding…";
    try {
      addRecord(await fetchFull());
      renderShelf();
      button.textContent = "On shelf";
      searchStatus.textContent =
        `Added ${summary.title}. Its vinyl sides are estimated from the track lengths.`
        + (summary.link ? " It plays 30-second previews." : "");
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
    let found;
    let more = false;
    if (tokens) {
      const parameters = new URLSearchParams({ q: query, type: "album", limit: PAGE_SIZE, offset });
      const { albums } = await askSpotify(`search?${parameters}`);
      found = albums.items.filter(Boolean).map(spotifyResult);
      more = Boolean(albums.next);
    } else {
      const albums = await askApple("search", { term: query, media: "music", entity: "album", limit: 25 });
      found = albums.map(appleResult);
    }
    if (thisRequest !== searchRequest) return;

    searchResults.append(...found.map(resultRow));
    nextOffset = offset + PAGE_SIZE;
    moreButton.hidden = !more;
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
