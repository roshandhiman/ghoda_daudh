# BLA BLA Pixel Derby

A cartoonish pixel-arcade horse racing game built with a **multithreaded Java 17 backend** and a **React pixel-art frontend**.

## Features
- **Multithreaded Java Race Engine**: Each participant runs on its own `Thread` (`Horse implements Runnable`). Whichever thread crosses the finish line (`100%`) first wins the prize pool (thread-safe `synchronized` + `AtomicBoolean` winner detection).
- **Game Setup**: Choose number of participants (`2–8`), entrance fee (default `₹300`), and player names (`AUTO-FILL` supported).
- **Cartoonish Pixel Arcade Track**:
  - Lush pixel grass meadow background, drifting pixel clouds, wooden fences, and pixel bushes.
  - Center dirt track with lane numbers, start/finish checkered lines, and animated 2-frame pixel horse sprites with distinct jockey colors and dust puffs.
  - `3 - 2 - 1 - GO!` arcade countdown, live standings, and winner trophy popup with falling confetti/coins.
- **Retro Chiptune BGM & SFX**: Synthesized 8-bit arcade music + countdown & victory fanfare via Web Audio API.

## Run
```bash
./start.sh
```
Then open `http://localhost:5173`.
