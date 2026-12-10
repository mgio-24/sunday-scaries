# Sunday Scaries War Room

Static site with power rankings, matchups, awards and playoff odds for the Sunday Scaries fantasy football league. Live at https://mgio-24.github.io/sunday-scaries/ (repo: mgio-24/sunday-scaries, branch `main`).

## Files
- `index.html`: page layout and section shells
- `assets/app.js`: renders every section from `window.SCARIES`
- `assets/style.css`: styling (dark theme, Libre Bodoni and Public Sans)
- `assets/favicon.svg`: tab icon
- `data.js`: all league data, as `window.SCARIES = {...}`

## Working on it
- No build step. Open `index.html` in a browser to preview.
- Data refreshes Thursday, Friday, Monday and Tuesday mornings, and only `data.js` changes. Pull before editing so you have the latest.
- `index.html` loads CSS and JS with a `?v=` number. Bump it when those files change so browsers don't serve old copies.
- Don't commit or push unless Matt asks.

`assets/shell.js` and `assets/shell.css` add the sidebar, home overview, team panel and playoff paths on top of `app.js` and `style.css`.
