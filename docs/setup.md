# Set up your own Ledger

There is no shared server, so each person runs their own copy with their own two GitHub repos. Nothing is shared with the author or anyone else, and it costs nothing.

You need a free [GitHub](https://github.com) account and a current browser. You do not need to install anything or write code.

| Repo | Visibility | Holds |
|---|---|---|
| App (your copy of this project) | Public | Code only. GitHub Pages needs a public repo on a free account. It never holds your data. |
| Data (yours alone) | Private | Your entries, as small JSON files. |

You can also use the [author's live copy](https://seanabasta.github.io/ledger-web-app/) with your own private data repo and token (steps 2 and 3). Your data stays in your browser and your repo, and the author never sees it. Making your own copy is the safer route, because you decide what code runs with your token and when it updates. Use the author's copy only if you trust the code deployed there.

## 1. Make your own copy of the app

A fork is the easiest way and needs no command line.

1. Sign in to GitHub and click Fork at the top of [the project page](https://github.com/seanabasta/ledger-web-app). Keep the name or choose your own.
2. In your fork, open the Actions tab and enable workflows. GitHub turns them off on forks.
3. In your fork, go to Settings, then Pages, and set Source to GitHub Actions.
4. Back in the Actions tab, open Deploy to GitHub Pages and click Run workflow. When it turns green, your app is live at `https://<your-username>.github.io/<your-fork-name>/`. Bookmark it.

<details>
<summary>Command line instead of a fork</summary>

Create an empty public repo on GitHub, then:

```bash
git clone https://github.com/seanabasta/ledger-web-app.git my-ledger
cd my-ledger
git remote set-url origin https://github.com/<your-username>/<your-repo>.git
git push -u origin main
```

Then do steps 2 to 4 above: enable Actions if asked, set Pages to GitHub Actions, run the workflow.

</details>

## 2. Make your private data repo and a token

1. Create a new private repo for your data. Any name works. Tick "Add a README" so it has a first commit.
2. On GitHub, go to Settings, Developer settings, Personal access tokens, Fine-grained tokens, Generate new token.
3. Set the resource owner to you and the expiration to a date within a year. Write the date down.
4. Under Repository access, choose Only select repositories and pick only your data repo.
5. Under Permissions, set Contents to Read and write. Nothing else.
6. Generate the token and copy it. GitHub shows it once.

## 3. Connect your devices

1. Open your app link, tap the gear, then Sync and backup, then Connect GitHub. On a new copy, "Set up sync" under Getting started on the Add screen does the same.
2. Enter your GitHub username, your data repo name, the token and its expiry date, then press Connect.
3. Do the same on your phone and any other computer. Each one downloads your data on first open.

From then on, Ledger pushes each change to your data repo a few seconds after you make it.

## Day to day

1. Open Ledger and wait for "Getting your latest entries" to finish. A message at the top of the screen tells you if it could not sync.
2. Work as usual.
3. Before you switch to another device, tap the gear, then Sync and backup, then Sync now, and wait until it says Synced and that it is safe to close.

With sync set up and no connection, Ledger says "You're offline" and you can look but not change anything. Press Sync now when the connection is back, or Edit anyway to keep entering; those changes stay on that device until it syncs.

## Keeping your copy up to date

Your copy does not update by itself. When the author releases a new version:

- If you forked, open your fork's page and click Sync fork, then Update branch. The site rebuilds and redeploys in about a minute.
- If you cloned, pull the new changes into your copy and push them to your repo.

Then reload the app. If you installed it, close it and open it again. An update only replaces the app's code. It does not touch your data repo or your browser's copy. If a release ever changes how data is stored, its notes will say what to do. Releases so far have only added to what is stored, so an older copy keeps working with data saved by a newer one, but update your phone and computers so they show the same screens. Before a large update, such as V3.0.0, sync and save a backup file first. [CHANGELOG.md](../CHANGELOG.md) lists what changed in each version.

## Limits

Your copy is your own repo on your own account, so its site size, bandwidth and build limits are yours, and your data counts against your own API limits. For one person none of this comes close to a limit: the app is a few hundred kilobytes and a month of entries is tens of kilobytes.

## When something goes wrong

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
