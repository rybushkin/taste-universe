# TASTE Universe

Fly through your listening history in 3D. Watch artists appear as planets, follow the connections between them, and replay the moment a new favorite took the lead.

**[Try the live demo at taste.rybushk.in](https://taste.rybushk.in/)** — no installation or sign-in required. Select **Play** to explore Andrey’s listening history month by month.

[![TASTE Universe. Watch the 48-second film, a blue planet with rings beside the words “Your music in 3D”.](docs/film.jpg)](https://github.com/rybushkin/taste-universe/releases/download/v0.1.0/taste-universe-light.mp4)

[Full film · 1080p 60 fps](https://github.com/rybushkin/taste-universe/releases/download/v0.1.0/taste-universe.mp4) · [Small download · 720p](https://github.com/rybushkin/taste-universe/releases/download/v0.1.0/taste-universe-light.mp4) · [Release notes](https://github.com/rybushkin/taste-universe/releases/tag/v0.1.0)

The local version starts with a fictional library of 12,480 plays from 2018 through 2025. Try it without a Spotify account. To see your own music, choose a Spotify Extended streaming history export in the browser. Your history stays on your device.

## Run with a coding agent

Give a local agent this prompt.

> Clone https://github.com/rybushkin/taste-universe into a new directory. Read AGENTS.md, check for Node.js 22 or newer, then run npm ci, npm test and npm start. Check that the local server responds and open the demo in my browser. Show me where to import my Spotify export. I will select the files myself. Keep my archive, listening history and credentials out of the chat and the repository.

## Run it yourself

You need Git, Node.js 22 or newer with npm, a browser with WebGL 2, and an internet connection to install dependencies.

```sh
git clone https://github.com/rybushkin/taste-universe.git
cd taste-universe
npm ci
npm test
npm start
```

Open [127.0.0.1:4228](http://127.0.0.1:4228/). Stop the server with Ctrl+C. Set the `PORT` environment variable to change ports. Each browser profile and port has separate storage.

## Take a first flight

- **Play** beside the timeline replays your history. Watch the top five change by listening time. Pause and select a planet to see the tracks you played then. The app visualizes music without playing audio.
- **My music** connects artists you played back to back with gaps of up to ten minutes. **Discovery** uses fictional collaboration credits in the demo.
- **Analytics** includes 20 charts and rankings. Select an artist or genre to fly there. Select a track or album to open its tracks at the artist’s planet.
- **Black hole** brings back random tracks. Press **B** to enter, hold **Shift** to accelerate, and pick a track to visit the artist.
- Select the **TASTE** logo to return home. **Backspace** takes you to the previous view.

One second of listening takes you one light-second. Listening time determines planet size and your favorite artist. A play counts toward a planet once a track reaches 30 seconds. Total listening time includes shorter listens.

## Import your history

1. Request **Extended streaming history** in [Spotify privacy settings](https://www.spotify.com/account/privacy/). Keep the export outside the project directory.
2. Select **Enter universe → Demo · Import → Choose files** or **Guide → Import history**. Choose the ZIP or select the extracted `Streaming_History_Audio*.json` files together.
3. Review UTC dates, plays, duplicates and excluded records. **Build my universe** replaces the current library and resets the trail and progress. Include every file you want to keep when you reimport.
4. To restore the demo, select **Manage history → Delete local history and return to demo → Confirm deletion**. Close any other tabs still showing the previous map.

**Genres in your export.** Standard Spotify exports lack genre tags, so untagged artists share the **Unknown** galaxy. The film shows the tagged demo. If you prepare your own audio JSON, each track record can include an optional `genres` array such as `["techno"]`.

One import supports up to 100 files, 128 MiB of input, 128 MiB of extracted audio JSON and 250,000 records. For large archives, select just the audio JSON files. Processing can briefly occupy the browser tab.

This release supports local Spotify export files. Direct streaming account connections, other services, automatic metadata lookups and cover art are outside this release.

## Local storage

The server listens on `127.0.0.1` and serves the app. The browser processes the export and stores track information, artists, albums, dates, durations, skip and shuffle flags, genre tags and summary counts in IndexedDB. IP addresses, devices and account information are discarded. The browser also stores progress and the trail. Use a separate browser profile on shared devices. Spotify links open an external site when you select them.

When reporting a problem, share the steps and browser version. Keep your personal files private.
