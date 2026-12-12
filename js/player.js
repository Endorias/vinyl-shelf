// The record on the turntable and the sound coming from it.
// It lives apart from the shelf, so music carries on while you browse.
// Logged out: previews in Spotify's embedded player (no account or key needed).
// Logged in (see account.js): full songs.
// Albums added without Spotify (see search.js): Apple's previews, played here.
// What the turntable looks like is in deck.js.

const embed = document.getElementById("embed");
const VOLUME_KEY = "vinylShelf.volume";

const turntable = {
  record: null, // the record on the platter
  side: "", // which side is up
  tracks: [], // that side's songs: { id, title, ms }
  index: 0, // which song the needle is on
  stopped: true, // needle at rest
  flipping: false, // being turned over
  playing: false,
  loading: false,
  mode: "", // "full" or "preview"
  position: 0, // where we were in the song at the last news, in ms
  duration: 0, // length of what is playing (30s or so for a preview)
  stamp: 0, // when that news arrived
  scrub: null, // where a hand on the record has wound the song to
  message: "",
};

let spotifyApi = null; // promise of Spotify's iFrame API, loaded on first use
let controller = null; // the embedded preview player
let request = 0; // goes up on every choice, so late answers are ignored
const listeners = [];
const clip = new Audio(); // plays Apple's previews

// Such a track carries the address of its preview where others have a Spotify id.
const isClip = (id) => typeof id === "string" && id.startsWith("https://");

const changed = () => listeners.forEach((listener) => listener());
const currentTrack = () => turntable.tracks[turntable.index];

function savedVolume(owner) {
  const volume = Number(localStorage.getItem(scoped(VOLUME_KEY, owner)) ?? 0.8);
  return volume >= 0 && volume <= 1 ? volume : 0.8;
}

function setVolume(volume) {
  localStorage.setItem(scoped(VOLUME_KEY), volume);
  shelfChanged();
  sdkPlayer?.setVolume(volume);
  clip.volume = volume;
}

// The songs on one side of a record that Spotify can play.
function sideTracks(record, side) {
  return record.sides[side]
    .filter(([, , id]) => id)
    .map(([title, length, id]) => {
      const [minutes, seconds] = (length || "3:30").split(":").map(Number);
      return { id, title, ms: (minutes * 60 + seconds) * 1000 };
    });
}

const playableSides = (record) =>
  Object.keys(record.sides).filter((side) => sideTracks(record, side).length);

function putOn(record, side) {
  turntable.record = record;
  turntable.side = side;
  turntable.tracks = sideTracks(record, side);
  turntable.index = 0;
  turntable.stopped = true;
}

// Where the song has got to right now.
function songPosition() {
  if (turntable.scrub?.request === request) return turntable.scrub.at;
  const passed = turntable.playing ? Date.now() - turntable.stamp : 0;
  return Math.min(turntable.position + passed, turntable.duration || Infinity);
}

// How far the needle is across the whole side.
function sideProgress() {
  const total = turntable.tracks.reduce((sum, track) => sum + track.ms, 0);
  if (turntable.stopped || !total) return { done: 0, total };
  const before = turntable.tracks.slice(0, turntable.index).reduce((sum, track) => sum + track.ms, 0);
  const share = turntable.duration ? songPosition() / turntable.duration : 0;
  return { done: before + share * currentTrack().ms, total };
}

// ---- Controls ----

// A track was chosen on the back of a sleeve.
function playTrack(record, side, trackId) {
  const same = turntable.record && recordKey(turntable.record) === recordKey(record) && turntable.side === side;
  if (same && !turntable.stopped && currentTrack().id === trackId) {
    togglePlay();
    return;
  }
  if (!same) putOn(record, side);
  startSong(turntable.tracks.findIndex((track) => track.id === trackId));
}

function playRecord(record) {
  putOn(record, playableSides(record)[0]);
  startSong(0);
}

// Turn the record over: lift the needle, let the deck animate it, play the new side.
async function flipRecord(animate) {
  const record = turntable.record;
  if (!record || turntable.flipping) return;
  const sides = playableSides(record);
  const next = sides[(sides.indexOf(turntable.side) + 1) % sides.length];
  sdkPlayer?.activateElement?.(); // must happen while this is still a click

  const thisRequest = ++request;
  if (turntable.mode === "full") sdkPlayer?.pause();
  else removeController();
  Object.assign(turntable, {
    flipping: true, stopped: true, playing: false, loading: false, position: 0,
    message: `Flipping to side ${next}…`,
  });
  changed();

  // The side changes half-way through, while the record is edge-on.
  await animate(() => {
    if (thisRequest !== request) return;
    putOn(record, next);
    changed();
  });
  if (thisRequest === request) startSong(0); // unless something else was chosen
}

