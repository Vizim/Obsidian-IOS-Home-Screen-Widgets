// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: deep-purple; icon-glyph: check-square;

// Vault Widgets
// Interactive Home Screen widgets for an Obsidian vault, built with Scriptable.
// Tick tasks and habits and log numbers from the Home Screen. Everything is read from and written
// to plain markdown files in your vault. No account, no server, nothing leaves the phone.
//
// Setup
//   1. In Scriptable: Settings > File Bookmarks > add your vault folder and name it "Obsidian".
//   2. Run this script once and choose "Create settings note". It adds Widget.md to the vault.
//      Edit that note to list your habits, numbers and options.
//   3. Add a Scriptable widget, pick this script, set "When Interacting" to "Run Script",
//      and type a card name into Parameter.
//
// Cards (the widget's Parameter)
//   todo | habits | week | consistency | numbers | upcoming
//   With no parameter: large shows To do, medium shows Habits, small shows Numbers.
//   "consistency year" shows a full year on the large size.
//   Add a hex to recolour one widget: "week #22c55e".
//
// Daily notes are found using Obsidian's own Daily notes settings (folder and date format).
//
// Where things live in the vault
//   Tasks    "- [ ]" lines in your daily notes, plus dated or priority tasks in the notes you list.
//   Habits   properties at the top of each daily note, for example "gym: true".
//   Numbers  properties too, for example "weight: 181.4".
//
// See-through look (measured for the iPhone 17 Pro screen only): run the script, choose
// "Set wallpaper", pick a screenshot of an empty Home Screen page, then add the widget's position
// to its Parameter, for example "habits bottom".
//   small:  top-left | top-right | middle-left | middle-right | bottom-left | bottom-right
//   medium: top | middle | bottom          large: top | bottom

// ---------------------------------------------------------------- settings

// Name of the File Bookmark that points at your vault folder.
const BOOKMARK = "Obsidian";
// The note in the vault that lists habits, numbers and options. Path from the vault root.
const SETTINGS_NOTE = "Widget.md";
// "widget": taps change the note in place. If taps do nothing on your phone, set this to "app":
// a tap then opens Scriptable for a moment to make the change.
const TAPS = "widget";
// Obsidian's settings folder inside the vault. Only change this if you renamed it in Obsidian.
const OBSIDIAN_FOLDER = ".obsidian";

const REFRESH_MINUTES = 15;
// Open tasks in daily notes are carried forward this many days.
const CARRY_DAYS = 7;
// How far back the heatmap and streak look.
const HISTORY_WEEKS = 52;
const STREAK_LOOKBACK_DAYS = 364;
// How dark the wallpaper piece behind a see-through widget is tinted, 0 to 1.
const WALLPAPER_TINT = 0;
// Upcoming card: a calendar name to show only that one, or "" for all.
const CALENDAR_NAME = "";
const UPCOMING_DAYS = 45;

// Card colours.
const C = {
  bg: "#0e0e11", border: "#2a2a35", text: "#e5e5e5", soft: "#c4c4d0", mute: "#6b6b7a", dim: "#3a3a48",
  inset: "#13131a", track: "#1a1a23", ink: "#0a0a0b",
  late: "#f87171", lateBg: "#2a1414", today: "#facc15", carried: "#38bdf8", prio: "#f97316", note: "#38bdf8",
};

// Short icon names for the settings note -> SF Symbol. Any SF Symbol name also works there.
const ICONS = {
  dumbbell: "dumbbell", terminal: "terminal", activity: "waveform.path.ecg", users: "person.2", book: "book",
  droplets: "drop", moon: "moon", heart: "heart", brush: "paintbrush", music: "music.note", coffee: "cup.and.saucer",
  sun: "sun.max", pill: "pills", footprints: "figure.walk", brain: "brain", pen: "pencil", leaf: "leaf",
  bike: "bicycle", utensils: "fork.knife", languages: "character.bubble", wallet: "creditcard", smile: "face.smiling",
  star: "star", water: "drop", bed: "bed.double", sprout: "leaf", laptop: "laptopcomputer", graduation: "graduationcap",
  palette: "paintpalette", phone: "phone", cart: "cart", dog: "pawprint", cat: "pawprint", apple: "applelogo",
  nosmoke: "nosign", bath: "bathtub",
};

const CACHE_FILE = "vault-widgets-cache.json";
// Where a tap on a card title goes. Filled in from the settings note.
const OPEN = { url: "obsidian://open" };

// ---------------------------------------------------------------- dates

const DAYS = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
const WEEK_LABELS = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"];

