// "Log in with Spotify" and full-song playback.
// Uses Spotify's PKCE login (no server or client secret) and Web Playback SDK.
// Needs Spotify Premium and a Client ID from your own Spotify developer app.

// Spotify only accepts the loopback address as 127.0.0.1, not "localhost".
if (location.hostname === "localhost") {
  location.replace(location.href.replace("//localhost", "//127.0.0.1"));
}

const SCOPES = "streaming user-read-email user-read-private user-modify-playback-state";
const CLIENT_ID_KEY = "vinylShelf.clientId";
const TOKEN_KEY = "vinylShelf.tokens";
const LOGIN_KEY = "vinylShelf.login";
const redirectUri = location.origin + location.pathname.replace(/index\.html$/, "");

const accountButton = document.getElementById("account-button");
const accountNote = document.getElementById("account-note");
const setup = document.getElementById("setup");
const clientIdInput = document.getElementById("client-id");

let tokens = JSON.parse(localStorage.getItem(TOKEN_KEY) || "null");
let refreshing = null; // promise of a token refresh in progress
let sdkPlayer = null; // Spotify's in-browser player
let deviceId = null; // set once the player can take songs
let playbackErrors = 0; // since the last track was chosen

const fullSongsReady = () => Boolean(tokens && sdkPlayer && deviceId);

// Spotify and adding albums are for people signed in to a profile
// (or everyone, if profiles aren't set up and there is nothing to sign in to).
const signedIn = () => !profilesSetUp() || Boolean(session);

// Everyday news stays in Settings; anything else also shows under the title.
const EVERYDAY = ["", "Playing previews", "Connecting to Spotify…", "Logged in: full songs"];

function showAccount(note) {
  accountButton.textContent = tokens ? "Log out of Spotify" : "Log in with Spotify";
  accountButton.hidden = !signedIn();
  document.getElementById("spotify-status").textContent = note || "Playing previews";
  accountNote.textContent = !signedIn() ? "Playing previews. Sign in to connect Spotify."
    : EVERYDAY.includes(note) ? "" : note;
  changed(); // the volume slider depends on being logged in
}

// ---- Login ----

