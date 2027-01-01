# TASTE Universe · Local setup

Run from this repository with Node.js 22 or newer and npm. Use `npm ci`, `npm test`, then `npm start`. Check the loopback URL printed in the terminal before opening it. Keep the server on 127.0.0.1. If the port is taken, choose a free PORT and tell the user that browser storage is origin-specific.

Start with the synthetic demo. Show **Demo · Import** or **Guide → Import history**. Let the listener select their Spotify Extended streaming history ZIP or audio JSON and confirm replacement in the browser. Never ask for passwords, tokens or archives in chat. Do not inspect, upload or commit personal data. Keep exports outside this checkout. Test changes with fictional input.

The entry point is src/app.mjs. The browser normalizes imports in import-audio.mjs, builds the scene with catalog.mjs and computes analytics in library.mjs. Run `npm run build` after UI changes. There is no watch task. Do not expose the server on a public network.
