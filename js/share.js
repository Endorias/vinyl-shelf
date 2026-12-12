// View-only links to a shelf (run supabase/sharing.sql once to switch this on).
// A link is this site plus ?shelf=<a random id>. Whoever has it sees your albums
// and nothing else about you, and can't change them.

const shareDialog = document.getElementById("share-dialog");
const shareInput = document.getElementById("share-link");
const shareStatus = document.getElementById("share-status");
const shareMain = document.getElementById("share-main");
const shareStop = document.getElementById("share-stop");
let shareId = null; // your own link's id, if your shelf is shared

// ---- Sharing your shelf ----

const linkTo = (id) => `${location.origin}${location.pathname}?shelf=${id}`;

function showShare(status = "") {
  shareInput.hidden = shareStop.hidden = !shareId;
  shareInput.value = shareId ? linkTo(shareId) : "";
  shareMain.textContent = shareId ? "Copy link" : "Create link";
  shareStatus.textContent = status;
}

// Read, or with a PATCH change, the link id on your own row.
async function myShareId(options) {
  const token = await sessionToken();
  if (!token) throw new Error("Please sign in again.");
  const rows = await database(`/rest/v1/profiles?select=share_id&user_id=eq.${profileId}`, { token, ...options });
  if (!rows.length) throw new Error("Your shelf isn't saved yet. Try again in a moment.");
  return rows[0].share_id;
}

async function whileBusy(work) {
  shareMain.disabled = shareStop.disabled = true;
  try {
    await work();
    shareMain.disabled = shareStop.disabled = false;
  } catch (error) {
    const missing = error.message.includes("share_id");
    shareStatus.textContent = missing
      ? "Sharing isn't switched on yet: run supabase/sharing.sql in Supabase."
      : `Couldn't do that: ${error.message}`;
    shareMain.disabled = shareStop.disabled = missing;
  }
}

document.getElementById("share-button").addEventListener("click", () => {
  shareId = null;
  showShare("Checking…");
  shareDialog.showModal();
  whileBusy(async () => {
    await saveProfile(); // the link shows what's saved, so save first
    shareId = await myShareId();
    showShare();
  });
});

shareMain.addEventListener("click", () => {
  if (shareId) {
    navigator.clipboard.writeText(shareInput.value).then(
      () => (shareStatus.textContent = "Link copied."),
      () => {
        shareInput.select();
        shareStatus.textContent = "Press Ctrl+C to copy it.";
      }
    );
    return;
  }
  whileBusy(async () => {
    const options = { method: "PATCH", body: { share_id: crypto.randomUUID() }, prefer: "return=representation" };
    shareId = await myShareId(options);
    showShare("Link ready. Copy it and send it to someone.");
  });
});

shareStop.addEventListener("click", () =>
  whileBusy(async () => {
    await myShareId({ method: "PATCH", body: { share_id: null }, prefer: "return=representation" });
    shareId = null;
    showShare("Sharing is off. The old link no longer works.");
  })
);

// ---- Looking at someone else's shelf ----

// It is someone else's data: keep only things shaped like albums from the search.
const isAlbum = (record) =>
  typeof record?.title === "string" &&
  typeof record.artist === "string" &&
  typeof record.cover === "string" &&
  /^($|https:\/\/[a-z0-9.-]+\.(scdn\.co|spotifycdn\.com|mzstatic\.com)\/)/.test(record.cover) &&
  typeof record.sides === "object" &&
  record.sides !== null &&
  Object.values(record.sides).every((tracks) =>
    Array.isArray(tracks) && tracks.every((track) => Array.isArray(track) && track.every((part) => typeof part === "string")));

async function openSharedShelf() {
  const count = document.getElementById("count");
  document.body.classList.add("viewing");
  document.querySelector("h1").textContent = "Shared shelf";
  document.getElementById("own-shelf").hidden = false;
  count.textContent = "Loading…";

  const gone = "This link doesn't work. The owner may have stopped sharing.";
  if (!profilesSetUp() || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(shareLink)) {
    count.textContent = gone;
    return;
  }
  try {
    const theirs = await database("/rest/v1/rpc/shared_shelf", { method: "POST", body: { link: shareLink } });
    if (!theirs) {
      count.textContent = gone;
      return;
    }
    const removed = new Set(Array.isArray(theirs.removed) ? theirs.removed : []);
    const added = Array.isArray(theirs.added) ? theirs.added.filter(isAlbum) : [];
    sharedRecords = [...records, ...added].filter((record) => !removed.has(recordKey(record)));
    renderShelf();
  } catch {
    count.textContent = "Couldn't open this shelf. Check your connection and reload.";
  }
}

if (shareLink !== null) openSharedShelf();
