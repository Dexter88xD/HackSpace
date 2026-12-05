# Browser Support

HackSpace supports **Google Chrome** (the required browser) and two additional browsers: **Mozilla Firefox** and **Brave**.

| Browser | Minimum version | Tested with |
|---|---|---|
| Chrome | 111 | Chrome 158, Chromium 159 |
| Firefox | 128 | Firefox 159 |
| Brave | 1.52 | Brave 1.100 (Chromium 158), default Shields |

The minimums come from the CSS features used by Tailwind v4 (`oklch()`, `color-mix()`, `:has()`, container queries).

## What was tested

Each browser was tested with all of the app's features in mind. All pages and functionality available at the time of final validation were covered, at desktop (1366 px) and mobile (390 px) widths, including real-time chat and online status between two users. Pages render the same in all three browsers, and no browser-specific bug was found.

Google and 42 sign-in were checked up to the redirect to the provider.

## Differences between browsers

| Browser | Difference | Impact |
|---|---|---|
| Firefox | Date/time fields use Firefox's own picker. Number fields always show their arrows. | Looks different, works the same. |
| Chrome, Brave | DevTools prints "Failed to load resource" for expected 401 and 404 answers, such as checking the session while logged out. | Not a JavaScript error; the app handles these answers. |
| Brave | None found. Its default Shields (ad and tracker blocking) didn't block anything the app needs. | Same as Chrome. |

## Testing it yourself

1. Open `https://localhost:8443` and accept the local certificate warning (once per browser).
2. Log in, go through the main pages, and check that the layout holds and DevTools shows no JavaScript errors.
