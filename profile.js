// Sign-in and profiles, kept in Supabase (set your project up in config.js).
// Each person's shelf, volume and vinyl design are saved to their own row, which the database
// rules let nobody else read. Signed out, everything stays in this browser.

const SESSION_KEY = "vinylShelf.session";
const UNSAVED_KEY = "vinylShelf.unsaved"; // changes the database doesn't have yet
const LOADED_KEY = "vinylShelf.loaded"; // this copy came from the database

const profileButton = document.getElementById("profile-button");
const profileNote = document.getElementById("profile-note");
const profileDialog = document.getElementById("profile-dialog");
const profileForm = document.getElementById("profile-form");
const profileStatus = document.getElementById("profile-status");
const emailInput = document.getElementById("email");
const passwordInput = document.getElementById("password");

const profilesSetUp = () => Boolean(SUPABASE.url && SUPABASE.key);

let session = profilesSetUp() ? JSON.parse(localStorage.getItem(SESSION_KEY) || "null") : null;
let renewing = null; // promise of a token refresh in progress
let saveTimer = null;
let saving = Promise.resolve(); // saves go one at a time, in order
let edits = 0;

profileId = session?.userId ?? ""; // before the shelf is first drawn

// One request to Supabase. Throws with a readable message if it is refused.
async function database(path, { method = "GET", body, token, prefer } = {}) {
  const headers = { apikey: SUPABASE.key };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body) headers["Content-Type"] = "application/json";
  if (prefer) headers.Prefer = prefer;

  const response = await fetch(SUPABASE.url.replace(/\/+$/, "") + path, {
    method,
    headers,
    body: body && JSON.stringify(body),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const message = data?.msg || data?.error_description || data?.message || "Request refused";
    throw Object.assign(new Error(message), { status: response.status });
  }
  return data;
}

// ---- The signed-in session ----

function keepSession(data) {
  session = {
    access: data.access_token,
    refresh: data.refresh_token,
    expires: Date.now() + data.expires_in * 1000,
    userId: data.user.id,
    email: data.user.email,
  };
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  profileId = session.userId;
}

async function sessionToken() {
  if (!session) return null;
  // Another tab may have renewed it already.
  const stored = JSON.parse(localStorage.getItem(SESSION_KEY) || "null");
  if (stored?.userId === session.userId) session = stored;
  if (Date.now() < session.expires - 60_000) return session.access;

  const current = session;
  renewing ??= database("/auth/v1/token?grant_type=refresh_token", {
    method: "POST",
    body: { refresh_token: current.refresh },
  })
    .then((data) => session === current && keepSession(data))
    .finally(() => (renewing = null));
  try {
    await renewing;
  } catch (error) {
    // Refused (not merely unreachable): the sign-in has run out.
    if (error.status >= 400 && error.status < 500 && error.status !== 429) {
      leaveProfile("Please sign in again.");
    }
    return null;
  }
  return session?.access ?? null;
}

// ---- Loading and saving ----

const shelfData = (owner) => ({
  added: readList(ADDED_KEY, owner),
  removed: readList(REMOVED_KEY, owner),
  volume: savedVolume(owner),
  vinyl: savedVinyl(owner),
});

// Put a copy from the database into this browser, without counting it as a change.
function keepCopy(data) {
  localStorage.setItem(scoped(ADDED_KEY), JSON.stringify(data.added ?? []));
  localStorage.setItem(scoped(REMOVED_KEY), JSON.stringify(data.removed ?? []));
  localStorage.setItem(scoped(VOLUME_KEY), data.volume ?? 0.8);
  localStorage.setItem(scoped(VINYL_KEY), JSON.stringify(tidyVinyl(data.vinyl)));
  localStorage.setItem(scoped(LOADED_KEY), "1");
}

// Draw whichever shelf is now the current one.
function applyProfile() {
  if (detail.open) putAway();
  renderShelf();
  showVinyl();
  volumeSlider.value = savedVolume();
  sdkPlayer?.setVolume(savedVolume());
}

async function save() {
  const owner = profileId;
  // Never write over a profile that hasn't been read yet.
  if (!owner || !localStorage.getItem(scoped(LOADED_KEY))) return;
  const sent = edits;
  try {
    const token = await sessionToken();
    if (!token || profileId !== owner) return;
    await database("/rest/v1/profiles", {
      method: "POST",
      token,
      prefer: "resolution=merge-duplicates,return=minimal",
      body: { user_id: owner, data: shelfData(), updated_at: new Date().toISOString() },
    });
  } catch {
    showProfile("Couldn't save your profile. It will try again.");
    return;
  }
  if (sent === edits && profileId === owner) {
    localStorage.removeItem(scoped(UNSAVED_KEY));
    showProfile();
  }
}

function saveProfile() {
  clearTimeout(saveTimer);
  saving = saving.then(save);
  return saving;
}

