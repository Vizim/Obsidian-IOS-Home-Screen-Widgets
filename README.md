# Vault Widgets

Interactive iPhone Home Screen widgets for an Obsidian vault, built with [Scriptable](https://scriptable.app).

Tick tasks, tick habits and log numbers straight from the Home Screen, without opening an app. Everything is read from and written to the plain markdown files in your vault. There is no account, no server and no sign-in, and nothing leaves your phone.

<p>
  <img src="screenshots/home-screen.png" width="270" alt="Home Screen with the Numbers and Consistency widgets">
  <img src="screenshots/todo.png" width="270" alt="To do widget">
  <img src="screenshots/week.png" width="270" alt="This week widget">
</p>

> **Status: first public release.** This script was adapted from a private version I use every day. It has been tested on an iPhone 17 Pro and not yet on other models. It edits your notes, so try it on a test vault first and keep a backup. Bug reports are welcome.

## What you get

One script, six cards. Each widget shows one card, picked by a word in the widget's Parameter.

| Card | Parameter | What it shows | What you can tap |
| --- | --- | --- | --- |
| To do | `todo` | Open tasks, most urgent first, tagged with the heading they sit under | A task, to tick it off |
| Habits | `habits` | Today's habits, a progress ring and your streak | A habit, to tick today |
| This week | `week` | A bar per day and a seven-day grid per habit | Any past or current day in the grid |
| Consistency | `consistency` | A heatmap of habit activity, half a year or a full year | Opens Obsidian |
| Numbers | `numbers` | The latest value of things you log, with a trend chart | Plus and minus to log |
| Upcoming | `upcoming` | Your next calendar events | An event, to open Calendar |

All six come in small, medium and large. Medium and large cards have a refresh button.

<p>
  <img src="screenshots/numbers.png" width="270" alt="Numbers widget">
  <img src="screenshots/consistency.png" width="270" alt="Consistency widget">
  <img src="screenshots/upcoming.png" width="270" alt="Upcoming widget">
</p>

The screenshots are from my private build with sample text and numbers drawn in. The public script draws the same cards. The Numbers card is titled "Numbers" by default, and you can rename it.

## Setup

You need an iPhone, the Obsidian app with a vault on the phone, and the free Scriptable app.

1. **Add the script.** In Scriptable, create a new script, name it `Vault Widgets`, and paste in the contents of `Vault Widgets.js`.
2. **Point Scriptable at your vault.** In Scriptable open Settings, then File Bookmarks, add your vault folder and name the bookmark `Obsidian`.
3. **Check access.** Run the script and choose "Check vault access". It tells you whether it can see the vault and write to it.
4. **Create the settings note.** Run the script again and choose "Create settings note". This adds `Widget.md` to your vault. Open it in Obsidian and edit the tables. Daily notes are found automatically from Obsidian's Daily notes settings.
5. **Add a widget.** Long-press the Home Screen, add a Scriptable widget, then long-press it and choose Edit Widget:
   - Script: `Vault Widgets`
   - When Interacting: `Run Script`
   - Parameter: a card name, for example `todo`

To try it without touching your own notes, use the demo vault: on a computer run `node tools/make-demo-vault.mjs`, copy the `demo-vault` folder to iCloud Drive, and bookmark that folder.

## The settings note

Habits, goals and options live in a markdown note in your vault, `Widget.md`, so you change them in Obsidian like any other note. After editing, tap the refresh arrows on a widget.

```markdown
## Habits

| Habit | Property | Icon | Weekly goal |
| --- | --- | --- | --- |
| Gym | gym | dumbbell | 4 |
| Read | read | book | 7 |

## Numbers

| Name | Property | Unit | Step | Type |
| --- | --- | --- | --- | --- |
| Calories | calories | kcal | 100 | total |
| Weight | weight | lb | 0.2 | measure |

## Task notes

- Projects/

## Options

- Daily notes folder:
- Daily note format:
- Accent: #f97316
- Vault name:
- Numbers title: Numbers
- Numbers habit:
- Stamp done date: no
```

- **Habits.** One row per habit. Property is the name used in each daily note. Weekly goal is how many days a week you are aiming for. Icon is a short name from the list near the top of the script, or any SF Symbol name.
- **Numbers.** Type `total` adds up over the day and starts at zero, like calories. Type `measure` is a reading that carries on from the last one, like weight. The first measure is the one that gets charted. Step is how much one tap of plus or minus changes it.
- **Task notes.** Daily notes are always included. List other notes or folders to pull in their tasks.
- **Options.** Leave the two daily note lines empty and the script uses Obsidian's own Daily notes settings, so notes are found wherever Obsidian creates them. Fill them in only to override that. Formats use Obsidian's date tokens, such as `YYYY-MM-DD` or `YYYY/MM/YYYY-MM-DD`. Vault name is only used so a tap on a card title opens the right vault. Numbers habit picks which habit the Numbers card features.

## Where your data lives

Everything is stock Obsidian: checkbox tasks, Properties and Daily notes. No plugins are needed.

Habits and numbers are properties at the top of each daily note:

```markdown
---
gym: true
read: true
calories: 1800
weight: 172.4
---
```

Ticking a habit on the widget sets that one property to `true` or `false`. If the day has no note yet, one is created with only the properties in it.

Tasks are ordinary checkbox lines. Ticking one on the widget changes `[ ]` to `[x]` on that line and nothing else.

```markdown
## Admin
- [ ] Renew the car registration due:2026-12-24
- [ ] Send the quarterly report !!
```

### Due dates and priority

Three spellings are understood, so existing tasks should rank without changes:

| | Due date | Priority |
| --- | --- | --- |
| Plain text | `due:2026-12-24`, `due:fri`, `due:tomorrow` | `!` and `!!` |
| Tasks plugin | the calendar symbol followed by a date | the priority symbols |
| Dataview | `[due:: 2026-12-24]` | `[priority:: high]` |

### What shows on the To do card

- From daily notes: every open task from the last 7 days.
- From the notes you list under "Task notes": only tasks that have a due date or a priority.
- Order: overdue, due today, priority, carried over from earlier days, then everything else.

When there are more tasks than fit, the card shows the top ones and a count of the rest. Ticking a task frees a row for the next one.

## Parameter reference

```
<card> [position] [#hex] [year]
```

- `todo`, `habits`, `week`, `consistency`, `numbers`, `upcoming`
- `consistency year` shows a full year on the large size.
- A hex colour recolours one widget: `week #22c55e`.
- With no Parameter, large shows To do, medium shows Habits and small shows Numbers.

### See-through background (experimental)

iOS widgets cannot be transparent. The script fakes it by cutting the wallpaper behind each widget slot out of a screenshot. Run the script, choose "Set wallpaper", pick a screenshot of an empty Home Screen page, then add the widget's position to its Parameter, for example `habits bottom`.

- small: `top-left`, `top-right`, `middle-left`, `middle-right`, `bottom-left`, `bottom-right`
- medium: `top`, `middle`, `bottom`
- large: `top`, `bottom`

The positions are only measured for the iPhone 17 Pro screen so far. On other phones widgets stay solid.

## Privacy

- The script makes no network requests. The Upcoming card reads your calendar through iOS, on the phone.
- It reads your daily notes, the notes you list under "Task notes" and `Widget.md`.
- It writes only to daily notes and to listed notes, and only the one line or property you tapped. The two exceptions are both things you start from the menu: "Create settings note" adds `Widget.md`, and "Check vault access" writes and deletes a tiny test file.
- Between runs it keeps one small file in Scriptable's own folder with the day-by-day habit and number values, so the heatmap does not re-read a year of notes on every refresh. Note text is never stored there.

## Limits worth knowing

- **Refresh timing belongs to iOS.** The script asks for a refresh every 15 minutes. iOS decides when it happens. Tap the refresh arrows when you want it now.
- **Taps are not instant.** A tap wakes the script, edits the note and redraws, so there is a short delay.
- **No scrolling or typing.** Widgets cannot do either. Add tasks in Obsidian.
- **Notes still in iCloud.** A daily note that has not been downloaded to the phone is skipped when building history. Run the script in Scriptable and choose "Rebuild history" to fetch them.
- **The streak counts habit days.** A day is active when at least one habit is ticked.
- **iPhone only.**

## Troubleshooting

- **Taps do nothing.** Check that "When Interacting" is set to "Run Script". If it is and taps still do nothing, set `TAPS` to `"app"` near the top of the script. A tap then opens Scriptable for a moment to make the change.
- **"Script not found" on the widget.** The widget lost track of the script, usually after a rename. Open Edit Widget and pick the script again.
- **The widget says to add a File Bookmark.** The bookmark must be named exactly `Obsidian`, or change `BOOKMARK` at the top of the script to match yours.
- **Habits card says to add rows.** `Widget.md` is missing or its Habits table is empty.

## Development

The logic runs under Node with Scriptable stubbed out and an in-memory vault:

```
node test/run.mjs
```

The tests cover task parsing in all three spellings, property edits, the settings note, every card in every size, and that nothing outside daily notes and listed notes is ever written.

## Background

I built this for my own planner first. That version is fully custom, syncs through my own cloud backend and is not public. This repository is the same widget design rebuilt on plain Obsidian files so anyone can use it without hosting anything.

## Licence

MIT. See `LICENSE`.
