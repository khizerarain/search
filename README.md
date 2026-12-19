# Search

Find the best extension, not the first one.

Search is a Chrome extension that re-sorts Chrome Web Store search results by popularity. When you search the store, it shows the same listings with the extensions that have the most users first, instead of Google's default ranking.

## Why

Chrome Web Store search cards show a rating, but they do not show user counts, and the default order is not "most popular." Search puts the numbers on each result and lets you sort by them.

## What it does

- Reads the Web Store search you already opened.
- Sorts by most users, highest rating, most reviews, or store order.
- Shows user count, rating, and rating count on each result.
- Filters out listings below a minimum user count or rating.
- Works in the browser. No server and no account.
- Does not collect or send your data. See [PRIVACY.md](PRIVACY.md).

## Why it does not rewrite the store page

Chrome blocks extensions from running scripts on `chromewebstore.google.com`, and it also blocks extension fetches to that site. Search opens the current search as page source for a moment, reads the listing data embedded there, then puts the store page back. The sorted results appear in the popup.

## Load it unpacked

1. Open `chrome://extensions`.
2. Turn on **Developer mode**.
3. Click **Load unpacked**.
4. Choose this folder.
5. Open a Web Store search, for example [ad blocker](https://chromewebstore.google.com/search/ad%20blocker).
6. Click the Search icon.

## How it works

The popup reads the current search query. Search then opens that search's page source in the same tab, captures it, and parses the listing data. User counts are in that data even though the search cards do not print them. The tab returns to the normal store search when the read finishes.

The permissions are local storage, temporary access to the current tab, and permission to save the current page so the listing data can be read.

## Limits

- Sorting covers the first page of store results, which is what the search loads first.
- The store tab briefly shows page source while Search reads the user counts.
- User count is not the same as quality. Use the rating filter with it.
- Google can change the store's embedded data. The parser will need maintenance.

## Develop

```bash
node test/parser.test.js
```

The parser test uses a saved search page at `%TEMP%\cws-search.html` if you have one, or set `CWS_SEARCH_HTML`.