async function loadProfile() {
  const owner = profileId;
  if (!owner) return;
  if (localStorage.getItem(scoped(UNSAVED_KEY))) {
    await saveProfile(); // this browser is ahead of the database
    return;
  }
  try {
    const token = await sessionToken();
    if (!token || profileId !== owner) return;
    const rows = await database(`/rest/v1/profiles?select=data&user_id=eq.${owner}`, { token });
    // Signed out, or changed something, while waiting.
    if (profileId !== owner || localStorage.getItem(scoped(UNSAVED_KEY))) return;

    const before = JSON.stringify(shelfData());
    // A new profile starts with the shelf you had before signing in.
    keepCopy(rows.length ? rows[0].data : shelfData(""));
    if (JSON.stringify(shelfData()) !== before) applyProfile();
    if (!rows.length) shelfChanged();
    showProfile();
  } catch {
    showProfile("Couldn't load your profile. Reload to try again.");
  }
}

// collection.js and player.js call this after every change.
shelfChanged = () => {
  if (!session) return;
  edits += 1;
  localStorage.setItem(scoped(UNSAVED_KEY), "1");
  clearTimeout(saveTimer);
  saveTimer = setTimeout(saveProfile, 800);
};

// ---- Signing in and out ----

function showProfile(note) {
  profileButton.hidden = Boolean(session); // signing out is in Settings
  profileNote.textContent = note ?? ""; // only news worth seeing straight away
  document.getElementById("who").textContent = session ? `Signed in as ${session.email}` : "";
  document.getElementById("profile-settings").hidden = !session;
  document.getElementById("settings-button").hidden = !signedIn();
  if (!signedIn() && settingsDialog.open) settingsDialog.close();
  document.getElementById("share-button").hidden = !session || shareLink !== null;
  document.body.classList.toggle("signed-out", !signedIn()); // hides adding albums
  if (!signedIn() && addDialog.open) closeSearch();
  // Signing in or out shows or hides the Spotify button.
  if (accountButton.hidden === signedIn()) showAccount("Playing previews");
}

// Back to the signed-out shelf, leaving nothing of yours playing or logged in.
function leaveProfile(note) {
  clearTimeout(saveTimer);
  // Unsaved changes stay here until you sign in again.
  if (!localStorage.getItem(scoped(UNSAVED_KEY))) {
    for (const key of [ADDED_KEY, REMOVED_KEY, VOLUME_KEY, VINYL_KEY, LOADED_KEY]) {
      localStorage.removeItem(scoped(key));
    }
  }
  session = null;
  profileId = "";
  localStorage.removeItem(SESSION_KEY);
  stopMusic();
  if (tokens) logOut(); // Spotify too: the next person shouldn't get yours
  applyProfile();
  showProfile(note);
}

async function signOut() {
  if (localStorage.getItem(scoped(UNSAVED_KEY))) await saveProfile();
  const unsaved = localStorage.getItem(scoped(UNSAVED_KEY));
  const token = session?.access;
  leaveProfile(unsaved ? "Signed out. Your last change will be saved when you sign in here again." : "");
  try {
    await database("/auth/v1/logout?scope=local", { method: "POST", token });
  } catch {
    // signed out here either way
  }
}

async function enterProfile(createAccount) {
  const body = { email: emailInput.value.trim(), password: passwordInput.value };
  const path = createAccount ? "/auth/v1/signup" : "/auth/v1/token?grant_type=password";
  profileStatus.textContent = createAccount ? "Creating your profile…" : "Signing in…";

  let data;
  try {
    data = await database(path, { method: "POST", body });
  } catch (error) {
    profileStatus.textContent = error.status ? error.message : "Couldn't reach the database.";
    return;
  }
  if (!data.access_token) {
    profileStatus.textContent = "Check your email to confirm the account, then sign in.";
    return;
  }
  stopMusic();
  keepSession(data);
  profileForm.reset();
  profileDialog.close();
  applyProfile();
  showProfile();
  await loadProfile();
}

profileButton.addEventListener("click", () => {
  const ready = profilesSetUp();
  profileStatus.textContent = ready ? "" : "Profiles aren't set up yet: add your Supabase address and key to config.js.";
  for (const field of profileForm.querySelectorAll("input, button[type=submit]")) field.disabled = !ready;
  profileDialog.showModal();
});

profileForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const buttons = profileForm.querySelectorAll("button[type=submit]");
  buttons.forEach((button) => (button.disabled = true));
  await enterProfile(event.submitter?.value === "create");
  buttons.forEach((button) => (button.disabled = false));
});

document.getElementById("profile-cancel").addEventListener("click", () => profileDialog.close());
profileDialog.addEventListener("close", () => (passwordInput.value = ""));

// Pick up changes made on your other devices.
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") loadProfile();
});
window.addEventListener("online", loadProfile);

// Someone signed in or out in another tab.
window.addEventListener("storage", (event) => {
  if (event.key !== SESSION_KEY) return;
  const other = JSON.parse(event.newValue || "null");
  if ((other?.userId ?? "") !== profileId) location.reload();
});

window.addEventListener("DOMContentLoaded", () => {
  // The link in a confirmation email comes back with keys in the address: drop them.
  if (location.hash.includes("access_token")) history.replaceState(null, "", location.pathname);
  showProfile();
  loadProfile();
});
