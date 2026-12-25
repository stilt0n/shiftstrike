# Shiftstrike

A mobile downhill racing game with vehicle transformations, lane combat and stunt tracks.

## Local play

Use Node.js 22 or newer. Run `npm start` and open http://localhost:3000.
Run `npm test` for the simulation tests. No dependencies or build step are required.

Swipe to steer, hold Boost in the car and tap Mech to transform. In Mech mode, hold Fire and steer into the target lane. Change back before stunts. Follow cyan lanes across the counters.

## Hosting

- Railway — deploy this repository as a service, then generate a domain under Networking. The server uses the assigned PORT. The health check uses the game homepage.
- Vercel — import the repository at its root. The static output directory is `dist`.
- Other static hosts — serve the contents of `dist` over HTTPS.

A generated public domain lets anyone with the link play. Records are stored in the browser and stay on the original domain when you change hosts.

## Source

The editable HTML, CSS, JS modules and assets live directly in `dist`. Start with main.js for controls, race.js for simulation and course.js for track layout. Three.js and the fonts are bundled with their licenses. This snapshot contains the game from version 6.
