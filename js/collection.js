// What's on your shelf: the records in records.js, plus the albums you added
// by searching, minus the ones you removed. Changes are saved in this browser,
// and to your profile when you are signed in (see profile.js).

const ADDED_KEY = "vinylShelf.added";
const REMOVED_KEY = "vinylShelf.removed";

let profileId = ""; // whose shelf this is; "" when nobody is signed in
let shelfChanged = () => {}; // profile.js saves to the database

// A share link (see share.js) shows someone else's shelf instead, to look at only.
const shareLink = new URLSearchParams(location.search).get("shelf");
let sharedRecords = shareLink === null ? null : [];

const scoped = (key, owner = profileId) => (owner ? `${key}.${owner}` : key);

const recordKey = (record) => `${record.artist}|${record.title}`.toLowerCase();

function readList(key, owner) {
  try {
    const list = JSON.parse(localStorage.getItem(scoped(key, owner)));
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

function saveList(key, list) {
  localStorage.setItem(scoped(key), JSON.stringify(list));
  shelfChanged();
}

function collection() {
  if (sharedRecords) return sharedRecords;
  const removed = new Set(readList(REMOVED_KEY));
  return [...records, ...readList(ADDED_KEY)].filter((record) => !removed.has(recordKey(record)));
}

const onShelf = (record) => collection().some((other) => recordKey(other) === recordKey(record));

function addRecord(record) {
  if (onShelf(record)) return;
  const key = recordKey(record);
  saveList(REMOVED_KEY, readList(REMOVED_KEY).filter((other) => other !== key));
  if (!onShelf(record)) saveList(ADDED_KEY, [...readList(ADDED_KEY), record]);
}

function removeRecord(record) {
  const key = recordKey(record);
  saveList(ADDED_KEY, readList(ADDED_KEY).filter((other) => recordKey(other) !== key));
  if (records.some((other) => recordKey(other) === key)) {
    saveList(REMOVED_KEY, [...readList(REMOVED_KEY), key]);
  }
}