function base64Url(bytes) {
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

const randomText = (size) => base64Url(crypto.getRandomValues(new Uint8Array(size)));

// Build the address of Spotify's login page and remember what to check later.
async function authorizeUrl(clientId) {
  const verifier = randomText(64);
  const state = randomText(16);
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
  sessionStorage.setItem(LOGIN_KEY, JSON.stringify({ verifier, state }));

  const query = new URLSearchParams({
    client_id: clientId,
    response_type: "code",
    redirect_uri: redirectUri,
    scope: SCOPES,
    state,
    show_dialog: "true", // after logging out, don't slip straight back in
    code_challenge_method: "S256",
    code_challenge: base64Url(new Uint8Array(hash)),
  });
  return `https://accounts.spotify.com/authorize?${query}`;
}

async function requestTokens(fields) {
  const response = await fetch("https://accounts.spotify.com/api/token", {
    method: "POST",
    body: new URLSearchParams({ client_id: localStorage.getItem(CLIENT_ID_KEY), ...fields }),
  });
  const data = await response.json();
  if (!response.ok) throw Object.assign(new Error(data.error), { code: data.error });
  // Logged out while this was on its way: stay logged out.
  if (fields.grant_type === "refresh_token" && !localStorage.getItem(TOKEN_KEY)) {
    tokens = null;
    return;
  }

  tokens = {
    access: data.access_token,
    // Spotify does not always send a new refresh token; keep the old one then.
    refresh: data.refresh_token || tokens?.refresh,
    expires: Date.now() + data.expires_in * 1000,
  };
  localStorage.setItem(TOKEN_KEY, JSON.stringify(tokens));
}

async function getToken() {
  if (!tokens) return null;
  if (Date.now() < tokens.expires - 60_000) return tokens.access;

  refreshing ??= requestTokens({ grant_type: "refresh_token", refresh_token: tokens.refresh })
    .finally(() => (refreshing = null));
  try {
    await refreshing;
  } catch (error) {
    if (error.code === "invalid_grant") logOut("Your Spotify login expired. Please log in again.");
    return null;
  }
  return tokens?.access ?? null;
}

function logOut(note = "") {
  stopMusic();
  sdkPlayer?.disconnect();
  sdkPlayer = null;
  deviceId = null;
  tokens = null;
  localStorage.removeItem(TOKEN_KEY);
  showAccount(note);
}

// Runs when Spotify sends the browser back here after logging in.
async function finishLogin() {
  const query = new URLSearchParams(location.search);
  if (!query.has("code") && !query.has("error")) return;

  const login = JSON.parse(sessionStorage.getItem(LOGIN_KEY) || "null");
  sessionStorage.removeItem(LOGIN_KEY);
  history.replaceState(null, "", location.pathname);

  if (!login || query.get("state") !== login.state) return;
  if (query.has("error")) {
    showAccount("Spotify login was cancelled.");
    return;
  }
  try {
    await requestTokens({
      grant_type: "authorization_code",
      code: query.get("code"),
      redirect_uri: redirectUri,
      code_verifier: login.verifier,
    });
  } catch {
    showAccount("Spotify login failed. Check the Client ID and redirect address.");
  }
}

// ---- Player ----

function connectPlayer() {
  showAccount("Connecting to Spotify…");

  // Spotify calls this once its script is ready.
  window.onSpotifyWebPlaybackSDKReady = () => {
    if (!tokens) return;
    sdkPlayer = new Spotify.Player({
      name: "Vinyl Shelf",
      getOAuthToken: (callback) => getToken().then((token) => token && callback(token)),
      volume: savedVolume(),
    });
    sdkPlayer.addListener("ready", ({ device_id }) => {
      deviceId = device_id;
      showAccount("Logged in: full songs");
    });
    sdkPlayer.addListener("not_ready", () => (deviceId = null));
    sdkPlayer.addListener("player_state_changed", showState);
    sdkPlayer.addListener("playback_error", ({ message }) => {
      console.error("Spotify playback error:", message);
      // One bad song can happen; two in a row means this browser can't play them.
      playbackErrors += 1;
      if (playbackErrors >= 2) usePreviewsInstead();
    });
    sdkPlayer.addListener("account_error", () => {
      deviceId = null;
      showAccount("Full songs need Spotify Premium. Playing previews.");
    });
    sdkPlayer.addListener("initialization_error", () => {
      deviceId = null;
      showAccount("This browser can't play full songs. Try Chrome or Edge. Playing previews.");
    });
    sdkPlayer.addListener("authentication_error", () => logOut("Please log in to Spotify again."));
    sdkPlayer.connect();
  };

  if (window.Spotify?.Player) {
    window.onSpotifyWebPlaybackSDKReady();
    return;
  }
  const script = document.createElement("script");
  script.src = "https://sdk.scdn.co/spotify-player.js";
  script.onerror = () => {
    script.remove();
    showAccount("Couldn't reach Spotify. Playing previews.");
  };
  document.head.append(script);
}

// Shut the full-song player down (which also stops it skipping) until a reload.
function usePreviewsInstead() {
  if (!sdkPlayer) return;
  const interrupted = turntable.record && !turntable.stopped;
  deviceId = null;
  sdkPlayer.pause();
  sdkPlayer.disconnect();
  sdkPlayer = null;
  showAccount("This browser can't play full songs, so you're hearing previews. Try Edge or Chrome.");
  if (interrupted) startSong(turntable.index); // carry on with the preview
}

// ---- Buttons ----

window.addEventListener("storage", (event) => {
  if (event.key === TOKEN_KEY && !event.newValue && tokens) logOut("Logged out in another tab.");
});

accountButton.addEventListener("click", async () => {
  if (tokens) {
    logOut();
  } else if (location.protocol === "file:") {
    showAccount("To log in, open the site through its local server.");
  } else {
    document.getElementById("redirect-uri").textContent = redirectUri;
    clientIdInput.value = localStorage.getItem(CLIENT_ID_KEY) || "";
    setup.showModal();
  }
});

document.getElementById("setup-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const clientId = clientIdInput.value.trim();
  localStorage.setItem(CLIENT_ID_KEY, clientId);
  location.assign(await authorizeUrl(clientId));
});

document.getElementById("setup-cancel").addEventListener("click", () => setup.close());

// Start up once the other scripts have loaded.
window.addEventListener("DOMContentLoaded", async () => {
  showAccount("Playing previews");
  await finishLogin();
  if (!tokens) return;
  if (signedIn()) connectPlayer();
  else logOut(); // a Spotify login left over without a profile
});
