// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: green; icon-glyph: vial;

// Vault Access Test
// Answers one question: can a Scriptable widget read and write your vault, including from a tap?
//
// 1. Scriptable > Settings > File Bookmarks: add your vault folder, name it "Obsidian".
// 2. Run this script in Scriptable. It reports what it can do from inside the app.
// 3. Add a medium Scriptable widget, pick this script, set "When Interacting" to "Run Script".
// 4. Tap "+1" on the widget. If the number goes up, taps can write to the vault in place.
//
// It only touches one file, widget-test.md, in the top level of the vault. Delete it when done.

const BOOKMARK = "Obsidian";
const FILE = "widget-test.md";

function probe(bump) {
  const out = { steps: [], count: null };
  const step = (name, fn) => {
    try {
      const v = fn();
      out.steps.push(`${name}: ${v === undefined ? "ok" : v}`);
      return true;
    } catch (e) {
      out.steps.push(`${name}: FAILED (${e.message || e})`);
      return false;
    }
  };
  const fm = FileManager.local();
  let root = null;
  if (!step("Bookmark", () => {
    if (!fm.bookmarkExists(BOOKMARK)) throw new Error(`no bookmark named "${BOOKMARK}"`);
    root = fm.bookmarkedPath(BOOKMARK);
    return "found";
  })) return out;
  step("List folder", () => `${fm.listContents(root).length} items`);
  const path = fm.joinPath(root, FILE);
  let count = 0;
  step("Read", () => {
    if (!fm.fileExists(path)) return "no test file yet";
    const m = /count: (\d+)/.exec(fm.readString(path) || "");
    count = m ? Number(m[1]) : 0;
    return `count is ${count}`;
  });
  if (bump || !fm.fileExists(path)) {
    const next = bump ? count + 1 : count;
    if (step("Write", () => {
      fm.writeString(path, `---\ncount: ${next}\n---\nWritten by Vault Access Test.\n`);
      const m = /count: (\d+)/.exec(fm.readString(path) || "");
      if (!m || Number(m[1]) !== next) throw new Error("read back did not match");
      return `count is now ${next}`;
    })) count = next;
  }
  out.count = count;
  return out;
}

const where = config.runsInWidget ? "widget" : "app";
const tapped = !!(args.widgetAction && args.widgetAction.id === "bump");
const result = probe(tapped || !config.runsInWidget);

if (config.runsInWidget) {
  const w = new ListWidget();
  w.backgroundColor = new Color("#0e0e11");
  const head = w.addStack();
  head.centerAlignContent();
  const t = head.addText(`Vault test: ${result.count === null ? "no access" : result.count}`);
  t.font = Font.boldSystemFont(16);
  t.textColor = Color.white();
  head.addSpacer();
  const btn = head.addStack();
  btn.setPadding(6, 14, 6, 14);
  btn.cornerRadius = 10;
  btn.backgroundColor = new Color("#f97316");
  btn.setAction("Add one", { id: "bump" });
  const b = btn.addText("+1");
  b.font = Font.boldSystemFont(15);
  b.textColor = Color.black();
  w.addSpacer(6);
  const lines = [`Ran in the ${where}${tapped ? ", from a tap" : ""} at ${new Date().toLocaleTimeString()}`].concat(result.steps);
  for (const s of lines) {
    const l = w.addText(s);
    l.font = Font.systemFont(11);
    l.textColor = new Color("#c4c4d0");
    l.lineLimit = 1;
  }
  Script.setWidget(w);
} else {
  const a = new Alert();
  a.title = "Vault access, from the app";
  a.message = result.steps.join("\n") + "\n\nNow add this script as a medium widget and tap +1.";
  a.addAction("OK");
  await a.presentAlert();
}
Script.complete();
