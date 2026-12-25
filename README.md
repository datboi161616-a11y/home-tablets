# Home Tablets

A custom home screen for six Lenovo Android tablets. Five are kitchen displays, and one is a
space and aviation "flight deck". It's a web app in plain HTML, CSS and JavaScript, running
inside a small Android launcher app.

| Kitchen display: recipes | Flight deck: active missions |
| --- | --- |
| ![Recipe categories on the kitchen display](docs/images/recipes.jpg) | ![Space missions and the next rocket launch on the flight deck](docs/images/missions.jpg) |

## What it does

**Kitchen displays:** photo frame and clock, about 1,000 recipes with a cooking mode, week plan
and grocery list, timers, calendar, weather, and a message board.

**Flight deck:** live aircraft overhead, airport departures, rocket launches, space missions,
tonight's sky, trivia, and an astrophotography scrapbook that counts down to the next good
night for each target.

Photos, notes and lists stay on each tablet. There are no accounts.

## How it's built

- **No framework and no build step.** Each screen is its own module in `js/screens/`, with data
  and storage in `js/services/`.
- **Works offline.** A service worker keeps the last good copy of every screen.
- **Android launcher** (`android/`, Java) that runs the web app and updates itself from GitHub Releases.
- **Automatic updates.** A push to `main` publishes the site, and each tablet picks it up on its own.
- **Tested before it ships.** GitHub Actions opens every screen in current Chrome and in
  Chromium 81, the older engine the tablets use. If a screen fails, nothing is published.
- **Safe with outside text.** A test feeds hostile HTML through the places outside text can reach
  a screen, and fails if any of it becomes markup.

## Run it locally

```
python tools/sim/serve.py
```

Open http://localhost:5173 for a kitchen display, or http://localhost:5173/?profile=tom for the
flight deck.

## More

- [Setup and operations](docs/OPERATIONS.md): updating the tablets, project layout, data sources
- [Setting up a tablet](android/SETUP.md)
- [List of improvements](IMPROVEMENTS.md)

Built with the help of AI coding tools.
