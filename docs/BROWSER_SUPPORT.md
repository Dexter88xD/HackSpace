# Browser Support

HackSpace supports **Google Chrome** (the required browser) and two additional browsers: **Mozilla Firefox** and **Microsoft Edge**.

| Browser | Minimum version | Tested with |
|---|---|---|
| Chrome | 111 | Chrome 158, Chromium 159 |
| Firefox | 128 | Firefox 159 |
| Edge | 111 | Edge 158 |

The minimums come from the CSS features used by Tailwind v4 (`oklch()`, `color-mix()`, `:has()`, container queries).

## What was tested

Each browser was tested with all of the app's features in mind: email sign-up and login, hackathons, teams, submissions, judging and ranking, chat and online status, friends, profile and API keys, and administration, at desktop (1366 px) and mobile (390 px) widths. Google and 42 sign-in were tested too. Pages render the same in all three browsers, and no browser-specific bug was found.

## Differences between browsers

| Browser | Difference | Impact |
|---|---|---|
| Firefox | Date/time fields use Firefox's own picker. Number fields always show their arrows. | Looks different, works the same. |
| Chrome, Edge | DevTools prints "Failed to load resource" when the server refuses a request, such as checking the session while logged out or a wrong password. | Not a JavaScript error; the app shows its own message. |

## Testing it yourself

1. Open `https://localhost:8443` and accept the local certificate warning (once per browser).
2. Log in, go through the main pages, and check that the layout holds and DevTools shows no JavaScript errors.
