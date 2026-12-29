# Ledger

A personal expense tracker that runs in the browser. It replaced a spreadsheet.

Your data is kept in your browser first and synced between your phone and computers through a private GitHub repository that you own. There is no server run by anyone else, no account to create and nothing to pay for.

Latest version: V3.0.0. [Changelog](CHANGELOG.md).

V3.0.0 redrew every screen. Your data is saved in the same format as before.

## What it does

Ledger has five tabs (Add, Ledger, Overview, People and Travel) and a Settings page behind the gear at the top right. On a phone the tabs are along the bottom. On a computer they are along the top, and several screens show two columns.

The look is paper and ink: figures in Spectral, everything else in Hanken Grotesk, light by default with a dark theme and three text sizes. Motion becomes a plain fade if your device asks for less of it.

### Add

Pick Expense, Income, Transfer or Trip from the title at the top.

- **Expense:** amount, name, category, account and date. On a phone the amount goes in on the app's own number keys. **Split or repeat** lets you tap who is in a split and who paid, see who owes what before you save, and make the expense repeat weekly, monthly or yearly, or spread it over a number of installments.
- **Again:** your most repeated names from the last 30 days, shown under the name field. A tap fills the name, category and split. It never fills the amount.
- **Income:** money from another source, paid into one of your bank accounts. Salary is set under Overview.
- **Transfer:** money moved between two of your bank accounts in the same currency.
- **Trip:** opens Plan a trip on the Travel tab.
- After Save you stay on Add. A message says what was saved, with Undo for eight seconds, or until you close it if you turn that on in Settings.
- What you have typed is kept if you leave Add for another tab and come back.
- On a computer, the month's list sits beside the form.

### Ledger

Your history, newest first. Tap the Day, Week or Month total at the top to switch the view. Search and filter looks through one period or every month, by text and category.

- A day shows your share, and the full amount paid beside it when the two differ.
- What is still to come in the period is folded into one line that opens in place.
- Tap a row to edit it. For a plan you can change this payment, change the whole plan with a preview of what moves before you save, skip one, or end the plan.
- Delete asks for a second tap, and Undo brings the entry back. Card expenses can be refunded from their edit screen.
- On a computer the list and the open entry sit side by side. N opens Add, / searches, [ and ] step through periods and T jumps to today. Settings can turn the shortcuts off.

### Overview

- **The month:** what you spent (your share of splits) compared with the same days last month, a category bar with a legend, and a calendar shaded by spending. Tap a category to see its biggest expenses, or a day to open it in the Ledger. Tap the month's name to pick another month, a whole year, or one account.
- **Year:** spent, income and net for a year, month by month, with your top categories.
- **Cards and accounts:** what each card asks for now, your bank balances and your plans. A card's own screen has Pay, Pay ahead, Reconcile with bank, the due date, the credit left, and tabs for Statement, Not billed and Installments. Plans lists every recurring payment and installment plan with its next date and monthly cost.
- **Money left after bills:** your bank total less what is still to pay (card bills, payments straight from a bank, card spending not billed yet and what you owe people), and what it would be if everyone paid you back.
- **In the bank at month end:** a forecast for any of the next 12 months, with each part of it listed, a table of all 12 months, and your salary.

### People

Balances per person and per currency, with a running balance on each line.

- Split modes are: they owe all, you owe all, even, and custom amounts.
- Settle up takes all of a balance or part of it, never more than the balance. Undo is available. Once a balance is paid in full, what it covered stays off the statement.
- Snapshot turns a person's statement into a picture you can copy or save.

### Travel

A trip has its own ledger, kept apart from your real one until you finish it. Use it when a trip means several currencies and card statements that arrive weeks later with a foreign fee in them.

