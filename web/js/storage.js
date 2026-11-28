// Local storage for settings, the run in progress and study sessions (SDD 8: localStorage only).
// Every read and write is wrapped: private windows and full storage must not break the game.

const KEYS = {
  settings: "outbreak-ripple.settings.v1",
  current: "outbreak-ripple.current.v1", // the run (and study session) in progress
  sessions: "outbreak-ripple.sessions.v1", // finished study sessions, kept for re-export
};

const DEFAULT_SETTINGS = { theme: "system", textScale: 100, studyMode: false };

function read(key, fallback) {
  try {
    const text = window.localStorage.getItem(key);
    return text === null ? fallback : JSON.parse(text);
  } catch {
    return fallback;
  }
}

function write(key, value) {
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

/** Settings with defaults filled in. */
export function loadSettings() {
  return { ...DEFAULT_SETTINGS, ...read(KEYS.settings, {}) };
}

export function saveSettings(settings) {
  return write(KEYS.settings, settings);
}

/** The run in progress: {mode, step, seed, turns: [[{card_id, target}]], study} or null. */
export function loadCurrent() {
  return read(KEYS.current, null);
}

export function saveCurrent(current) {
  return write(KEYS.current, current);
}

/** Finished study sessions (export dicts), newest last. */
export function loadSessions() {
  return read(KEYS.sessions, []);
}

export function addSession(exportData) {
  const sessions = loadSessions().filter(
    (item) => item.participant_code !== exportData.participant_code);
  sessions.push(exportData);
  return write(KEYS.sessions, sessions);
}

/** Remove everything this app stored on the device. */
export function clearAll() {
  for (const key of Object.values(KEYS)) write(key, null);
}
