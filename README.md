# ghoda_daudh

Ghoda Daudh is a 3D horse derby for 2–8 riders. Set the entry fee, assign names, and watch a 1,000 m dirt race from the trackside, rear, front, top, left, or right. Drag the 3D view to orbit. Click the view first to zoom with the scroll wheel, or use the arrow and plus/minus keys while it has focus. The game includes animated thoroughbreds and mounted jockeys, a tree-lined course, live standings, background music, recorded hoofbeats, and finish times.

## Local development

Use JDK 17 or newer and Node.js 20.19+ or 22.12+.

```sh
./start.sh
```

Open [http://localhost:5173](http://localhost:5173). Vite proxies the race API to Java on port 8080. The Java server runs each horse on its own thread and streams positions and results to React. The lobby labels which engine is active.

For a browser-only development session, run `cd frontend`, then `npm ci` and `npm run dev`. When the local Java server is unavailable, the game uses one Web Worker per horse.

## Vercel

Import this GitHub repository with the **Vite** preset and set **Root Directory** to `frontend`. The frontend configuration runs `npm ci` and `npm run build` there and publishes `dist`. A project already using the repository root can keep it. The root configuration builds in `frontend` and publishes `frontend/dist`.

A standard Vercel deployment runs the full race in the browser and requires no environment variables. Set `VITE_API_BASE` to the HTTPS origin of a separately hosted Java race server if you want the deployed frontend to use Java. The Java server has one shared active race.

To check the same static build locally, run:

```sh
cd frontend
npm ci
npm run build
npm run preview
```

## Asset credits

See [the full asset credits](frontend/public/credits.txt) for source links, licenses, and changes.
