package com.blabla.horserace;

import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ThreadLocalRandom;

/**
 * Represents a single participant's horse in the race.
 * Each horse runs concurrently on its own dedicated Java Thread.
 */
public class Horse implements Runnable {

    private static final double PACE_MULTIPLIER = 0.60;

    private final String id;
    private final int lane;
    private final String playerName;
    private final RaceEngine engine;

    private volatile double position = 0.0; // 0.0 to 100.0 (% of track)
    private volatile boolean finished = false;
    private volatile long finishTimeMs = 0L;
    private volatile int place = 0;
    private volatile String threadName = "";
    private volatile CountDownLatch readyGate;
    private volatile CountDownLatch startGate;

    public Horse(String id, int lane, String playerName, RaceEngine engine) {
        this.id = id;
        this.lane = lane;
        this.playerName = playerName;
        this.engine = engine;
    }

    public void setGates(CountDownLatch readyGate, CountDownLatch startGate) {
        this.readyGate = readyGate;
        this.startGate = startGate;
    }

    @Override
    public void run() {
        this.threadName = Thread.currentThread().getName();
        ThreadLocalRandom rng = ThreadLocalRandom.current();

        // Synchronize at the starting gate so all horse threads start together fairly
        if (readyGate != null && startGate != null) {
            readyGate.countDown();
            try {
                startGate.await();
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                return;
            }
        }

        while (!finished && !Thread.currentThread().isInterrupted()) {
            try {
                Thread.sleep(rng.nextLong(75, 116));
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                break;
            }

            if (Thread.currentThread().isInterrupted()) {
                break;
            }

            // Competitive pack mechanics: steady stride + drafting catch-up + final-stretch sprints
            double step = rng.nextDouble(0.75, 1.50);
            double leaderPos = engine.getLeaderPosition();
            double gap = leaderPos - position;

            // Trailing horses get a drafting / catch-up surge to stay competitive
            if (gap > 3.5) {
                step += Math.min(0.65, gap * 0.06);
            } else if (gap <= 0.4 && position > 15.0 && rng.nextDouble() < 0.32) {
                // Leader feels slight wind drag so the pack stays neck-and-neck
                step *= 0.78;
            }

            // Final stretch drama (last 25%): exciting overtakes right to the wire!
            double burstChance = position >= 75.0 ? 0.22 : 0.14;
            double roll = rng.nextDouble();
            if (roll < burstChance) {
                step += rng.nextDouble(0.45, 0.95);
            } else if (roll > 0.92) {
                step *= 0.55; // Brief stumble
            }

            position = Math.min(100.0, position + step * PACE_MULTIPLIER);

            engine.broadcastPosition(this);

            if (position >= 100.0) {
                finished = true;
                finishTimeMs = System.currentTimeMillis();
                engine.horseCrossedFinishLine(this);
                break;
            }
        }
    }

    public String getId() { return id; }
    public int getLane() { return lane; }
    public String getPlayerName() { return playerName; }
    public double getPosition() { return position; }
    public boolean isFinished() { return finished; }
    public long getFinishTimeMs() { return finishTimeMs; }
    public int getPlace() { return place; }
    public void setPlace(int place) { this.place = place; }
    public String getThreadName() { return threadName; }
}