- **Plan trip** asks where, the start, the number of days, a budget, the card and estimated rates.
- A trip holds expenses in any currency, added much as on Add (name, category, account, split, refunds). A foreign one shows its local price and an estimate in PHP until it is final.
- On the Statements tab you type the PHP amount from each card's statement. That makes the expense final. A statement total can check what you typed.
- The top of a trip shows what you spent, the budget and what is left, and a cell for each day. When exactly one open trip includes today, the Travel tab opens it. A trip can be read offline; only its edit controls lock.
- **Finish trip**, on the Summary tab, adds the expenses to your Ledger, each on the day it was spent, in PHP, and keeps the local price with it. Splits are worked out on the final amount. Undo brings it all back for a few seconds.
- Until then nothing from the trip reaches your balances, totals, forecast or People. Overview and the card screens say how much is still outside your Ledger.
- **See it in the Ledger** on a finished trip lists only its entries.
- Update every device before your first trip.

### Settings

- **Accounts and cards:** bank accounts, credit cards, card colours, and what new entries start with. Removing an account that is in use offers to move its entries and plans first, and removed accounts can be restored.
- **People and categories.**
- **Sync and backup:** connect GitHub, Sync now, save a backup file or a spreadsheet, and bring in a backup. Bringing one in never deletes anything.
- **Look and currency:** light, dark or matching your device, text size, the currency new expenses start in, keeping Undo until you close it, and keyboard shortcuts on a computer.
- A dot on the gear appears when something needs attention, and a card at the top of Settings says when there is no recent backup.

### Other things

- PHP is the base currency. A foreign expense keeps its original amount and the rate you typed, so history does not shift.
- It works offline and can be installed as an app from your browser's menu.

## What it does not do

- Connect to banks or import bank feeds.
- Scan receipts.
- Set budgets or savings goals, apart from one overall budget on each trip.
- Support several users or shared accounts.
- Run as a native phone app or send notifications.
- Track investments.
- Store account or card numbers.
- Work out card interest, late fees or minimum payments. It assumes you pay the full statement.
- Look up exchange rates online. You type the rate.

## How it works

```mermaid
flowchart LR
    A[Browser on your computer] -->|saves at once| B[(Copy in the browser)]
    B -->|checked sync| C[(Private GitHub repo)]
    C -->|pull on open| D[Browser on your phone or other computer]
```

- **Local first.** Every change is saved in your browser straight away, so the app works offline.
- **Two repositories.** The app code is in this public repo and is served as a static site. Your data is in a separate private repo that only you can read.
- **One device at a time.** Sync is a handoff, not live merging. On open, Ledger checks for newer data and downloads it. After a change it pushes, then confirms the push landed before it says Synced. If both sides changed, you choose which version to keep, or combine them. What you do not keep is saved to your Downloads first. While offline, Ledger is read-only unless you choose to edit anyway.
- **Plain files.** Data is stored as readable JSON, one file per month, with money held in whole centavos so nothing rounds. Totals, balances and forecasts are worked out when a screen opens and are never stored. The repo history is also your backup.

## Make your own Ledger

There is no shared server, so each person runs their own copy with their own two GitHub repos. Nothing is shared with the author or anyone else, and it costs nothing.