function isoDate(d) {
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
function parseIso(s) {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
}
function addDays(iso, n) {
  const d = parseIso(iso);
  d.setDate(d.getDate() + n);
  return isoDate(d);
}
function daysBetween(a, b) {
  return Math.round((parseIso(b).getTime() - parseIso(a).getTime()) / 86400000);
}
// Mon=0 .. Sun=6.
function dayIndexOf(d) {
  const dow = d.getDay();
  return dow === 0 ? 6 : dow - 1;
}
function mondayOf(d) {
  const m = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  m.setDate(m.getDate() - dayIndexOf(d));
  return m;
}
function weekKeyOf(d) {
  return isoDate(mondayOf(d));
}

// ---------------------------------------------------------------- tasks

const TASK_RE = /^\s*[-*+]\s+\[([ xX])\]\s+(.*)$/;
const DUE_RE = /(?:^|\s)due:(\S+)/i;
const BANG_RE = /(?:^|\s)(!{1,2})(?=\s|$)/;
// The Tasks plugin's markers, written as code points: calendar = due, triangles = priority.
const TASKS_DUE_RE = /\u{1F4C5}\uFE0F?\s*(\d{4}-\d{2}-\d{2})/u;
const TASKS_HIGH_RE = /[\u{1F53A}\u23EB]\uFE0F?/u;
const TASKS_MED_RE = /\u{1F53C}\uFE0F?/u;
const TASKS_LOW_RE = /[\u{1F53D}\u23EC]\uFE0F?/gu;
// Created, start, scheduled, done and cancelled dates are not shown on the card.
const TASKS_DATES_RE = /[\u2795\u{1F6EB}\u23F3\u2705\u274C]\uFE0F?\s*\d{4}-\d{2}-\d{2}/gu;
const DONE_STAMP_RE = /\s*\u2705\uFE0F?\s*\d{4}-\d{2}-\d{2}/u;
// Dataview inline fields.
const DV_DUE_RE = /\[due::\s*(\d{4}-\d{2}-\d{2})\s*\]/i;
const DV_PRIO_RE = /\[priority::\s*(highest|high|medium)\s*\]/i;
const WEEKDAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const BUCKET_ORDER = ["overdue", "today", "priority", "carried", "open"];
const BUCKET_LABEL = { overdue: "Overdue", today: "Due today", priority: "Priority", carried: "Carried over", open: "Open" };

function resolveDue(token, today) {
  const t = token.toLowerCase();
  if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return t;
  if (t === "today") return today;
  if (t === "tomorrow" || t === "tmr") return addDays(today, 1);
  const wd = WEEKDAYS.findIndex((w) => t.startsWith(w));
  if (wd < 0) return null;
  return addDays(today, (wd - parseIso(today).getDay() + 7) % 7);
}

// One task per "- [ ]" line. Due dates and priority are read in three spellings:
//   due:2026-12-24  due:fri  !  !!          (plain text)
//   the Tasks plugin's calendar and priority symbols
//   [due:: 2026-12-24]  [priority:: high]   (Dataview)
function parseTasks(text, source, today) {
  const out = [];
  let fenced = false;
  text.split("\n").forEach((raw, line) => {
    if (/^\s*(```|~~~)/.test(raw)) {
      fenced = !fenced;
      return;
    }
    if (fenced) return;
    const m = TASK_RE.exec(raw.replace(/\r$/, ""));
    if (!m) return;
    let body = m[2];
    let due = null;
    const dm = DUE_RE.exec(body);
    if (dm) {
      due = resolveDue(dm[1], today);
      if (due) body = body.replace(dm[0], " ");
    }
    for (const re of [TASKS_DUE_RE, DV_DUE_RE]) {
      const em = re.exec(body);
      if (!em) continue;
      if (!due) due = em[1];
      body = body.replace(em[0], " ");
    }
    let priority = 0;
    const bm = BANG_RE.exec(body);
    if (bm) {
      priority = bm[1].length === 2 ? 2 : 1;
      body = body.replace(bm[0], " ");
    }
    if (TASKS_HIGH_RE.test(body)) priority = Math.max(priority, 2);
    else if (TASKS_MED_RE.test(body)) priority = Math.max(priority, 1);
    const pm = DV_PRIO_RE.exec(body);
    if (pm) {
      priority = Math.max(priority, pm[1].toLowerCase() === "medium" ? 1 : 2);
      body = body.replace(pm[0], " ");
    }
    body = body.replace(TASKS_HIGH_RE, " ").replace(TASKS_MED_RE, " ").replace(TASKS_LOW_RE, " ").replace(TASKS_DATES_RE, " ");
    out.push({ line, raw, text: body.replace(/\s+/g, " ").trim(), done: m[1] !== " ", due, priority, source });
  });
  return out;
}

function headingsOf(text) {
  const out = [];
  let fenced = false;
  let current = "";
  for (const raw of text.split("\n")) {
    if (/^\s*(```|~~~)/.test(raw)) fenced = !fenced;
    else if (!fenced) {
      const m = /^\s{0,3}#{1,6}\s+(.*?)\s*#*\s*$/.exec(raw);
      if (m) current = m[1].replace(/[*_`]/g, "").trim();
    }
    out.push(current);
  }
  return out;
}

function bucketOf(task, today) {
  if (task.due && task.due < today) return "overdue";
  if (task.due === today) return "today";
  if (task.priority > 0) return "priority";
  if (task.source.kind !== "page" && task.source.id < today) return "carried";
  return "open";
}

function rankTasks(tasks, today) {
  const groups = {};
  for (const t of tasks) {
    if (t.done) continue;
    const b = bucketOf(t, today);
    (groups[b] = groups[b] || []).push(t);
  }
  const key = (t) => (t.source.kind === "page" ? "" : t.source.id);
  const cmp = (a, b) =>
    b.priority - a.priority ||
    (a.due || "9999").localeCompare(b.due || "9999") ||
    key(b).localeCompare(key(a)) ||
    a.line - b.line;
  return BUCKET_ORDER.filter((b) => groups[b]).map((b) => ({ bucket: b, tasks: groups[b].sort(cmp) }));
}

// Daily notes give every open task from the last carryDays days.
// Other notes give only tasks with a due date or a priority.
function collectHomeTasks(input) {
  const since = addDays(input.today, -input.carryDays);
  const all = [];
  for (const d of input.days) {
    if (d.date < since || d.date > input.today) continue;
    all.push(...parseTasks(d.text, { kind: "day", id: d.date, title: d.date }, input.today));
  }
  for (const p of input.pages) {
    const tasks = parseTasks(p.text, { kind: "page", id: p.slug, vault: "", title: p.title }, input.today);
    all.push(...tasks.filter((t) => t.due || t.priority > 0));
  }
  return rankTasks(all, input.today);
}

function toggleTaskLine(text, line) {
  const lines = text.split("\n");
  const raw = lines[line];
  if (raw === undefined) return text;
  const m = /^(\s*[-*+]\s+\[)([ xX])(\].*)$/.exec(raw);
  if (!m) return text;
  lines[line] = `${m[1]}${m[2] === " " ? "x" : " "}${m[3]}`;
  return lines.join("\n");
}

function dueLabel(due, today) {
  const diff = daysBetween(today, due);
  if (diff < 0) return diff === -1 ? "YESTERDAY" : `${-diff}D LATE`;
  if (diff === 0) return "TODAY";
  if (diff === 1) return "TOMORROW";
  const d = parseIso(due);
  if (diff < 7) return DAYS[d.getDay()];
  return `${MONTHS[d.getMonth()]} ${d.getDate()}`;
}

function carriedLabel(date, today) {
  const diff = daysBetween(date, today);
  if (diff === 1) return "FROM YESTERDAY";
  const d = parseIso(date);
  if (diff < 7) return `FROM ${DAYS[d.getDay()]}`;
  return `FROM ${MONTHS[d.getMonth()]} ${d.getDate()}`;
}

function pillFor(task, today) {
  if (task.due && task.due < today) return { text: dueLabel(task.due, today), color: C.late, bg: C.lateBg };
  if (task.due === today) return { text: "TODAY", color: C.today };
  if (task.due) return { text: dueLabel(task.due, today), color: C.soft };
  if (task.priority > 0) return { text: task.priority === 2 ? "!!" : "!", color: C.prio };
  if (task.source.kind !== "page" && task.source.id < today) return { text: carriedLabel(task.source.id, today), color: C.carried };
  return null;
}

function sourceLabel(task) {
  return task.source.kind === "page" ? task.source.title : "Daily note";
}
// Second line of a To do row: the section heading when the note has one.
function contextLabel(task) {
  if (!task.heading) return sourceLabel(task);
  return task.source.kind === "day" ? task.heading : `${sourceLabel(task)} · ${task.heading}`;
}

function hashLine(s) {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

// ---------------------------------------------------------------- habits

function isChecked(weeks, weekKey, dayIdx, habitId) {
  return !!(weeks[weekKey] && weeks[weekKey][`${dayIdx}_${habitId}`]);
}

function countForDay(weeks, weekKey, dayIdx) {
  const week = weeks[weekKey];
  if (!week) return 0;
  const prefix = `${dayIdx}_`;
  return Object.keys(week).filter((k) => k.startsWith(prefix) && week[k]).length;
}

function weekCompletion(habits, weeks, weekKey) {
  const done = habits.reduce((n, h) => {
    const checks = [0, 1, 2, 3, 4, 5, 6].filter((d) => isChecked(weeks, weekKey, d, h.id)).length;
    return n + Math.min(checks, h.target);
  }, 0);
  const target = habits.reduce((n, h) => n + h.target, 0);
  return { done, target, pct: target ? Math.round((done / target) * 100) : 0 };
}

function computeStreak(isActive, today, lookback) {
  let streak = 0;
  for (let back = 0; back < lookback; back++) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - back);
    if (isActive(d)) streak++;
    else if (back !== 0) break;
  }
  return streak;
}

// A markdown table row as its cells.
function splitRow(line) {
  const cells = [];
  let cur = "";
  const body = line.trim().replace(/^\|/, "").replace(/\|$/, "");
  for (let i = 0; i < body.length; i++) {
    if (body[i] === "\\" && body[i + 1] === "|") {
      cur += "\\|";
      i++;
    } else if (body[i] === "|") {
      cells.push(cur.trim());
      cur = "";
    } else cur += body[i];
  }
  cells.push(cur.trim());
  return cells;
}

// ---------------------------------------------------------------- properties and the settings note

// The block between the two "---" lines at the top of a note.
const FM_RE = /^---[ \t]*\r?\n(?:([\s\S]*?)\r?\n)?---[ \t]*(\r?\n|$)/;

// Simple "key: value" properties, keys lower-cased. Lists and nested values are left alone.
function readProps(text) {
  const out = {};
  const m = FM_RE.exec(text || "");
  if (!m || !m[1]) return out;
  for (const line of m[1].split(/\r?\n/)) {
    const km = /^([^\s:#-][^:]*?)\s*:\s*(.*)$/.exec(line);
    if (km) out[km[1].trim().toLowerCase()] = km[2].trim().replace(/^(["'])(.*)\1$/, "$2");
  }
  return out;
}

// Set one property, touching only its own line. Adds the block when the note has none.
function setProp(text, key, value) {
  const src = text || "";
  const m = FM_RE.exec(src);
  if (!m) return `---\n${key}: ${value}\n---\n${src}`;
  const lines = m[1] ? m[1].split(/\r?\n/) : [];
  const want = key.trim().toLowerCase();
  const at = lines.findIndex((l) => {
    const km = /^([^\s:#-][^:]*?)\s*:/.exec(l);
    return km && km[1].trim().toLowerCase() === want;
  });
  if (at >= 0) lines[at] = `${/^([^:]*?)\s*:/.exec(lines[at])[1]}: ${value}`;
  else lines.push(`${key}: ${value}`);
  return `---\n${lines.join("\n")}\n---${m[2]}${src.slice(m[0].length)}`;
}

function isOn(v) {
  if (v === undefined || v === null) return false;
  const s = String(v).trim().toLowerCase();
  return ["true", "yes", "y", "x", "done"].includes(s) || Number(s) > 0;
}
function toNumber(v) {
  if (v === undefined || v === null || String(v).trim() === "") return null;
  const n = Number(String(v).replace(/,/g, ""));
  return Number.isFinite(n) ? n : null;
}

const SETTINGS_TEMPLATE = `# Widget settings

This note controls the Home Screen widgets. Edit the tables, then tap the refresh arrows on a widget.

## Habits

One row per habit. "Property" is the name used at the top of each daily note, for example \`gym: true\`.
"Weekly goal" is how many days a week you are aiming for.

| Habit | Property | Icon | Weekly goal |
| --- | --- | --- | --- |
| Gym | gym | dumbbell | 4 |
| Read | read | book | 7 |
| Outside | outside | sun | 5 |

## Numbers

Things you log as a number in the daily note. Type "total" adds up over the day (calories).
Type "measure" is a reading that carries on from the last one (weight). The first measure is charted.

| Name | Property | Unit | Step | Type |
| --- | --- | --- | --- | --- |
| Calories | calories | kcal | 100 | total |
| Weight | weight | lb | 0.2 | measure |
| Protein | protein | g | 10 | total |

## Task notes

Daily notes are always included. List other notes or folders here to pull in their tasks that
have a due date or a priority.

- Projects/

## Options

Leave the two daily note lines empty to use whatever Obsidian's own Daily notes settings say.

- Daily notes folder:
- Daily note format:
- Accent: #f97316
- Vault name:
- Numbers title: Numbers
- Numbers habit:
- Stamp done date: no
`;

// Read the settings note. Anything missing falls back to a default.
function parseSettings(text) {
  const s = {
    habits: [], numbers: [], taskNotes: [], dailyFolder: "", dailyFormat: "YYYY-MM-DD", accent: "#f97316",
    vaultName: "", numbersTitle: "Numbers", numbersHabit: "", doneDate: false,
  };
  const lines = (text || "").split("\n");
  const heads = headingsOf(text || "").map((h) => h.toLowerCase());
  const seenHeader = {};
  lines.forEach((raw, i) => {
    const sec = heads[i];
    const line = raw.replace(/\r$/, "");
    if (/^\s*\|/.test(line) && (sec === "habits" || sec === "numbers")) {
      if (/^[\s|:-]+$/.test(line)) return;
      if (!seenHeader[sec]) {
        seenHeader[sec] = true;
        return;
      }
      const c = splitRow(line);
      if (!c[0]) return;
      const prop = (c[1] || c[0]).trim();
      if (sec === "habits") {
        const icon = (c[2] || "").trim().toLowerCase();
        if (icon && !ICONS[icon]) ICONS[icon] = icon;
        const goal = Math.round(Number(c[3]));
        s.habits.push({ id: prop.toLowerCase(), prop, label: c[0].trim().toUpperCase(), icon, target: goal >= 1 && goal <= 7 ? goal : 7 });
      } else {
        const step = Number(c[3]);
        s.numbers.push({ id: prop.toLowerCase(), prop, name: c[0].trim(), unit: (c[2] || "").trim(), step: step > 0 ? step : 1, total: !/measure/i.test(c[4] || "total") });
      }
      return;
    }
    const li = /^\s*[-*+]\s+(.*)$/.exec(line);
    if (!li) return;
    if (sec === "task notes") {
      const path = li[1].trim().replace(/^\[\[|\]\]$/g, "").replace(/^\/+/, "");
      if (path) s.taskNotes.push(path);
    } else if (sec === "options") {
      const kv = /^([^:]+):\s*(.*)$/.exec(li[1]);
      if (!kv) return;
      const key = kv[1].trim().toLowerCase();
      const val = kv[2].trim();
      if (key === "daily notes folder" && val) {
        // "/" means the top level of the vault.
        s.dailyFolder = val.replace(/^\/+|\/+$/g, "");
        s.folderSet = true;
      } else if (key === "daily note format" && val) {
        s.dailyFormat = val;
        s.formatSet = true;
      }
      else if (key === "accent" && HEX_RE.test(val)) s.accent = val.toLowerCase();
      else if (key === "vault name") s.vaultName = val;
      else if (key === "numbers title" && val) s.numbersTitle = val;
      else if (key === "numbers habit") s.numbersHabit = val.toLowerCase();
      else if (key === "stamp done date") s.doneDate = /^(yes|true|on)$/i.test(val);
    }
  });
  return s;
}

// Obsidian's date formats: YYYY YY MMMM MMM MM M Do DD D dddd ddd dd, with [text] kept as written.
// Slashes make folders: "YYYY/MM/YYYY-MM-DD".
const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
function formatDay(iso, format) {
  const [y, m, d] = iso.split("-");
  const mi = Number(m) - 1;
  const dn = Number(d);
  const dow = parseIso(iso).getDay();
  const ord = dn % 10 === 1 && dn !== 11 ? "st" : dn % 10 === 2 && dn !== 12 ? "nd" : dn % 10 === 3 && dn !== 13 ? "rd" : "th";
  const map = {
    YYYY: y, YY: y.slice(2), MMMM: MONTH_NAMES[mi], MMM: MONTH_NAMES[mi].slice(0, 3), MM: m, M: String(mi + 1),
    Do: `${dn}${ord}`, DD: d, D: String(dn), dddd: DAY_NAMES[dow], ddd: DAY_NAMES[dow].slice(0, 3), dd: DAY_NAMES[dow].slice(0, 2),
  };
  return format.replace(/\[([^\]]*)\]|YYYY|YY|MMMM|MMM|MM|M|Do|DD|D|dddd|ddd|dd/g, (t, literal) => (literal !== undefined ? literal : map[t]));
}
function dailyRel(iso, settings) {
  return `${settings.dailyFolder ? settings.dailyFolder + "/" : ""}${formatDay(iso, settings.dailyFormat)}.md`;
}

// ---------------------------------------------------------------- vault files

const VAULT = { fm: null, cloud: null, root: null };

function openVault() {
  if (VAULT.root) return VAULT.root;
  const fm = FileManager.local();
  if (!fm.bookmarkExists(BOOKMARK)) throw new Error("NO_BOOKMARK");
  VAULT.fm = fm;
  try {
    VAULT.cloud = FileManager.iCloud();
  } catch (e) {
    VAULT.cloud = null;
  }
  VAULT.root = fm.bookmarkedPath(BOOKMARK);
  return VAULT.root;
}
function vaultPath(rel) {
  let p = openVault();
  for (const part of rel.split("/").filter(Boolean)) p = VAULT.fm.joinPath(p, part);
  return p;
}
function parentRel(rel) {
  return rel.split("/").filter(Boolean).slice(0, -1).join("/");
}

// A note that is in iCloud but not on the phone yet shows up as a hidden ".name.icloud" file.
function isOffloaded(rel) {
  const parts = rel.split("/").filter(Boolean);
  const name = parts.pop();
  try {
    return VAULT.fm.fileExists(VAULT.fm.joinPath(vaultPath(parts.join("/")), `.${name}.icloud`));
  } catch (e) {
    return false;
  }
}

// The text of a note, or null when there is no such note. With wait, a note still in iCloud is
// downloaded first; without it such a note is skipped so a widget run stays quick.
async function readNote(rel, wait) {
  const path = vaultPath(rel);
  const fm = VAULT.fm;
  const c = VAULT.cloud;
  let pending = isOffloaded(rel);
  if (!pending && !fm.fileExists(path)) return null;
  if (!pending && c) {
    try {
      pending = c.isFileStoredIniCloud(path) && !c.isFileDownloaded(path);
    } catch (e) {}
  }
  if (pending) {
    if (!wait || !c) return null;
    try {
      await c.downloadFileFromiCloud(path);
    } catch (e) {
      return null;
    }
  }
  try {
    const s = fm.readString(path);
    return typeof s === "string" ? s : null;
  } catch (e) {
    return null;
  }
}

// Change a note. The note is read fresh, passed to edit, and written back only when edit returns
// different text. A note that exists but cannot be read is never overwritten.
async function editNote(rel, edit, create) {
  const path = vaultPath(rel);
  const fm = VAULT.fm;
  const text = await readNote(rel, true);
  if (text === null) {
    if (!create || fm.fileExists(path) || isOffloaded(rel)) return false;
    const dir = parentRel(rel);
    if (dir && !fm.fileExists(vaultPath(dir))) fm.createDirectory(vaultPath(dir), true);
  }
  const next = edit(text === null ? "" : text);
  if (typeof next !== "string" || next === text) return false;
  fm.writeString(path, next);
  return true;
}

// Markdown notes named in the settings, files or folders, at most 80.
function taskNoteFiles(settings) {
  const out = [];
  const fm = VAULT.fm;
  const walk = (rel, depth) => {
    if (out.length >= 80) return;
    let path;
    try {
      path = vaultPath(rel);
    } catch (e) {
      return;
    }
    if (fm.fileExists(path) && fm.isDirectory(path)) {
      if (depth > 3) return;
      for (const name of fm.listContents(path).sort()) {
        if (name.startsWith(".")) continue;
        walk(`${rel.replace(/\/+$/, "")}/${name}`, depth + 1);
      }
    } else if (/\.md$/i.test(rel)) {
      if (fm.fileExists(path) && !out.includes(rel)) out.push(rel);
    } else if (depth === 0 && fm.fileExists(path + ".md")) out.push(rel + ".md");
  };
  for (const entry of settings.taskNotes) walk(entry, 0);
  return out;
}

// ---------------------------------------------------------------- loading the vault

// The settings note, with the daily note folder and format filled in from Obsidian's own
// Daily notes settings when the note leaves them empty.
async function loadSettings() {
  const text = await readNote(SETTINGS_NOTE, true);
  const settings = parseSettings(text || "");
  settings.missing = text === null;
  if (!settings.folderSet || !settings.formatSet) {
    let own = null;
    try {
      own = JSON.parse((await readNote(`${OBSIDIAN_FOLDER}/daily-notes.json`, true)) || "null");
    } catch (e) {}
    if (own && !settings.folderSet && typeof own.folder === "string") settings.dailyFolder = own.folder.replace(/^\/+|\/+$/g, "");
    if (own && !settings.formatSet && typeof own.format === "string" && own.format.trim()) settings.dailyFormat = own.format.trim();
  }
  return settings;
}

function cachePath() {
  const fm = FileManager.local();
  return fm.joinPath(fm.documentsDirectory(), CACHE_FILE);
}
function readCache() {
  try {
    const fm = FileManager.local();
    return fm.fileExists(cachePath()) ? JSON.parse(fm.readString(cachePath())) : null;
  } catch (e) {
    return null;
  }
}
// Only the day-by-day history of habit and number values is kept between runs. Note text never is.
function writeCache(snap) {
  try {
    FileManager.local().writeString(cachePath(), JSON.stringify({ histKey: snap.histKey, hist: snap.hist, series: snap.series }));
  } catch (e) {}
}

// The last two weeks are read on every run. Older days are read once a day and remembered.
const LIVE_DAYS = 14;

// Everything the cards need, read straight from the vault.
async function loadSnapshot(now, old, wait) {
  openVault();
  const today = isoDate(now);
  const settings = await loadSettings();
  OPEN.url = settings.vaultName ? `obsidian://open?vault=${encodeURIComponent(settings.vaultName)}` : "obsidian://open";
  const props = settings.habits.map((h) => h.id).concat(settings.numbers.map((n) => n.id));
  const pick = (text) => {
    const all = readProps(text);
    const out = {};
    for (const p of props) if (all[p] !== undefined && all[p] !== "") out[p] = all[p];
    return out;
  };

  const days = {};
  const notes = {};
  for (let i = 0; i < LIVE_DAYS; i++) {
    const date = addDays(today, -i);
    const text = await readNote(dailyRel(date, settings), true);
    if (text === null) continue;
    days[date] = pick(text);
    if (i <= CARRY_DAYS && text.trim()) notes[date] = text;
  }
  const histKey = [today, settings.dailyFolder, settings.dailyFormat, props.join(",")].join("|");
  let hist = old && old.histKey === histKey && old.hist ? old.hist : null;
  if (!hist) {
    hist = {};
    for (let i = LIVE_DAYS; i < STREAK_LOOKBACK_DAYS; i++) {
      const date = addDays(today, -i);
      const text = await readNote(dailyRel(date, settings), !!wait);
      if (text !== null) hist[date] = pick(text);
    }
  }
  for (const date of Object.keys(hist)) if (!days[date]) days[date] = hist[date];

  const weeks = {};
  const series = {};
  for (const n of settings.numbers) series[n.id] = [];
  for (const date of Object.keys(days).sort()) {
    const d = parseIso(date);
    for (const h of settings.habits) {
      if (!isOn(days[date][h.id])) continue;
      const wk = weekKeyOf(d);
      (weeks[wk] = weeks[wk] || {})[`${dayIndexOf(d)}_${h.id}`] = true;
    }
    for (const n of settings.numbers) {
      const v = toNumber(days[date][n.id]);
      if (v !== null) series[n.id].push({ date, value: v });
    }
  }

  const pages = [];
  for (const rel of taskNoteFiles(settings)) {
    const text = await readNote(rel, true);
    if (text === null || !/\[ \]/.test(text)) continue;
    pages.push({ slug: rel, title: rel.split("/").pop().replace(/\.md$/i, ""), text });
  }

  return { at: now.getTime(), today, settings, notes, noteDays: Object.keys(days), weeks, habits: settings.habits, numbers: settings.numbers, series, pages, hist, histKey };
}

// Turn a snapshot into what the cards draw.
function buildView(snap, now) {
  const today = isoDate(now);
  const groups = collectHomeTasks({
    today, carryDays: CARRY_DAYS,
    days: Object.keys(snap.notes).map((date) => ({ date, text: snap.notes[date] })),
    pages: snap.pages || [],
  });
  // Tag each task with the heading it sits under in its note.
  const heads = {};
  for (const g of groups) {
    for (const t of g.tasks) {
      const src = t.source;
      const key = `${src.kind}|${src.id}`;
      if (!heads[key]) {
        const page = src.kind === "page" ? (snap.pages || []).find((x) => x.slug === src.id) : null;
        heads[key] = headingsOf(src.kind === "page" ? (page ? page.text : "") : snap.notes[src.id] || "");
      }
      t.heading = heads[key][t.line] || "";
    }
  }
  const openCount = groups.reduce((n, g) => n + g.tasks.length, 0);
  const lateCount = groups.filter((g) => g.bucket === "overdue").reduce((n, g) => n + g.tasks.length, 0);
  const weekKey = weekKeyOf(now);
  const dayIdx = dayIndexOf(now);
  const habits = snap.habits.map((h) => ({ ...h, on: isChecked(snap.weeks, weekKey, dayIdx, h.id) }));
  const noteSet = new Set(snap.noteDays);
  // A day counts toward the streak when at least one habit was ticked.
  const streak = computeStreak((d) => countForDay(snap.weeks, weekKeyOf(d), dayIndexOf(d)) > 0, now, STREAK_LOOKBACK_DAYS);
  const monday = mondayOf(now);
  const week = [0, 1, 2, 3, 4, 5, 6].map((i) => {
    const date = isoDate(new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i));
    return { label: WEEK_LABELS[i], count: countForDay(snap.weeks, weekKey, i), target: snap.habits.length, hasNote: noteSet.has(date), isToday: date === today, isFuture: date > today };
  });
  const grid = snap.habits.map((h) => {
    const days = [0, 1, 2, 3, 4, 5, 6].map((d) => isChecked(snap.weeks, weekKey, d, h.id));
    return { ...h, days, count: days.filter(Boolean).length };
  });
  // A year of days for the consistency card, oldest first, in whole Monday-to-Sunday weeks.
  const heatDays = [];
  const habitWeeks = snap.habits.map(() => []);
  for (let wk = HISTORY_WEEKS - 1; wk >= 0; wk--) {
    const mon = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() - 7 * wk);
    const key = isoDate(mon);
    for (let i = 0; i < 7; i++) {
      const date = isoDate(new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + i));
      const count = date > today ? 0 : countForDay(snap.weeks, key, i);
      heatDays.push({ date, count, active: count > 0, isFuture: date > today, isToday: date === today });
    }
    snap.habits.forEach((h, n) => habitWeeks[n].push([0, 1, 2, 3, 4, 5, 6].filter((d) => isChecked(snap.weeks, key, d, h.id)).length));
  }
  const numbers = snap.numbers.map((n) => {
    const points = (snap.series[n.id] || []).filter((p) => p.date <= today);
    const last = points.length ? points[points.length - 1] : null;
    return { ...n, points, last, today: last && last.date === today ? last.value : null };
  });
  const s = snap.settings;
  const featured = grid.find((h) => h.id === s.numbersHabit) || grid[0] || null;
  return {
    today, accent: s.accent, groups, openCount, lateCount, habits, doneToday: habits.filter((h) => h.on).length,
    completion: weekCompletion(snap.habits, snap.weeks, weekKey), streak, streakCapped: streak >= STREAK_LOOKBACK_DAYS,
    week, grid, gym: featured, dayIdx, heatDays, habitWeeks, numbers, numbersTitle: s.numbersTitle, settingsMissing: !!s.missing,
  };
}

// ---------------------------------------------------------------- taps

function taskActionId(task) {
  const s = task.source;
  return ["t", s.kind, "", s.id, String(task.line), hashLine(task.raw)].map(encodeURIComponent).join("|");
}

// Attach a tap. In "app" mode the tap opens Scriptable with the action in the link instead.
function tap(stack, title, id) {
  if (TAPS === "app") stack.url = `scriptable:///run/${encodeURIComponent(Script.name())}?act=${encodeURIComponent(id)}`;
  else stack.setAction(title, { id });
}

function roundTo(value, step) {
  const places = (String(step).split(".")[1] || "").length;
  return Number(value.toFixed(places));
}

// Carry out one tap by editing the note it belongs to.
//   h|<habit>|<day 0-6, Monday first>   t|<kind>||<note>|<line>|<hash>   f|<number>|+ or -
async function runAction(id, now, old) {
  const parts = String(id || "").split("|").map(decodeURIComponent);
  openVault();
  const settings = await loadSettings();
  const today = isoDate(now);

  if (parts[0] === "h") {
    const habit = settings.habits.find((h) => h.id === parts[1]);
    if (!habit) return false;
    const day = parts[2] === undefined || parts[2] === "" ? dayIndexOf(now) : Number(parts[2]);
    if (!(day >= 0 && day <= 6)) return false;
    const date = addDays(weekKeyOf(now), day);
    if (date > today) return false;
    return editNote(dailyRel(date, settings), (text) => setProp(text, habit.prop, isOn(readProps(text)[habit.id]) ? "false" : "true"), true);
  }

  if (parts[0] === "t") {
    const [, kind, , noteId, lineStr, hash] = parts;
    const rel = kind === "page" ? noteId : dailyRel(noteId, settings);
    return editNote(rel, (text) => {
      const lines = text.split("\n");
      let line = Number(lineStr);
      // The note may have changed since the card was drawn: find the same line by its content.
      if (lines[line] === undefined || hashLine(lines[line]) !== hash) line = lines.findIndex((l) => hashLine(l) === hash);
      if (line < 0) return text;
      let next = toggleTaskLine(text, line).split("\n");
      if (settings.doneDate) {
        const done = /^\s*[-*+]\s+\[[xX]\]/.test(next[line]);
        const cr = next[line].endsWith("\r") ? "\r" : "";
        const bare = next[line].replace(/\r$/, "").replace(DONE_STAMP_RE, "");
        next[line] = (done ? `${bare} \u2705 ${today}` : bare) + cr;
      }
      return next.join("\n");
    }, false);
  }

  if (parts[0] === "f") {
    const num = settings.numbers.find((n) => n.id === parts[1]);
    if (!num) return false;
    const sign = parts[2] === "-" ? -1 : 1;
    const known = old && old.series && old.series[num.id] ? old.series[num.id].filter((p) => p.date < today) : [];
    return editNote(dailyRel(today, settings), (text) => {
      const cur = toNumber(readProps(text)[num.id]);
      // A total starts the day at zero. A measure carries on from the last reading.
      const base = cur !== null ? cur : num.total || !known.length ? 0 : known[known.length - 1].value;
      if (cur === null && !num.total && !known.length && sign < 0) return text;
      return setProp(text, num.prop, String(roundTo(Math.max(0, base + sign * num.step), num.step)));
    }, true);
  }
  return false;
}

// ---------------------------------------------------------------- drawing helpers

// On a see-through widget the solid dark fills and dim greys are swapped for translucent white,
// so boxes look like glass and small text stays readable over the wallpaper.
const GLASS = { on: false };
const GLASS_MAP = {
  "#13131a": ["#000000", 0.26], "#1a1a23": ["#000000", 0.32], "#2a2a35": ["#ffffff", 0.3], "#3a3a48": ["#ffffff", 0.6],
  "#6b6b7a": ["#ffffff", 0.88], "#c4c4d0": ["#ffffff", 0.95], "#9a9aa6": ["#ffffff", 0.88],
};
const col = (hex, alpha) => {
  if (GLASS.on && alpha === undefined && GLASS_MAP[hex]) return new Color(GLASS_MAP[hex][0], GLASS_MAP[hex][1]);
  return alpha === undefined ? new Color(hex) : new Color(hex, alpha);
};
const sans = (size, weight) => (weight === "bold" ? Font.boldSystemFont(size) : weight === "semi" ? Font.semiboldSystemFont(size) : weight === "medium" ? Font.mediumSystemFont(size) : Font.systemFont(size));
const mono = (size, weight) => (weight === "semi" ? Font.semiboldMonospacedSystemFont(size) : Font.mediumMonospacedSystemFont(size));

function text(parent, str, font, color, lines) {
  const t = parent.addText(String(str));
  t.font = font;
  t.textColor = col(color);
  t.lineLimit = lines || 1;
  if (GLASS.on) {
    // A soft shadow keeps text readable over a busy wallpaper.
    t.shadowColor = new Color("#000000", 0.6);
    t.shadowRadius = 2;
    t.shadowOffset = new Point(0, 1);
  }
  return t;
}

function symbol(parent, name, size, color) {
  let sym = SFSymbol.named(name);
  if (!sym) sym = SFSymbol.named("circle");
  sym.applyFont(Font.systemFont(size));
  const img = parent.addImage(sym.image);
  img.imageSize = new Size(size + 2, size + 2);
  img.tintColor = col(color);
  return img;
}

// Widget sizes in points by screen height, so rows and rules can be sized to fit.
function widgetSize(family) {
  const h = Device.screenSize().height;
  const t = h >= 926 ? [170, 364, 382] : h >= 896 ? [169, 360, 379] : h >= 874 ? [164, 350, 364] : h >= 844 ? [158, 338, 354] : h >= 780 ? [155, 329, 345] : h >= 736 ? [157, 348, 357] : h >= 667 ? [148, 321, 324] : [141, 292, 311];
  const w = family === "small" ? t[0] : t[1];
  const ht = family === "large" || family === "extraLarge" ? t[2] : t[0];
  return { w, h: ht, cw: w - 32, ch: ht - 26 };
}

function rule(parent, width) {
  const l = parent.addStack();
  l.size = new Size(width, 1);
  l.backgroundColor = col(C.border);
  l.addSpacer();
}

function newCard() {
  const w = new ListWidget();
  w.backgroundColor = col(C.bg);
  w.setPadding(12, 16, 14, 16);
  w.spacing = 0;
  return w;
}

// ---- see-through background
// iOS widgets cannot be transparent, so the wallpaper behind each widget slot is cut out of a
// screenshot once, tinted, and saved. A widget then only loads its own small piece.

// Where widgets sit on the Home Screen, in points: [x, y, width, height].
// Measured on a 402 x 874 point screen (iPhone 17 Pro). Other screens return null and stay solid.
function wallpaperSlots() {
  const scr = Device.screenSize();
  const sw = Math.min(scr.width, scr.height);
  const sh = Math.max(scr.width, scr.height);
  if (Math.round(sw) !== 402 || Math.round(sh) !== 874) return null;
  const left = 29.5;
  const right = 215.5;
  const top = 92.5;
  const middle = 292.5;
  const bottom = 492.5;
  const S = 164;
  const M = 350;
  const L = 364;
  return {
    small: {
      "top-left": [left, top, S, S], "top-right": [right, top, S, S], "middle-left": [left, middle, S, S],
      "middle-right": [right, middle, S, S], "bottom-left": [left, bottom, S, S], "bottom-right": [right, bottom, S, S],
    },
    medium: { top: [left, top, M, S], middle: [left, middle, M, S], bottom: [left, bottom, M, S] },
    large: { top: [left, top, M, L], bottom: [left, middle, M, L] },
  };
}

function wallpaperPath(family, pos) {
  const fm = FileManager.local();
  return fm.joinPath(fm.documentsDirectory(), `vault-widgets-bg-${family}-${pos}.png`);
}

// Cut and tint every slot from a full-screen screenshot. Returns how many pieces were saved, or -1
// when this phone's layout is not known.
function saveWallpaper(img) {
  const slots = wallpaperSlots();
  if (!slots) return -1;
  const fm = FileManager.local();
  const sw = Math.min(Device.screenSize().width, Device.screenSize().height);
  const k = 2;
  const fullW = sw * k;
  const fullH = (fullW * img.size.height) / img.size.width;
  let n = 0;
  for (const family of Object.keys(slots)) {
    for (const pos of Object.keys(slots[family])) {
      const [x, y, w, h] = slots[family][pos];
      const ctx = new DrawContext();
      ctx.size = new Size(w * k, h * k);
      ctx.opaque = true;
      ctx.respectScreenScale = false;
      ctx.drawImageInRect(img, new Rect(-x * k, -y * k, fullW, fullH));
      ctx.setFillColor(new Color(C.bg, WALLPAPER_TINT));
      ctx.fillRect(new Rect(0, 0, w * k, h * k));
      fm.writeImage(wallpaperPath(family, pos), ctx.getImage());
      n++;
    }
  }
  return n;
}

function clearWallpaper() {
  const slots = wallpaperSlots();
  if (!slots) return;
  const fm = FileManager.local();
  for (const family of Object.keys(slots)) {
    for (const pos of Object.keys(slots[family])) {
      const path = wallpaperPath(family, pos);
      if (fm.fileExists(path)) fm.remove(path);
    }
  }
}

// The saved piece of wallpaper for this slot, or null when there is none.
function wallpaperFile(family, pos) {
  if (!pos) return null;
  const slots = wallpaperSlots();
  const fam = family === "extraLarge" ? "large" : family;
  if (!slots || !slots[fam] || !slots[fam][pos]) return null;
  try {
    const path = wallpaperPath(fam, pos);
    return FileManager.local().fileExists(path) ? path : null;
  } catch (e) {
    return null;
  }
}

function applyWallpaper(w, family, pos) {
  const path = wallpaperFile(family, pos);
  if (!path) return;
  try {
    w.backgroundImage = FileManager.local().readImage(path);
  } catch (e) {}
}

const HEX_RE = /^#[0-9a-f]{6}$/i;


// Card title with the accent underline. Tapping it opens Obsidian.
function header(w, title, accent, control, controlColor) {
  const row = w.addStack();
  row.layoutHorizontally();
  row.centerAlignContent();
  row.size = new Size(0, 30);
  const left = row.addStack();
  left.layoutVertically();
  left.url = OPEN.url;
  text(left, title, sans(14, "semi"), C.text);
  left.addSpacer(3);
  const bar = left.addStack();
  bar.size = new Size(28, 2);
  bar.cornerRadius = 1;
  bar.backgroundColor = col(accent);
  bar.addSpacer();
  row.addSpacer();
  if (control) text(row, control, sans(10, "semi"), controlColor || C.mute);
  // Tapping the arrows reloads this card from the vault.
  row.addSpacer(8);
  const again = row.addStack();
  again.size = new Size(24, 24);
  again.cornerRadius = 8;
  again.backgroundColor = col(C.inset);
  again.centerAlignContent();
  tap(again, "Refresh", "r");
  symbol(again, "arrow.clockwise", 11, C.soft);
  w.addSpacer(4);
}

function checkbox(parent, size, on, accent) {
  const box = parent.addStack();
  box.size = new Size(size, size);
  box.cornerRadius = Math.round(size / 3.2);
  box.centerAlignContent();
  if (on) {
    box.backgroundColor = col(accent);
    symbol(box, "checkmark", Math.round(size * 0.55), C.ink);
  } else {
    box.backgroundColor = col(C.inset);
    box.borderWidth = 1.5;
    box.borderColor = col(C.dim);
  }
  return box;
}

function pill(parent, p) {
  const s = parent.addStack();
  s.setPadding(2, 6, 2, 6);
  s.cornerRadius = 9;
  s.borderWidth = 1;
  s.borderColor = col(p.color, 0.35);
  if (p.bg) s.backgroundColor = col(p.bg);
  text(s, p.text, mono(9.5, "semi"), p.color);
}

function progressBar(parent, width, value, goal, accent) {
  const track = parent.addStack();
  track.size = new Size(width, 4);
  track.cornerRadius = 2;
  track.backgroundColor = col(C.track);
  track.layoutHorizontally();
  const pct = goal ? Math.max(0, Math.min(1, value / goal)) : 0;
  if (pct > 0) {
    const fill = track.addStack();
    fill.size = new Size(Math.max(4, Math.round(width * pct)), 4);
    fill.cornerRadius = 2;
    fill.backgroundColor = col(accent);
    fill.addSpacer();
  }
  track.addSpacer();
}

function ringImage(size, pct, accent, label) {
  const ctx = new DrawContext();
  ctx.size = new Size(size, size);
  ctx.opaque = false;
  ctx.respectScreenScale = true;
  const lw = Math.round(size * 0.092);
  const r = size / 2 - lw;
  const cx = size / 2;
  const track = new Path();
  track.addEllipse(new Rect(cx - r, cx - r, r * 2, r * 2));
  ctx.addPath(track);
  ctx.setStrokeColor(col(C.track));
  ctx.setLineWidth(lw);
  ctx.strokePath();
  const frac = Math.max(0, Math.min(1, pct / 100));
  if (frac > 0) {
    const steps = Math.max(2, Math.round(120 * frac));
    const pts = [];
    for (let i = 0; i <= steps; i++) {
      const a = -Math.PI / 2 + 2 * Math.PI * frac * (i / steps);
      pts.push(new Point(cx + r * Math.cos(a), cx + r * Math.sin(a)));
    }
    const arc = new Path();
    arc.addLines(pts);
    ctx.addPath(arc);
    ctx.setStrokeColor(col(accent));
    ctx.setLineWidth(lw);
    ctx.strokePath();
  }
  ctx.setTextAlignedCenter();
  ctx.setFont(Font.boldSystemFont(Math.round(size * 0.21)));
  ctx.setTextColor(col(accent));
  ctx.drawTextInRect(`${pct}%`, new Rect(0, size * 0.3, size, size * 0.26));
  ctx.setFont(Font.systemFont(Math.round(size * 0.12)));
  ctx.setTextColor(col(C.mute));
  ctx.drawTextInRect(label, new Rect(0, size * 0.56, size, size * 0.16));
  return ctx.getImage();
}

// ---------------------------------------------------------------- cards

function todoCard(view, family) {
  const sz = widgetSize(family);
  const w = newCard();
  header(w, "To do", view.accent, `${view.openCount} OPEN`);
  if (view.openCount === 0) {
    text(w, "Nothing open.", sans(12), C.mute);
    w.addSpacer();
    return w;
  }
  const large = family === "large" || family === "extraLarge";
  const headH = large ? 19 : 0;
  const rowH = large ? 43 : 26;
  const avail = sz.ch - 34;
  const flat = [];
  for (const g of view.groups) g.tasks.forEach((t, i) => flat.push({ t, bucket: g.bucket, first: i === 0 }));
  let n = 0;
  let used = 0;
  while (n < flat.length) {
    const need = (flat[n].first ? headH : 0) + rowH;
    const more = n + 1 < flat.length ? 17 : 0;
    if (used + need + more > avail) break;
    used += need;
    n++;
  }
  for (const item of flat.slice(0, n)) {
    if (large && item.first) {
      const h = w.addStack();
      h.size = new Size(0, headH);
      h.bottomAlignContent();
      text(h, BUCKET_LABEL[item.bucket].toUpperCase(), mono(9.5), C.dim);
      h.addSpacer();
      w.addSpacer(2);
    }
    rule(w, sz.cw);
    const row = w.addStack();
    row.layoutHorizontally();
    row.centerAlignContent();
    row.size = new Size(sz.cw, rowH - 3);
    tap(row, `Done: ${item.t.text}`, taskActionId(item.t));
    checkbox(row, large ? 16 : 15, false, view.accent);
    row.addSpacer(large ? 10 : 9);
    const body = row.addStack();
    body.layoutVertically();
    text(body, item.t.text, sans(13), C.text);
    if (large) {
      body.addSpacer(1);
      text(body, contextLabel(item.t), sans(11), C.mute);
    }
    row.addSpacer();
    const p = family === "small" ? null : pillFor(item.t, view.today);
    if (p) pill(row, p);
  }
  w.addSpacer();
  if (n < flat.length) text(w, `+${flat.length - n} more`, sans(11), C.mute);
  else if (large && avail - used >= 58 && view.habits.length) {
    // Room left under a short list: today's habits, tappable.
    rule(w, sz.cw);
    w.addSpacer(8);
    const cap = w.addStack();
    text(cap, `HABITS ${view.doneToday}/${view.habits.length} TODAY`, mono(9.5), C.dim);
    cap.addSpacer();
    w.addSpacer(6);
    const strip = w.addStack();
    strip.layoutHorizontally();
    const shown = view.habits.slice(0, 7);
    shown.forEach((h, i) => {
      const chip = strip.addStack();
      chip.layoutHorizontally();
      chip.centerAlignContent();
      tap(chip, `${h.label} today`, ["h", h.id].map(encodeURIComponent).join("|"));
      checkbox(chip, 16, h.on, view.accent);
      chip.addSpacer(4);
      symbol(chip, ICONS[h.icon] || "circle", 10, h.on ? C.text : C.mute);
      if (i < shown.length - 1) strip.addSpacer();
    });
  }
  return w;
}

function habitsCard(view, family) {
  const sz = widgetSize(family);
  const w = newCard();
  header(w, "Habits", view.accent);
  const sub = `${view.doneToday}/${view.habits.length} today · ${view.streak}${view.streakCapped ? "+" : ""} day streak`;
  if (family === "small") {
    const mid = w.addStack();
    mid.addSpacer();
    const img = mid.addImage(ringImage(76, view.completion.pct, view.accent, "WEEK"));
    img.imageSize = new Size(76, 76);
    mid.addSpacer();
    w.addSpacer();
    const foot = w.addStack();
    foot.addSpacer();
    text(foot, `${view.doneToday}/${view.habits.length} today`, sans(10), C.mute);
    foot.addSpacer();
    return w;
  }
  const large = family === "large" || family === "extraLarge";
  const body = w.addStack();
  body.layoutHorizontally();
  body.centerAlignContent();
  const ringSize = large ? 76 : 64;
  const img = body.addImage(ringImage(ringSize, view.completion.pct, view.accent, "WEEK"));
  img.imageSize = new Size(ringSize, ringSize);
  body.addSpacer(14);
  const right = body.addStack();
  right.layoutVertically();
  const cols = !large && view.habits.length > 4 ? 2 : 1;
  const rowH = large ? 27 : 20;
  const maxRows = Math.floor((sz.ch - 34 - 16) / rowH);
  const shown = view.habits.slice(0, maxRows * cols);
  const colW = Math.floor((sz.cw - ringSize - 14 - (cols - 1) * 6) / cols);
  for (let r = 0; r < Math.ceil(shown.length / cols); r++) {
    const line = right.addStack();
    line.layoutHorizontally();
    for (let c = 0; c < cols; c++) {
      const h = shown[r * cols + c];
      const cell = line.addStack();
      cell.size = new Size(colW, rowH);
      cell.layoutHorizontally();
      cell.centerAlignContent();
      if (h) {
        tap(cell, `${h.label} today`, ["h", h.id].map(encodeURIComponent).join("|"));
        checkbox(cell, large ? 16 : 14, h.on, view.accent);
        cell.addSpacer(6);
        symbol(cell, ICONS[h.icon] || "circle", 10, C.mute);
        cell.addSpacer(5);
        const t = text(cell, h.label, sans(10.5, "semi"), h.on ? C.text : C.mute);
        t.minimumScaleFactor = 0.8;
      }
      cell.addSpacer();
      if (c < cols - 1) line.addSpacer(6);
    }
  }
  right.addSpacer(3);
  text(right, sub, sans(10), C.mute);
  w.addSpacer();
  if (large) {
    // The list leaves the lower part of a large widget empty, so the week goes there.
    const used = 34 + Math.max(ringSize, Math.ceil(shown.length / cols) * rowH + 18);
    const barH = Math.min(70, sz.ch - used - 20 - 50);
    if (barH >= 22) {
      rule(w, sz.cw);
      w.addSpacer(10);
      weekBars(w, view, sz.cw, barH);
    }
  }
  return w;
}

// The seven day columns: count, bar, note dot, weekday.
function weekBars(w, view, width, barH) {
  const row = w.addStack();
  row.layoutHorizontally();
  const colW = Math.floor((width - 6 * 4) / 7);
  view.week.forEach((d, i) => {
    const c = row.addStack();
    c.layoutVertically();
    c.size = new Size(colW, barH + 50);
    c.cornerRadius = 8;
    c.setPadding(4, 0, 4, 0);
    if (d.isToday) {
      c.backgroundColor = col(C.inset);
      c.borderWidth = 1;
      c.borderColor = col(view.accent, 0.35);
    }
    const centered = (fn) => {
      const s = c.addStack();
      s.addSpacer();
      fn(s);
      s.addSpacer();
    };
    const fade = d.isFuture ? C.dim : null;
    centered((s) => text(s, d.count, sans(11, "semi"), fade || (d.isToday ? view.accent : C.soft)));
    c.addSpacer(4);
    centered((s) => {
      const bw = Math.min(22, colW - 10);
      const bar = s.addStack();
      bar.size = new Size(bw, barH);
      bar.cornerRadius = 3;
      bar.backgroundColor = col(C.inset);
      bar.layoutVertically();
      bar.addSpacer();
      const pct = d.target ? Math.min(1, d.count / d.target) : 0;
      if (pct > 0) {
        const fill = bar.addStack();
        fill.size = new Size(bw, Math.max(3, Math.round(barH * pct)));
        fill.cornerRadius = 3;
        fill.backgroundColor = col(view.accent, d.isFuture ? 0.3 : 1);
        fill.addSpacer();
      }
    });
    c.addSpacer(5);
    centered((s) => {
      const dot = s.addStack();
      dot.size = new Size(5, 5);
      dot.cornerRadius = 2.5;
      dot.backgroundColor = col(d.hasNote ? C.note : C.border);
      dot.addSpacer();
    });
    c.addSpacer(4);
    centered((s) => text(s, d.label, mono(8.5), d.isToday ? C.text : fade || C.mute));
    if (i < 6) row.addSpacer(4);
  });
}

function weekCard(view, family) {
  const sz = widgetSize(family);
  const w = newCard();
  header(w, "This week", view.accent, `${view.completion.pct}%`, view.accent);
  const large = family === "large" || family === "extraLarge";
  if (!large) {
    weekBars(w, view, sz.cw, Math.max(24, sz.ch - 34 - 52));
    w.addSpacer();
    return w;
  }
  const barH = 64;
  weekBars(w, view, sz.cw, barH);
  w.addSpacer(8);
  rule(w, sz.cw);
  w.addSpacer(6);
  // One line per habit: which days it was done, and how it stands against its weekly target.
  const room = sz.ch - 34 - (barH + 50) - 15;
  const rowH = Math.max(18, Math.min(26, Math.floor(room / Math.max(1, view.grid.length))));
  for (const h of view.grid.slice(0, Math.floor(room / rowH))) {
    const row = w.addStack();
    row.layoutHorizontally();
    row.centerAlignContent();
    row.size = new Size(sz.cw, rowH);
    symbol(row, ICONS[h.icon] || "circle", 10, C.mute);
    row.addSpacer(6);
    const name = row.addStack();
    name.size = new Size(86, rowH);
    name.centerAlignContent();
    const t = text(name, h.label, sans(10.5, "semi"), C.soft);
    t.minimumScaleFactor = 0.75;
    name.addSpacer();
    const side = Math.min(20, rowH - 4);
    h.days.forEach((on, d) => {
      // Each square ticks that habit for that day of this week.
      const sq = row.addStack();
      sq.size = new Size(side, side);
      sq.cornerRadius = 5;
      sq.centerAlignContent();
      sq.backgroundColor = on ? col(view.accent) : col(C.track);
      tap(sq, `${h.label} ${WEEK_LABELS[d]}`, ["h", h.id, String(d)].map(encodeURIComponent).join("|"));
      if (on) symbol(sq, "checkmark", Math.round(side * 0.5), C.ink);
      else if (d === view.dayIdx) {
        sq.borderWidth = 1.5;
        sq.borderColor = col(view.accent, 0.8);
      }
      row.addSpacer(4);
    });
    row.addSpacer();
    text(row, `${h.count}/${h.target}`, mono(10, "semi"), h.count >= h.target ? view.accent : C.mute);
  }
  w.addSpacer();
  return w;
}

function whenLabel(ev, now) {
  const today = isoDate(now);
  const date = isoDate(ev.start);
  const diff = daysBetween(today, date);
  const day = diff <= 0 ? "TODAY" : diff === 1 ? "TOMORROW" : diff < 7 ? DAYS[ev.start.getDay()] : `${MONTHS[ev.start.getMonth()]} ${ev.start.getDate()}`;
  let time = "all day";
  if (!ev.allDay) {
    const h = ev.start.getHours();
    time = `${h % 12 === 0 ? 12 : h % 12}:${String(ev.start.getMinutes()).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`;
  }
  return { day, time };
}

async function loadEvents(now) {
  try {
    let cals = await Calendar.forEvents();
    if (CALENDAR_NAME) cals = cals.filter((c) => c.title === CALENDAR_NAME);
    const end = new Date(now.getTime() + UPCOMING_DAYS * 86400000);
    const evs = await CalendarEvent.between(now, end, cals);
    return evs
      .map((e) => ({ title: (e.title || "Busy").trim() || "Busy", start: e.startDate, end: e.endDate, allDay: !!e.isAllDay, location: (e.location || "").split("\n")[0].trim() }))
      .sort((a, b) => a.start.getTime() - b.start.getTime());
  } catch (e) {
    return null;
  }
}

function upcomingCard(view, family, events, now) {
  const sz = widgetSize(family);
  const w = newCard();
  header(w, "Upcoming", view.accent);
  if (events === null) {
    text(w, "Open Scriptable once to allow calendar access.", sans(11), C.mute, 3);
    w.addSpacer();
    return w;
  }
  if (!events.length) {
    text(w, "Nothing coming up.", sans(12), C.mute);
    w.addSpacer();
    return w;
  }
  const rowH = 40;
  let n = Math.floor((sz.ch - 34) / rowH);
  if (n < events.length) n = Math.max(1, Math.floor((sz.ch - 34 - 17) / rowH));
  const dayW = family === "small" ? 54 : 66;
  for (const ev of events.slice(0, n)) {
    const { day, time } = whenLabel(ev, now);
    const row = w.addStack();
    row.layoutHorizontally();
    row.topAlignContent();
    row.size = new Size(sz.cw, rowH);
    // Calendar counts seconds from 2001; this opens it on the event's day.
    row.url = `calshow:${Math.round(ev.start.getTime() / 1000) - 978307200}`;
    const left = row.addStack();
    left.size = new Size(dayW, 16);
    left.bottomAlignContent();
    const dl = text(left, day, mono(9), day === "TODAY" ? view.accent : C.mute);
    dl.minimumScaleFactor = 0.7;
    left.addSpacer();
    const right = row.addStack();
    right.layoutVertically();
    text(right, ev.title, sans(13), C.text);
    text(right, family !== "small" && ev.location ? `${time} · ${ev.location}` : time, sans(11), C.mute);
    row.addSpacer();
  }
  w.addSpacer();
  if (n < events.length) text(w, `+${events.length - n} more`, sans(11), C.mute);
  return w;
}

const FIT_LABEL = "#9a9aa6";

function shortDay(date, today) {
  if (date === today) return "today";
  const d = parseIso(date);
  const diff = daysBetween(date, today);
  if (diff >= 0 && diff < 7) return ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][d.getDay()];
  return `${MONTHS[d.getMonth()][0]}${MONTHS[d.getMonth()].slice(1).toLowerCase()} ${d.getDate()}`;
}

function withCommas(n) {
  return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

// Round axis values that cover lo..hi in at most four steps.
function niceTicks(lo, hi) {
  const span = Math.max(hi - lo, 0.5);
  const step = [0.5, 1, 2, 5, 10, 20, 50].find((x) => span / x <= 4) || 100;
  let a = Math.floor(lo / step) * step;
  let b = Math.ceil(hi / step) * step;
  if (a === b) b = a + step;
  const ticks = [];
  for (let v = a; v <= b + 1e-9; v += step) ticks.push(Math.round(v * 10) / 10);
  return ticks;
}

// Weight over time: smooth line, soft fill, grid with the scale on the right, a dot on the latest.
function trendImage(points, width, height, accent) {
  const ctx = new DrawContext();
  ctx.size = new Size(width, height);
  ctx.opaque = false;
  ctx.respectScreenScale = true;
  const axisW = 30;
  const plotW = width - axisW;
  const top = 7;
  const bottom = height - 7;
  const ticks = niceTicks(Math.min(...points.map((p) => p.value)), Math.max(...points.map((p) => p.value)));
  const lo = ticks[0];
  const hi = ticks[ticks.length - 1];
  const y = (v) => top + ((hi - v) / (hi - lo)) * (bottom - top);
  const t0 = parseIso(points[0].date).getTime();
  const t1 = parseIso(points[points.length - 1].date).getTime();
  const x = (p, i) => 6 + (t1 > t0 ? (parseIso(p.date).getTime() - t0) / (t1 - t0) : i / Math.max(1, points.length - 1)) * (plotW - 16);

  ctx.setFont(Font.systemFont(9));
  ctx.setTextColor(col(FIT_LABEL));
  ctx.setTextAlignedLeft();
  for (const v of ticks) {
    const line = new Path();
    line.move(new Point(0, y(v)));
    line.addLine(new Point(plotW, y(v)));
    ctx.addPath(line);
    ctx.setStrokeColor(col(C.border));
    ctx.setLineWidth(1);
    ctx.strokePath();
    ctx.drawTextInRect(String(v), new Rect(plotW + 6, y(v) - 6, axisW - 6, 12));
  }

  const pts = points.map((p, i) => ({ x: x(p, i), y: y(p.value) }));
  const curve = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    for (let s = 0; s < 14; s++) {
      const u = s / 14;
      const cr = (a, b, c, d) => 0.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u * u * u);
      curve.push(new Point(cr(p0.x, p1.x, p2.x, p3.x), Math.max(top - 4, Math.min(bottom + 4, cr(p0.y, p1.y, p2.y, p3.y)))));
    }
  }
  const last = pts[pts.length - 1];
  curve.push(new Point(last.x, last.y));

  const area = new Path();
  area.move(new Point(pts[0].x, height));
  area.addLines(curve);
  area.addLine(new Point(last.x, height));
  area.closeSubpath();
  ctx.addPath(area);
  ctx.setFillColor(col(accent, 0.16));
  ctx.fillPath();

  const line = new Path();
  line.addLines(curve);
  ctx.addPath(line);
  ctx.setStrokeColor(col(accent));
  ctx.setLineWidth(2);
  ctx.strokePath();

  ctx.setFillColor(col(accent, 0.3));
  ctx.fillEllipse(new Rect(last.x - 7, last.y - 7, 14, 14));
  ctx.setFillColor(col(accent));
  ctx.fillEllipse(new Rect(last.x - 3.5, last.y - 3.5, 7, 7));
  return ctx.getImage();
}

// Seven day markers: a dot for a day off, a tall pill for a day done.
function dayMarkers(parent, days, todayIdx, accent, colW, pillH, gap, habitId) {
  const row = parent.addStack();
  row.layoutHorizontally();
  days.forEach((on, i) => {
    const c = row.addStack();
    c.layoutVertically();
    if (habitId) tap(c, `${WEEK_LABELS[i]}`, ["h", habitId, String(i)].map(encodeURIComponent).join("|"));
    const slot = c.addStack();
    slot.size = new Size(colW, pillH);
    slot.centerAlignContent();
    const m = slot.addStack();
    const d = Math.min(colW, 14);
    m.size = new Size(d, on ? pillH : d);
    m.cornerRadius = d / 2;
    m.backgroundColor = col(on ? accent : C.dim);
    m.addSpacer();
    c.addSpacer(4);
    const lab = c.addStack();
    lab.size = new Size(colW, 12);
    lab.centerAlignContent();
    text(lab, "MTWTFSS"[i], sans(10, i === todayIdx ? "bold" : undefined), i === todayIdx ? C.text : FIT_LABEL);
    if (i < 6) row.addSpacer(gap);
  });
}

// A number tile. With a field name it gets - and + buttons that change today's row in the log.
function fitTile(parent, width, height, label, value, unit, field) {
  const t = parent.addStack();
  t.layoutHorizontally();
  t.centerAlignContent();
  t.size = new Size(width, height);
  t.cornerRadius = 12;
  t.backgroundColor = col(C.inset);
  t.setPadding(6, 10, 6, 8);
  const left = t.addStack();
  left.layoutVertically();
  const l = text(left, label, sans(10.5), FIT_LABEL);
  l.minimumScaleFactor = 0.7;
  left.addSpacer(1);
  const v = text(left, unit ? `${value} ${unit}` : value, sans(15, "bold"), C.text);
  v.minimumScaleFactor = 0.7;
  t.addSpacer();
  if (!field) return;
  for (const sign of ["-", "+"]) {
    const btn = t.addStack();
    btn.size = new Size(24, 26);
    btn.cornerRadius = 8;
    btn.centerAlignContent();
    btn.backgroundColor = col(C.track);
    tap(btn, `${label} ${sign}`, ["f", field, sign].join("|"));
    symbol(btn, sign === "+" ? "plus" : "minus", 10, C.text);
    if (sign === "-") t.addSpacer(4);
  }
}

function numbersCard(view, family) {
  const sz = widgetSize(family);
  const accent = view.accent;
  const g = view.gym;
  const w = newCard();
  const large = family === "large" || family === "extraLarge";
  const nice = (label) => `${label[0]}${label.slice(1).toLowerCase()} this week`;

  if (family === "small") {
    text(w, g ? nice(g.label) : view.numbersTitle, sans(12), FIT_LABEL);
    w.addSpacer(2);
    text(w, g ? `${g.count} of ${g.target}` : "-", sans(28, "bold"), accent);
    w.addSpacer();
    if (g) dayMarkers(w, g.days, view.dayIdx, accent, 14, 30, Math.floor((sz.cw - 7 * 14) / 6), g.id);
    return w;
  }

  // Title row. Tapping the icon reloads from the vault.
  const head = w.addStack();
  head.layoutHorizontally();
  head.centerAlignContent();
  const icon = head.addStack();
  icon.size = new Size(30, 30);
  icon.cornerRadius = 9;
  icon.backgroundColor = col(C.inset);
  icon.centerAlignContent();
  tap(icon, "Refresh", "r");
  symbol(icon, "arrow.clockwise", 13, accent);
  head.addSpacer(10);
  const title = head.addStack();
  title.url = OPEN.url;
  text(title, view.numbersTitle, sans(17, "semi"), C.text);
  head.addSpacer();
  w.addSpacer(large ? 10 : 6);

  // One habit's week, with a marker per day.
  const habitRow = w.addStack();
  habitRow.layoutHorizontally();
  habitRow.bottomAlignContent();
  const left = habitRow.addStack();
  left.layoutVertically();
  text(left, g ? nice(g.label) : "This week", sans(12), FIT_LABEL);
  text(left, g ? `${g.count} of ${g.target}` : "-", sans(large ? 30 : 24, "bold"), accent);
  habitRow.addSpacer();
  if (g) dayMarkers(habitRow, g.days, view.dayIdx, accent, 16, large ? 36 : 26, 7, g.id);
  w.addSpacer(large ? 10 : 6);

  // The latest value of each number, labelled with the day it was written.
  const gap = 8;
  const tw = Math.floor((sz.cw - gap) / 2);
  const th = large ? 46 : 40;
  const show = (v) => (Math.abs(v) >= 1000 ? withCommas(Math.round(v)) : String(v));
  const tiles = view.numbers.slice(0, 3).map((n) => (n.last ? [`${n.name} ${shortDay(n.last.date, view.today)}`, show(n.last.value), n.unit, n.id] : [n.name, "-", "", n.id]));
  const chart = view.numbers.find((n) => !n.total) || null;
  const pts = chart ? chart.points : [];
  const change = pts.length > 1 ? roundTo(pts[pts.length - 1].value - pts[0].value, chart.step) : null;
  tiles.push(change !== null ? [`Since ${shortDay(pts[0].date, view.today)}`, `${change > 0 ? "+" : ""}${change}`, chart.unit, ""] : ["Change", "-", "", ""]);
  while (tiles.length < 4) tiles.splice(tiles.length - 1, 0, ["", "-", "", ""]);
  const tileRow = (a, c) => {
    const r = w.addStack();
    r.layoutHorizontally();
    fitTile(r, tw, th, ...a);
    r.addSpacer(gap);
    fitTile(r, tw, th, ...c);
  };
  if (!view.numbers.length) {
    text(w, `Add rows under "Numbers" in ${SETTINGS_NOTE} to log things here.`, sans(11), C.mute, 3);
    w.addSpacer();
    return w;
  }
  tileRow(tiles[0], tiles[1]);
  if (!large) {
    w.addSpacer();
    return w;
  }
  w.addSpacer(gap);
  tileRow(tiles[2], tiles[3]);
  w.addSpacer(10);

  // The first measure's trend fills what is left.
  text(w, chart ? `${chart.name} trend${chart.unit ? ", " + chart.unit : ""}` : "Trend", sans(11), FIT_LABEL);
  w.addSpacer(4);
  const used = 30 + 10 + 52 + 10 + th * 2 + gap + 10 + 14 + 4;
  const chartH = Math.max(50, sz.ch - used);
  if (!chart) text(w, "Add a number of type \"measure\" to chart it.", sans(11), C.mute, 2);
  else if (pts.length < 2) text(w, "Log two readings to see the trend.", sans(11), C.mute, 2);
  else {
    const img = w.addImage(trendImage(pts.slice(-30), sz.cw, chartH, accent));
    img.imageSize = new Size(sz.cw, chartH);
  }
  w.addSpacer();
  return w;
}

// ---- consistency: a habit heatmap, one column per week

function mixHex(a, b, t) {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  return "#" + pa.map((v, i) => Math.round(v + (pb[i] - v) * t).toString(16).padStart(2, "0")).join("");
}
// Four shades from deep to full.
function heatShades(accent) {
  return [mixHex(accent, "#0a0a0b", 0.72), mixHex(accent, "#0a0a0b", 0.42), mixHex(accent, "#0a0a0b", 0.12), accent];
}
function heatColor(shades, frac) {
  if (frac <= 0) return col(C.inset);
  return col(shades[Math.min(4, Math.max(1, Math.ceil(frac * 4))) - 1]);
}
function fillCell(ctx, x, y, w, h, r, color) {
  const path = new Path();
  path.addRoundedRect(new Rect(x, y, w, h), r, r);
  ctx.addPath(path);
  ctx.setFillColor(color);
  ctx.fillPath();
}

// Totals for the weeks on show.
function heatStats(days) {
  let habits = 0;
  let activeDays = 0;
  let best = 0;
  let run = 0;
  for (const d of days) {
    if (d.isFuture) continue;
    habits += d.count;
    if (d.count > 0) activeDays++;
    if (d.active) {
      run++;
      best = Math.max(best, run);
    } else run = 0;
  }
  return { habits, activeDays, best };
}

// The grid as one picture: weeks across, Monday at the top. Month names sit above when labelH > 0.
function heatImage(days, width, habitCount, accent, labelH) {
  const n = days.length / 7;
  const gap = n > 30 ? 1.5 : n > 12 ? 2 : 3;
  const cell = (width - gap * (n - 1)) / n;
  const height = labelH + cell * 7 + gap * 6;
  const ctx = new DrawContext();
  ctx.size = new Size(width, height);
  ctx.opaque = false;
  ctx.respectScreenScale = true;
  const shades = heatShades(accent);
  const r = Math.min(3, cell * 0.28);
  let lastLabelX = -100;
  for (let w = 0; w < n; w++) {
    const x = w * (cell + gap);
    const first = days[w * 7];
    const month = parseIso(first.date).getMonth();
    if (labelH && (w === 0 ? parseIso(days[7].date).getMonth() === month : parseIso(days[(w - 1) * 7].date).getMonth() !== month) && x - lastLabelX > 26 && x + 22 <= width) {
      ctx.setTextAlignedLeft();
      ctx.setFont(Font.semiboldSystemFont(9));
      ctx.setTextColor(col(C.mute));
      ctx.drawTextInRect(MONTHS[month], new Rect(x, 0, 30, labelH));
      lastLabelX = x;
    }
    for (let i = 0; i < 7; i++) {
      const d = days[w * 7 + i];
      const y = labelH + i * (cell + gap);
      if (d.isFuture) {
        fillCell(ctx, x, y, cell, cell, r, col(C.inset, 0.35));
        continue;
      }
      if (d.isToday) {
        // Today gets a light ring so the eye finds it.
        fillCell(ctx, x, y, cell, cell, r, col(C.text));
        const inset = Math.max(1, cell * 0.12);
        fillCell(ctx, x + inset, y + inset, cell - inset * 2, cell - inset * 2, Math.max(0.5, r - inset), d.count ? heatColor(shades, d.count / Math.max(1, habitCount)) : col(C.bg));
      } else fillCell(ctx, x, y, cell, cell, r, heatColor(shades, d.count / Math.max(1, habitCount)));
    }
  }
  return { image: ctx.getImage(), height };
}

// One habit as a strip: a cell per week, shaded by how close that week came to its target.
function habitStripImage(counts, target, width, height, accent) {
  const n = counts.length;
  const gap = n > 30 ? 1.5 : 2;
  const cell = (width - gap * (n - 1)) / n;
  const ctx = new DrawContext();
  ctx.size = new Size(width, height);
  ctx.opaque = false;
  ctx.respectScreenScale = true;
  const shades = heatShades(accent);
  counts.forEach((c, i) => fillCell(ctx, i * (cell + gap), 0, cell, height, Math.min(2.5, cell * 0.3), heatColor(shades, Math.min(1, c / Math.max(1, target)))));
  return ctx.getImage();
}

function consistencyCard(view, family, year) {
  const sz = widgetSize(family);
  const w = newCard();
  const large = family === "large" || family === "extraLarge";
  const small = family === "small";
  const streakText = `${view.streak}${view.streakCapped ? "+" : ""}`;
  header(w, small ? "Streak" : "Consistency", view.accent, small ? `${streakText}D` : large ? null : `${streakText} DAY STREAK`, view.accent);
  const weeks = small ? 10 : large && year ? HISTORY_WEEKS : 26;
  const days = view.heatDays.slice(-weeks * 7);
  const heat = heatImage(days, sz.cw, view.habits.length, view.accent, small ? 0 : 13);
  const grid = w.addImage(heat.image);
  grid.imageSize = new Size(sz.cw, heat.height);
  grid.url = OPEN.url;
  if (!large) {
    w.addSpacer();
    return w;
  }

  // Totals for the weeks on show.
  const totals = heatStats(days);
  w.addSpacer(12);
  const stats = w.addStack();
  stats.layoutHorizontally();
  [["STREAK", streakText, view.accent], ["BEST", totals.best, C.text], ["ACTIVE DAYS", totals.activeDays, C.text], ["HABITS", withCommas(totals.habits), C.text]].forEach(([label, value, color], i) => {
    const s = stats.addStack();
    s.layoutVertically();
    text(s, value, sans(19, "semi"), color);
    s.addSpacer(1);
    text(s, label, mono(8.5), C.mute);
    if (i < 3) stats.addSpacer();
  });
  w.addSpacer(10);
  rule(w, sz.cw);
  w.addSpacer(8);

  // Each habit across the same weeks, with this week's count against its target.
  const used = 34 + heat.height + 12 + 36 + 19;
  const rowH = Math.max(13, Math.min(18, Math.floor((sz.ch - used) / Math.max(1, view.grid.length)) - 4));
  const fit = Math.max(0, Math.floor((sz.ch - used) / (rowH + 4)));
  const labelW = 96;
  const countW = 26;
  view.grid.slice(0, fit).forEach((h, n) => {
    const row = w.addStack();
    row.layoutHorizontally();
    row.centerAlignContent();
    row.size = new Size(sz.cw, rowH);
    const name = row.addStack();
    name.size = new Size(labelW, rowH);
    name.centerAlignContent();
    symbol(name, ICONS[h.icon] || "circle", 10, view.accent);
    name.addSpacer(6);
    text(name, h.label, sans(11), C.soft);
    name.addSpacer();
    const stripW = sz.cw - labelW - countW;
    const strip = row.addImage(habitStripImage(view.habitWeeks[n].slice(-weeks), h.target, stripW, rowH - 4, view.accent));
    strip.imageSize = new Size(stripW, rowH - 4);
    row.addSpacer();
    text(row, `${h.count}/${h.target}`, mono(9.5), h.count >= h.target ? view.accent : C.mute);
    if (n < fit - 1) w.addSpacer(4);
  });
  w.addSpacer();
  return w;
}

function lockWidget(view, family) {
  const w = new ListWidget();
  if (family === "accessoryCircular") {
    const a = w.addText(String(view.openCount));
    a.font = Font.boldSystemFont(20);
    a.centerAlignText();
    const b = w.addText("OPEN");
    b.font = Font.semiboldSystemFont(8);
    b.centerAlignText();
    return w;
  }
  const habitLine = `${view.doneToday}/${view.habits.length} habits`;
  if (family === "accessoryInline") {
    w.addText(`${view.openCount} open · ${habitLine}`);
    return w;
  }
  const l1 = w.addText(`${view.openCount} open${view.lateCount ? `, ${view.lateCount} late` : ""}`);
  l1.font = Font.semiboldSystemFont(13);
  const l2 = w.addText(view.groups.length ? view.groups[0].tasks[0].text : "Nothing open");
  l2.font = Font.systemFont(12);
  l2.lineLimit = 1;
  const l3 = w.addText(`${habitLine} today · ${view.streak} day streak`);
  l3.font = Font.systemFont(12);
  l3.lineLimit = 1;
  return w;
}

function messageCard(title, body) {
  const w = newCard();
  header(w, title, C.mute);
  text(w, body, sans(12), C.mute, 5);
  w.addSpacer();
  return w;
}

async function buildWidget(card, family, view, now, pos, hex, year) {
  if (family.startsWith("accessory")) return lockWidget(view, family);
  GLASS.on = !!wallpaperFile(family, pos);
  if (HEX_RE.test(hex || "")) view = { ...view, accent: hex };
  let kind = card || (family === "large" || family === "extraLarge" ? "todo" : family === "medium" ? "habits" : "numbers");
  if (kind === "fitness" || kind === "stats") kind = "numbers";
  if (kind === "streak" || kind === "heat" || kind === "heatmap") kind = "consistency";
  let w;
  if (["habits", "week", "consistency"].includes(kind) && !view.habits.length) {
    w = messageCard("Habits", view.settingsMissing ? `No ${SETTINGS_NOTE} in the vault yet. Run the script in Scriptable and choose "Create settings note".` : `Add rows under "Habits" in ${SETTINGS_NOTE}, then tap the arrows.`);
  } else if (kind === "habits") w = habitsCard(view, family);
  else if (kind === "week") w = weekCard(view, family === "small" ? "medium" : family);
  else if (kind === "upcoming") w = upcomingCard(view, family, await loadEvents(now), now);
  else if (kind === "numbers") w = numbersCard(view, family);
  else if (kind === "consistency") w = consistencyCard(view, family, year);
  else w = todoCard(view, family);
  applyWallpaper(w, family, pos);
  w.refreshAfterDate = new Date(now.getTime() + REFRESH_MINUTES * 60000);
  return w;
}


async function notice(title, message) {
  const a = new Alert();
  a.title = title;
  a.message = message;
  a.addAction("OK");
  await a.presentAlert();
}

// ---------------------------------------------------------------- in-app screens

const NO_BOOKMARK_HELP = `In Scriptable open Settings, then File Bookmarks. Add your vault folder and name it "${BOOKMARK}".`;

// A plain-words report of what the script can see and do in the vault.
async function checkAccess(now) {
  const lines = [];
  let root;
  try {
    root = openVault();
  } catch (e) {
    return `No File Bookmark named "${BOOKMARK}".\n\n${NO_BOOKMARK_HELP}`;
  }
  lines.push(`Vault folder: found`);
  const settings = await loadSettings();
  lines.push(settings.missing ? `${SETTINGS_NOTE}: missing` : `${SETTINGS_NOTE}: ${settings.habits.length} habits, ${settings.numbers.length} numbers`);
  const rel = dailyRel(isoDate(now), settings);
  lines.push(`Today's note: ${rel} (${(await readNote(rel, true)) === null ? "not there yet" : "found"})`);
  try {
    const probe = VAULT.fm.joinPath(root, ".vault-widgets-check");
    VAULT.fm.writeString(probe, "ok");
    VAULT.fm.remove(probe);
    lines.push("Writing to the vault: works");
  } catch (e) {
    lines.push(`Writing to the vault: failed (${e.message || e})`);
  }
  return lines.join("\n");
}

async function runInApp(now) {
  // "app" tap mode: a widget link asked for one change.
  const act = args.queryParameters && args.queryParameters.act;
  if (act) {
    try {
      await runAction(act, now, readCache());
    } catch (e) {
      await notice("Could not save", String(e.message || e));
    }
    if (typeof App !== "undefined" && App.close) App.close();
    return;
  }
  try {
    openVault();
  } catch (e) {
    await notice("Vault Widgets", NO_BOOKMARK_HELP);
    return;
  }
  await loadEvents(now); // asks for calendar access the first time
  const hasSettings = (await readNote(SETTINGS_NOTE, true)) !== null;
  const menu = new Alert();
  menu.title = "Vault Widgets";
  const items = ["Check vault access", ...(hasSettings ? [] : ["Create settings note"]), "Preview To do", "Preview Habits", "Preview This week", "Preview Consistency", "Preview Numbers", "Preview Upcoming", "Rebuild history", "Set wallpaper", "Clear wallpaper"];
  for (const i of items) menu.addAction(i);
  menu.addCancelAction("Close");
  const picked = await menu.presentSheet();
  if (picked < 0) return;
  const choice = items[picked];

  if (choice === "Check vault access") {
    await notice("Vault access", await checkAccess(now));
    return;
  }
  if (choice === "Create settings note") {
    await editNote(SETTINGS_NOTE, () => SETTINGS_TEMPLATE, true);
    await notice("Created", `${SETTINGS_NOTE} is in your vault. Open it in Obsidian and edit the tables.`);
    return;
  }
  if (choice === "Set wallpaper") {
    const img = await Photos.fromLibrary();
    const n = saveWallpaper(img);
    if (n < 0) await notice("Not available on this phone", "The widget positions are only measured for the iPhone 17 Pro screen so far. Widgets stay solid.");
    else await notice("Wallpaper saved", "Add the widget's position to its Parameter, for example \"habits bottom\". Positions are listed at the top of the script.");
    return;
  }
  if (choice === "Clear wallpaper") {
    clearWallpaper();
    return;
  }
  // Running in the app can wait for notes that are still in iCloud, so history is complete.
  const snap = await loadSnapshot(now, choice === "Rebuild history" ? null : readCache(), true);
  writeCache(snap);
  if (choice === "Rebuild history") {
    await notice("History rebuilt", `${snap.noteDays.length} daily notes read from the last year.`);
    return;
  }
  const previews = { "Preview To do": ["todo", "large"], "Preview Habits": ["habits", "medium"], "Preview This week": ["week", "large"], "Preview Consistency": ["consistency", "large"], "Preview Numbers": ["numbers", "large"], "Preview Upcoming": ["upcoming", "medium"] };
  const [card, family] = previews[choice];
  const w = await buildWidget(card, family, buildView(snap, now), now);
  if (family === "large") await w.presentLarge();
  else await w.presentMedium();
}

// ---------------------------------------------------------------- run

async function runInWidget(now) {
  const family = config.widgetFamily || "medium";
  // Parameter: "<card> [position] [#hex] [year]", for example "habits bottom".
  const words = String(args.widgetParameter || "").trim().toLowerCase().split(/\s+/).filter(Boolean);
  const hex = words.find((x) => x.startsWith("#")) || "";
  const year = words.includes("year");
  const [card = "", pos = ""] = words.filter((x) => !x.startsWith("#") && x !== "year");
  try {
    openVault();
  } catch (e) {
    return messageCard("Vault Widgets", NO_BOOKMARK_HELP);
  }
  let old = readCache();
  try {
    const act = args.widgetAction && args.widgetAction.id;
    if (act === "r") old = null;
    else if (act) await runAction(act, now, old);
    const snap = await loadSnapshot(now, old, false);
    writeCache(snap);
    return await buildWidget(card, family, buildView(snap, now), now, pos, hex, year);
  } catch (e) {
    return messageCard("Vault Widgets", `Something went wrong: ${e.message || e}`);
  }
}

const IN_SCRIPTABLE = typeof ListWidget !== "undefined" && typeof config !== "undefined";

if (IN_SCRIPTABLE && !globalThis.__VAULT_WIDGETS_TEST__) {
  const now = new Date();
  if (config.runsInWidget || config.runsInAccessoryWidget) {
    Script.setWidget(await runInWidget(now));
  } else {
    await runInApp(now);
  }
  Script.complete();
}

if (globalThis.__VAULT_WIDGETS_TEST__) {
  Object.assign(globalThis.__VAULT_WIDGETS_TEST__, {
    parseTasks, collectHomeTasks, toggleTaskLine, headingsOf, readProps, setProp, isOn, parseSettings, formatDay, dailyRel,
    loadSnapshot, loadSettings, buildView, runAction, buildWidget, runInWidget, runInApp, taskActionId, heatStats, checkAccess, readCache,
    isoDate, addDays, weekKeyOf, dayIndexOf, SETTINGS_TEMPLATE, VAULT,
  });
}