// Lower or lift the needle.
function togglePlay() {
  if (!turntable.record || turntable.flipping) return;
  if (turntable.stopped) {
    startSong(turntable.index);
    return;
  }
  // Browsers only allow sound that starts from a click.
  if (turntable.mode === "full") {
    sdkPlayer?.activateElement?.();
    sdkPlayer?.togglePlay();
  } else if (turntable.mode === "clip") {
    if (clip.paused) clip.play().catch(() => {});
    else clip.pause();
  } else {
    controller?.togglePlay();
  }
}

// Drop the needle part-way across the side.
function dropNeedle(share) {
  if (!turntable.record || turntable.flipping) return;
  let at = share * turntable.tracks.reduce((sum, track) => sum + track.ms, 0);
  let index = 0;
  while (index < turntable.tracks.length - 1 && at >= turntable.tracks[index].ms) {
    at -= turntable.tracks[index].ms;
    index += 1;
  }
  const offset = Math.round(Math.min(at, turntable.tracks[index].ms - 3000));
  if (index !== turntable.index || turntable.stopped) {
    startSong(index, Math.max(0, offset));
    return;
  }
  // Same song: move within it. A preview is only a clip, so scale to fit.
  if (turntable.mode === "full") {
    sdkPlayer?.seek(offset);
  } else if (turntable.mode === "clip") {
    if (clip.duration) clip.currentTime = (offset / turntable.tracks[index].ms) * clip.duration;
  } else if (turntable.duration) {
    controller?.seek((offset / turntable.tracks[index].ms) * turntable.duration / 1000);
  }
  if (!turntable.playing) togglePlay();
}

// A hand on the record holds the song where it is. Null if there's nothing to hold.
function holdRecord() {
  if (turntable.stopped || turntable.flipping || turntable.loading) return null;
  const held = { request, playing: turntable.playing, position: songPosition(), duration: turntable.duration };
  if (held.playing) {
    if (turntable.mode === "full") sdkPlayer?.pause();
    else if (turntable.mode === "clip") clip.pause();
    else controller?.player?.pause();
  }
  return held;
}

// A turned record can't go back past the start of the song, or off its end.
// (Spotify's preview sometimes hasn't said how long it is yet: then there's no end.)
const withinSong = (held, position) =>
  Math.round(Math.max(0, Math.min(position, held.duration ? held.duration - 1000 : Infinity)));

// The song follows the hand while the record is being turned.
function windRecord(held, position) {
  if (held.request === request) turntable.scrub = { request, at: withinSong(held, position) };
}

// Letting go carries on from wherever the record was turned to.
function releaseRecord(held, position) {
  turntable.scrub = null;
  if (held.request !== request || turntable.stopped) return; // something else happened
  const at = withinSong(held, position);
  if (turntable.mode === "full") {
    sdkPlayer?.seek(at);
    if (held.playing) sdkPlayer?.resume();
  } else if (turntable.mode === "clip") {
    clip.currentTime = at / 1000;
    if (held.playing) clip.play().catch(() => {});
  } else if (turntable.duration) {
    controller?.seek(at / 1000);
    if (held.playing) controller?.player?.resume();
  } else if (controller) {
    // Paused before it knew its length, the preview player reloads, and would
    // lose a seek sent now. previewNews sends it once the player is ready.
    controller.after = { at, play: held.playing };
    Object.assign(turntable, { playing: false, loading: true });
  }
  Object.assign(turntable, { position: at, stamp: Date.now() });
  changed();
}

// Take the record off and go quiet.
function stopMusic(message = "") {
  request += 1;
  if (turntable.mode === "full") sdkPlayer?.pause();
  removeController();
  Object.assign(turntable, {
    record: null, side: "", tracks: [], index: 0, stopped: true,
    playing: false, loading: false, flipping: false, mode: "", position: 0, duration: 0, message,
  });
  changed();
}

// The needle has reached the end of the side.
function endSide() {
  request += 1;
  if (turntable.mode === "full") sdkPlayer?.pause();
  else removeController();
  const more = playableSides(turntable.record).length > 1;
  Object.assign(turntable, {
    index: 0, stopped: true, playing: false, loading: false, position: 0,
    message: `End of side ${turntable.side}.${more ? " Flip the record for more." : ""}`,
  });
  changed();
}

// ---- Starting a song ----

function startSong(index, offset = 0, automatic = false) {
  request += 1;
  const track = turntable.tracks[index];
  Object.assign(turntable, {
    index, stopped: false, playing: false, loading: true, flipping: false,
    position: offset, duration: track.ms, message: "",
  });
  if (isClip(track.id)) startClip(request, offset);
  else if (fullSongsReady()) startFull(request, offset);
  else startPreview(request, automatic);
  changed();
}

function fail(message) {
  Object.assign(turntable, { stopped: true, playing: false, loading: false, message });
  changed();
}

