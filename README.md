<img src="public/icon.svg" width="72" height="72" alt="">

# Ledger

A personal expense tracker for your phone and computer. It runs in the browser and works offline.

[Open the app](https://seanabasta.github.io/ledger-web-app/) · [Set up your own copy](docs/setup.md) · [What changed](CHANGELOG.md)

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/overview-dark.png"><img src="docs/images/overview-light.png" width="100%" alt="The Overview screen on a computer: 53,399.67 pesos spent in December, compared with the same days in November, a bar of spending by category, and a calendar with the heavier days shaded darker."></picture>

Ledger replaced a spreadsheet. It shows how much you have spent this month, which card bills are coming, who owes you, and what is left once the bills are paid.

You can try it without an account. Open the app, type an amount and press Save. What you enter stays in your browser.

## What it does

<table>
  <tr>
    <td width="33%" valign="top"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/add-dark.png"><img src="docs/images/add-light.png" width="100%" alt="The Add screen on a phone: 320 typed on number keys, named Lunch, in the Food category."></picture></td>
    <td width="33%" valign="top"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/ledger-dark.png"><img src="docs/images/ledger-light.png" width="100%" alt="The Ledger screen: totals for today, this week and this month above a list of expenses by day."></picture></td>
    <td width="33%" valign="top"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/card-dark.png"><img src="docs/images/card-light.png" width="100%" alt="A credit card screen: 39,443 pesos to pay by January 10, with Pay and Reconcile with bank buttons above the statement."></picture></td>
  </tr>
  <tr>
    <td valign="top"><b>Add an expense</b><br>Type the amount, name it and pick a category. Splitting and repeating are one tap away.</td>
    <td valign="top"><b>See where it went</b><br>Totals for the day, week and month sit above the list. Search covers every month.</td>
    <td valign="top"><b>Keep up with cards</b><br>Each card shows what to pay and when. Check its statement against the bank, and follow installments.</td>
  </tr>
</table>

<table>
  <tr>
    <td width="33%" valign="top"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/money-left-dark.png"><img src="docs/images/money-left-light.png" width="100%" alt="The Money left screen: 107,676 pesos left after rent, a card bill, internet and card spending not billed yet."></picture></td>
    <td width="33%" valign="top"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/person-dark.png"><img src="docs/images/person-light.png" width="100%" alt="A person's page: Alex owes 2,426.67 pesos for two shared expenses, with a button to record the payment."></picture></td>
    <td width="33%" valign="top"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/trip-dark.png"><img src="docs/images/trip-light.png" width="100%" alt="A trip to Tokyo: 6,591 pesos spent of a 50,000 peso budget, with expenses in yen and their peso estimates."></picture></td>
  </tr>
  <tr>
    <td valign="top"><b>Know what is left</b><br>Your bank balance, less every bill and card charge still to pay. A forecast covers the next 12 months.</td>
    <td valign="top"><b>Settle up with people</b><br>Split an expense and Ledger keeps the balance. Record all or part of a payment.</td>
    <td valign="top"><b>Track a trip</b><br>Log expenses in any currency against a budget. They join your main records when the trip is finished.</td>
  </tr>
</table>

The people, accounts and amounts in these pictures are made up. [Using Ledger](docs/guide.md) covers every screen in detail.

### What it leaves out

Ledger does not connect to banks, scan receipts, track investments or send notifications. It is for one person, so there are no shared accounts. You type exchange rates yourself, and it assumes you pay card statements in full, so it does not work out interest or late fees. The base currency is the Philippine peso.

## Where your data lives

```mermaid
flowchart LR
    A[Ledger on your phone] <--> C[(Your private<br>GitHub repository)]
    B[Ledger on your computer] <--> C
```

Every change is saved in your browser first. If you want the same records on more than one device, Ledger syncs them through a private GitHub repository in your own account. The project runs no server of its own, and a free GitHub account is enough.

- Entries are kept in plain JSON files, one per month, that you can read without the app. The repository's history keeps earlier versions.
- Amounts are stored as whole centavos, which avoids decimal rounding errors in the totals.
- Sync is made for one person moving between devices. If two devices change before syncing, Ledger asks which version to keep or combines them, and saves a copy first.
- When sync is on and the connection drops, Ledger is read-only unless you choose to edit anyway.

## Privacy

The app has no analytics, ads or third-party scripts, and its fonts are included. The browser is told to block it from contacting anything except its own site and GitHub's API.

Sync needs a GitHub token, which you limit to that one data repository. The token is kept in your browser, so anyone who can use your browser profile could use it too. Your records are private on GitHub, but they are still stored on GitHub's servers and are not encrypted by Ledger.

## Set up your own copy

You need a free GitHub account and a current browser. There is nothing to install and no code to write.

1. Fork this repository and turn on GitHub Pages. That gives you your own copy of the app at your own address.
2. Create a private repository for your data, and a token that can reach only that repository.
3. Open your copy on each device and connect it with the token.

The [setup guide](docs/setup.md) has each step in full, along with updating and fixing common problems.

## How it is built

Ledger is written in React and TypeScript and built with Vite. It stores data in IndexedDB and syncs through the GitHub REST API. GitHub Actions runs more than 600 tests before each release is published to GitHub Pages.

Ledger was written with help from Claude Code.

To run it on your computer, install [Node.js](https://nodejs.org), then:

```bash
git clone https://github.com/seanabasta/ledger-web-app.git
cd ledger-web-app
npm install
npm run dev
```

Open the address the terminal prints. `npm test` runs the tests and `npm run build` makes a production build.

## License

Ledger is under the [PolyForm Noncommercial License 1.0.0](LICENSE.md). You may use, copy, change and share it for free for any noncommercial purpose, such as tracking your own expenses, studying the code or a hobby project. Charities, schools and government institutions may use it too. If you share it, include the license and its copyright line. Commercial use is not allowed without permission.

The Spectral and Hanken Grotesk fonts keep their own license, the [SIL Open Font License 1.1](LICENSES/).