You need a free [GitHub](https://github.com) account and a current browser. You do not need to install anything or write code.

| Repo | Visibility | Holds |
|---|---|---|
| App (your copy of this project) | Public | Code only. GitHub Pages needs a public repo on a free account. It never holds your data. |
| Data (yours alone) | Private | Your entries, as small JSON files. |

The author's own copy is live at https://seanabasta.github.io/ledger-web-app/. Making your own copy is the safer route, because you decide what code runs with your token and when it updates. If you know the author and trust the code deployed there, you can use that copy with your own private data repo and your own token (steps 2 and 3 below). Your data stays in your browser and your repo, and the author never sees it.

### 1. Make your own copy of the app

A fork is the easiest way and needs no command line.

1. Sign in to GitHub and click Fork at the top of this page. Keep the name or choose your own.
2. In your fork, open the Actions tab and enable workflows. GitHub turns them off on forks.
3. In your fork, go to Settings, then Pages, and set Source to GitHub Actions.
4. Back in the Actions tab, open Deploy to GitHub Pages and click Run workflow. When it turns green, your app is live at `https://<your-username>.github.io/<your-fork-name>/`. Bookmark it.

<details>
<summary>Command line instead of a fork</summary>

Create an empty public repo on GitHub, then:

```bash
git clone https://github.com/SeanAbasta/ledger-web-app.git my-ledger
cd my-ledger
git remote set-url origin https://github.com/<your-username>/<your-repo>.git
git push -u origin main
```

Then do steps 2 to 4 above: enable Actions if asked, set Pages to GitHub Actions, run the workflow.

</details>

### 2. Make your private data repo and a token

1. Create a new private repo for your data. Any name works. Tick "Add a README" so it has a first commit.
2. On GitHub, go to Settings, Developer settings, Personal access tokens, Fine-grained tokens, Generate new token.
3. Set the resource owner to you and the expiration to a date within a year. Write the date down.
4. Under Repository access, choose Only select repositories and pick only your data repo.
5. Under Permissions, set Contents to Read and write. Nothing else.
6. Generate the token and copy it. GitHub shows it once.

### 3. Connect your devices

1. Open your app link, tap the gear, then Sync and backup, then Connect GitHub. On a new copy, "Set up sync" under Getting started on the Add screen does the same.
2. Enter your GitHub username, your data repo name, the token and its expiry date, then press Connect.
3. Do the same on your phone and any other computer. Each one downloads your data on first open.

From then on, Ledger pushes each change to your data repo a few seconds after you make it.

### Day to day

1. Open Ledger and wait for "Getting your latest entries" to finish. A message at the top of the screen tells you if it could not sync.
2. Work as usual.
3. Before you switch to another device, tap the gear, then Sync and backup, then Sync now, and wait until it says Synced and that it is safe to close.

With sync set up and no connection, Ledger says "You're offline" and you can look but not change anything. Press Sync now when the connection is back, or Edit anyway to keep entering; those changes stay on that device until it syncs.

### Updating your copy

Your copy does not update by itself. When the author releases a new version:

- If you forked, open your fork's page and click Sync fork, then Update branch. The site rebuilds and redeploys in about a minute.
- If you cloned, pull the new changes into your copy and push them to your repo.

Then reload the app. If you installed it, close it and open it again. An update only replaces the app's code. It does not touch your data repo or your browser's copy. If a release ever changes how data is stored, its notes will say what to do. Releases so far have only added to what is stored, so an older copy keeps working with data saved by a newer one, but update your phone and computers so they show the same screens. Before a large update, such as V3.0.0, sync and save a backup file first. [CHANGELOG.md](CHANGELOG.md) lists what changed in each version.

### Limits

Your copy is your own repo on your own account, so its site size, bandwidth and build limits are yours, and your data counts against your own API limits. For one person none of this comes close to a limit: the app is a few hundred kilobytes and a month of entries is tens of kilobytes.

### When something goes wrong

| What you see | What it means | What to do |
|---|---|---|
| Your GitHub token expired | The token passed its expiry date or was revoked. | Create a new token (step 2), then press Replace token on each device. Your data is safe on the device meanwhile. |
| Your computer (or phone) and GitHub are different | Both sides changed since they last synced. | Choose Combine both (recommended), Keep this computer or phone, or Keep GitHub. A copy is saved to your Downloads first. |
| You're offline | There is no connection. Ledger holds back edits so your other device's data stays safe. | Reconnect and press Sync now, or choose Edit anyway if you are sure. |
| Sync is paused, or Sync didn't work | GitHub's rate limit, or another error. | Press Sync now. A paused sync also tries again by itself. |
| The download had an error | What came from GitHub did not pass its check, and nothing was changed. | Press Download again. |
| Can't open your data repo | The token cannot reach that repo. | Check the repo name, and that the token is limited to that repo with Contents read and write. |
| Pages shows a 404 | Pages is not turned on yet. | Settings, Pages, Source: GitHub Actions, then run the workflow again. |
| The workflow will not run on a fork | GitHub disables Actions on forks. | Open the Actions tab and enable workflows. |
| Browser data cleared | The local copy and the saved token are gone. | Connect GitHub again and Ledger downloads your data, or bring in a backup file in Settings. |
| A dot on the gear | The token is expired or close to expiry, a sync is failing, or there is no recent backup. | Open Settings. |

Save a backup file from Settings now and then. The data repo's history is a backup too, because GitHub keeps every earlier version.

## Privacy and security

- Your data stays in your browser and in a private repo you control.
- The app has no analytics and no third-party scripts. Its Content Security Policy only allows requests to `api.github.com`.
- The fonts ship with the app. Nothing is loaded from a font service or any other site.
- The service worker caches only the app's own files, never your data and never requests to GitHub.
- Sync uses a GitHub token limited to the data repo and stored in your browser. Anyone with access to that browser profile, or a malicious script on the page, could use it, so keep your devices locked.
- A private repo is still stored on GitHub's servers. Do not put anything in Ledger that you would not put in a private repository.
- Never commit tokens or data to this repo. The deploy workflow fails if the build contains something that looks like a token.

## Versions

Ledger is deployed and in daily use. Sync between a Mac and a Windows PC has been confirmed against a real GitHub repo. It is a personal project, so keep a backup.

| Version | What changed |
|---|---|
| V3.0.0 | Every screen redrawn, five tabs with a new Overview, and fixes for exchange rates, a refund total and sync |
| V2.1.5 | Bug fix: editing or deleting a paid item no longer reopens a settled statement |
| V2.1.4 | Bug fix: settling stays settled when an expense is added afterwards |
| V2.1.3 | People: settled people are tucked under a Settled up section |
| V2.1.2 | Travel: one word per thing, a Statements tab, the running trip opens directly, a fuller concluded record |
| V2.1.1 | Travel: readable offline, a day row and budget bar, estimated and final figures, a concluded record |
| V2.1.0 | Travel: a trip ledger with several currencies, a statement step, and Conclude |
| V2.0.3 | Smaller amount field on a computer, clearer Data health wording, Windows High Contrast support |
| V2.0.2 | Tablet top bar, keyboard use of the edit pane, Add keeps what you typed, skip link and headings |
| V2.0.1 | New icon, Undo no longer refills Add later, wording fixes |
| V2.0.0 | People and Coming up, Undo, part settle, Again chips, Edit plan, Data health, the paper and ink look, text size, a two-pane layout and shortcuts on a computer |
| V1.4.1 | Anodized look: silver and space black, a ring around Spent, a calendar of days, drawn icons |
| V1.4.0 | Stay on Add after saving, category buttons, split preview, search all months, your share on split rows, a second tap to delete |
| V1.3.1 | One-off income, transfers between bank accounts, recurring list, planned spending in the chart, Year report, full prices on split statements |
| V1.3.0 | Tap to pick people in splits, Ledger category filter, Dashboard account filter, category breakdown on the chart, forecast chart for 3, 6 or 12 months |
| V1.2.4 | Safer removal of accounts and cards, editable card payments, salary "Paid into" |
| V1.2.2 | Grouped background, rounded figures, bottom tab bar on phones, card colours |
| V1.2.0 | Card statements, Reconcile with the bank, Pay all, default accounts, motion |
| V1.1.0 | Credit cards, transfers, refunds, card bills in the forecast |
| V1.0.x | First release, dark mode, editing, Owed to you |

## Built with

- React and TypeScript, bundled with Vite
- IndexedDB for the local copy
- The GitHub REST API (Git Data) for sync
- GitHub Pages and GitHub Actions for hosting
- Vitest for the tests, more than 600 of them, run before every deploy
- Spectral and Hanken Grotesk, self-hosted and trimmed to the characters the app uses

It was written with help from Claude Code.

## Run it locally

You do not need this to use Ledger. It is for changing the code. You need [Node.js](https://nodejs.org).

```bash
git clone https://github.com/SeanAbasta/ledger-web-app.git
cd ledger-web-app
npm install
npm run dev
```

Open the address the terminal prints, plus the app path. It is usually `http://localhost:5173/ledger-web-app/`.

Other commands:

```bash
npm test          # run the tests
npm run build     # type check and production build into dist/
npm run preview   # serve the production build locally
```

## License

No license has been chosen yet, so all rights are reserved.

The app ships two fonts, Spectral and Hanken Grotesk, under the SIL Open Font License 1.1. The texts are in [LICENSES](LICENSES/).