// Ask Spotify to play this side on our player. Null if it couldn't be asked.
async function askToPlay(thisRequest, offset) {
  try {
    const token = await getToken();
    if (!token || thisRequest !== request) return null;
    return await fetch(`https://api.spotify.com/v1/me/player/play?device_id=${deviceId}`, {
      method: "PUT",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        // Only this side, so it stops at the end like a record does.
        uris: turntable.tracks.map((track) => `spotify:track:${track.id}`),
        offset: { position: turntable.index },
        position_ms: offset,
      }),
    });
  } catch {
    return null; // no connection
  }
}

// Spotify can forget the browser's player (after the computer sleeps, say): connect it again.
async function reconnectPlayer() {
  if (!sdkPlayer) return;
  deviceId = null;
  sdkPlayer.disconnect();
  await sdkPlayer.connect();
  for (let tries = 0; tries < 20 && !deviceId; tries += 1) await wait(250);
}

async function startFull(thisRequest, offset) {
  // Browsers only allow sound that starts from a click, so say so right away.
  sdkPlayer.activateElement?.();
  removeController();
  turntable.mode = "full";
  playbackErrors = 0;

  let response = await askToPlay(thisRequest, offset);
  // 404 means Spotify no longer knows this player.
  if (response?.status === 404 && thisRequest === request) {
    await reconnectPlayer();
    if (deviceId && thisRequest === request) response = await askToPlay(thisRequest, offset);
  }
  // Say what Spotify said, so a failure can be tracked down.
  let why = "";
  if (response && !response.ok) {
    const reason = (await response.json().catch(() => null))?.error?.message;
    why = ` (Spotify ${response.status}${reason ? `: ${reason}` : ""})`;
  }

  if (thisRequest !== request) {
    // Stopped while loading: don't let the song carry on unseen.
    if (turntable.stopped) sdkPlayer?.pause();
    return;
  }
  if (!response?.ok) {
    fail(response?.status === 403
      ? "Spotify refused. Full songs need Premium."
      : `Couldn't start the song. Please try again.${why}`);
    return;
  }
  keepRecordOrder();
}

// A record plays through in order, whatever your Spotify settings say.
async function keepRecordOrder() {
  try {
    const token = await getToken();
    for (const setting of ["shuffle?state=false", "repeat?state=off"]) {
      await fetch(`https://api.spotify.com/v1/me/player/${setting}&device_id=${deviceId}`, {
        method: "PUT",
        headers: { Authorization: `Bearer ${token}` },
      });
    }
  } catch {
    // the song still plays; only the order may differ
  }
}

// News from the full-song player.
function showState(news) {
  if (turntable.mode !== "full" || turntable.stopped || !news) return;
  const current = news.track_window.current_track;
  const ids = [current.id, current.linked_from?.uri?.split(":").pop()];
  const index = turntable.tracks.findIndex((track) => ids.includes(track.id));
  if (index < 0) return;

  // After the last song Spotify rewinds it and pauses: that's the end of the side.
  const finished = news.paused && news.position === 0 && index === turntable.tracks.length - 1
    && news.track_window.previous_tracks?.some((track) => track.id === current.id);
  if (finished) {
    endSide();
    return;
  }

  Object.assign(turntable, {
    index, playing: !news.paused, loading: news.loading,
    position: news.position, duration: news.duration, stamp: Date.now(),
  });
  changed();
}

// ---- Previews ----

// Spotify's embedded player plays whole songs to anyone signed in at spotify.com,
// even after "Log out" here. So it is kept away from that sign-in:
// - Chrome and Edge: a "credentialless" frame gets no cookies or storage.
// - Firefox, Zen and Safari don't have that, and Firefox itself asks for the sign-in
//   when the player's play button is pressed. A sandbox that leaves out
//   "allow-storage-access-by-user-activation" makes the browser refuse.
const [guard, guardValue] = "credentialless" in HTMLIFrameElement.prototype
  ? ["credentialless", ""]
  : ["sandbox", "allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox"];

new MutationObserver(() => {
  for (const frame of embed.querySelectorAll(`iframe:not([${guard}])`)) {
    frame.setAttribute(guard, guardValue);
    if (frame.src) frame.src = frame.getAttribute("src"); // load again, guarded
  }
}).observe(embed, { childList: true, subtree: true });

function loadSpotifyApi() {
  spotifyApi ??= new Promise((resolve, reject) => {
    window.onSpotifyIframeApiReady = resolve;
    const script = document.createElement("script");
    script.src = "https://open.spotify.com/embed/iframe-api/v1";
    script.onerror = () => {
      spotifyApi = null; // allow another try
      script.remove();
      reject(new Error("Spotify could not be reached"));
    };
    document.head.append(script);
  });
  return spotifyApi;
}

async function startPreview(thisRequest, automatic) {
  if (turntable.mode === "full") sdkPlayer?.pause();
  turntable.mode = "preview";
  turntable.duration = 0;
  const uri = `spotify:track:${currentTrack().id}`;

  // Moving on to the next song reuses the player, which browsers allow to keep playing.
  if (automatic && controller) {
    controller.uri = uri;
    controller.player.loadUri(uri);
    controller.player.play();
    return;
  }

  let api;
  try {
    api = await loadSpotifyApi();
  } catch {
    if (thisRequest === request) fail("Couldn't reach Spotify. Check your connection and try again.");
    return;
  }
  if (thisRequest !== request) return;

  // A fresh player for each chosen track: the reliable way to start the right song.
  removeController();
  const target = document.createElement("div");
  embed.append(target);
  embed.hidden = false;
  const own = { uri, player: null };
  api.createController(target, { uri, width: "100%", height: 80 }, (created) => {
    if (thisRequest !== request) {
      created.destroy();
      return;
    }
    own.player = created;
    controller = own;
    // Play once, when the player first says it is ready.
    let started = false;
    created.addListener("ready", () => {
      if (started) return;
      started = true;
      created.play();
    });
    created.addListener("playback_update", ({ data }) => previewNews(own, data));
  });
  // togglePlay and seek go through the current player.
  Object.assign(own, {
    togglePlay: () => own.player?.togglePlay(),
    // Spotify ignores anything under a second, so the start of a song is one second in.
    seek: (seconds) => own.player?.seek(Math.max(seconds, 1)),
  });
}

function previewNews(source, data) {
  if (controller !== source || turntable.mode !== "preview" || turntable.stopped) return;
  if (data.playingURI && data.playingURI !== source.uri) return;

  // A scratch was let go while the player was reloading.
  if (source.after) {
    if (!data.duration || data.isBuffering) return;
    const { at, play } = source.after;
    source.after = null;
    source.seek(at / 1000);
    if (play) source.player.resume();
    Object.assign(turntable, { loading: false, duration: data.duration, stamp: Date.now() });
    changed();
    return;
  }

  const nearEnd = data.duration && data.position >= data.duration - 700;
  const wrapped = turntable.playing && data.isPaused && data.position === 0
    && turntable.duration && songPosition() >= turntable.duration - 1500;
  if (turntable.playing && (nearEnd || wrapped)) {
    if (turntable.index + 1 < turntable.tracks.length) startSong(turntable.index + 1, 0, true);
    else endSide();
    return;
  }

  Object.assign(turntable, {
    playing: !data.isPaused, position: data.position, duration: data.duration, stamp: Date.now(),
  });
  if (!data.isPaused) turntable.loading = false;
  changed();
}

function removeController() {
  controller?.player?.destroy();
  controller = null;
  embed.replaceChildren();
  embed.hidden = true;
  if (clip.hasAttribute("src")) {
    clip.pause();
    clip.removeAttribute("src");
    clip.load();
  }
}

// ---- Apple's previews ----

function startClip(thisRequest, offset) {
  if (turntable.mode === "full") sdkPlayer?.pause();
  removeController();
  turntable.mode = "clip";
  turntable.position = 0;
  turntable.duration = 0;
  clip.src = currentTrack().id;
  clip.volume = savedVolume();
  // A preview is only a clip of the song, so a needle drop lands the same share of the way in.
  const share = offset / currentTrack().ms;
  clip.onloadedmetadata = share ? () => (clip.currentTime = share * clip.duration) : null;
  clip.play().catch((error) => {
    if (thisRequest !== request || error.name === "AbortError") return;
    if (error.name !== "NotAllowedError") {
      fail("Couldn't play this preview.");
      return;
    }
    Object.assign(turntable, { loading: false, message: "Press play to hear it." });
    changed();
  });
}

const clipInUse = () => turntable.mode === "clip" && !turntable.stopped && clip.hasAttribute("src");

function clipNews() {
  if (!clipInUse()) return;
  Object.assign(turntable, {
    playing: !clip.paused, position: clip.currentTime * 1000,
    duration: (clip.duration || 0) * 1000, stamp: Date.now(),
  });
  changed();
}

clip.addEventListener("playing", () => {
  if (!clipInUse()) return;
  Object.assign(turntable, { loading: false, message: "" });
  clipNews();
});
clip.addEventListener("pause", clipNews);
clip.addEventListener("timeupdate", clipNews);
clip.addEventListener("ended", () => {
  if (!clipInUse()) return;
  if (turntable.index + 1 < turntable.tracks.length) startSong(turntable.index + 1, 0, true);
  else endSide();
});
clip.addEventListener("error", () => {
  if (clipInUse()) fail("Couldn't play this preview.");
});
