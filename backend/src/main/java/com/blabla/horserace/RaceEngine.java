package com.blabla.horserace;

import java.io.IOException;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * Core multithreaded race engine.
 * Spawns one Java Thread per participant horse and broadcasts live race events via SSE.
 */
public class RaceEngine {

    private final String raceId = UUID.randomUUID().toString();
    private final int entranceFee;
    private final int prizePool;
    private final int prize;

    private final List<Horse> horses = new ArrayList<>();
    private final Map<String, Thread> horseThreads = new ConcurrentHashMap<>();
    private final CopyOnWriteArrayList<OutputStream> sseClients = new CopyOnWriteArrayList<>();

    private final AtomicBoolean raceStarted = new AtomicBoolean(false);
    private final AtomicBoolean raceFinished = new AtomicBoolean(false);
    private final AtomicBoolean winnerDeclared = new AtomicBoolean(false);
    private final AtomicInteger finishCount = new AtomicInteger(0);
    private final List<Map<String, Object>> finishOrder = Collections.synchronizedList(new ArrayList<>());

    private volatile long raceStartTimeMs = 0L;
    private volatile Horse winnerHorse = null;

    public RaceEngine(int entranceFee, int prizePool, int prize) {
        this.entranceFee = entranceFee;
        this.prizePool = prizePool;
        this.prize = prize;
    }

    public void addHorse(Horse horse) {
        horses.add(horse);
    }

    public void registerSseClient(OutputStream out) {
        sseClients.add(out);
    }

    public void removeSseClient(OutputStream out) {
        sseClients.remove(out);
    }

    /**
     * Launches one dedicated Java Thread for every participant horse,
     * synchronizes them at a CountDownLatch starting gate, and releases all simultaneously.
     */
    public synchronized void startRace() {
        if (raceStarted.get()) return;
        raceStarted.set(true);

        CountDownLatch readyGate = new CountDownLatch(horses.size());
        CountDownLatch startGate = new CountDownLatch(1);

        List<Horse> launchOrder = new ArrayList<>(horses);
        Collections.shuffle(launchOrder);

        for (Horse horse : launchOrder) {
            horse.setGates(readyGate, startGate);
            String tName = "HorseThread-" + horse.getLane() + "-" + horse.getPlayerName().replaceAll("\\s+", "");
            Thread t = new Thread(horse, tName);
            t.setDaemon(true);
            horseThreads.put(horse.getId(), t);
            t.start();
        }

        try {
            // Wait until all horse threads are alive and waiting at the starting gate
            readyGate.await(2, TimeUnit.SECONDS);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }

        raceStartTimeMs = System.currentTimeMillis();
        broadcastEvent(JsonUtil.mapOf(
            "type", "RACE_STARTED",
            "horses", buildPositions(),
            "entranceFee", entranceFee,
            "prizePool", prizePool,
            "prize", prize
        ));

        // Open the gate for all threads at the exact same instant!
        startGate.countDown();
    }

    /**
     * Returns the current leading horse's position (%) so trailing threads
     * can draft and keep the race tightly competitive.
     */
    public double getLeaderPosition() {
        double max = 0.0;
        for (Horse h : horses) {
            double p = h.getPosition();
            if (p > max) max = p;
        }
        return max;
    }

    /**
     * Broadcasts a single horse's updated position from its worker thread.
     */
    public void broadcastPosition(Horse horse) {
        broadcastEvent(JsonUtil.mapOf(
            "type", "POSITION_UPDATE",
            "horseId", horse.getId(),
            "playerName", horse.getPlayerName(),
            "position", Math.round(horse.getPosition() * 100.0) / 100.0,
            "threadName", horse.getThreadName()
        ));
    }

    /**
     * Thread-safe finish-line detection: the first thread to reach 100% wins the prize!
     */
    public synchronized void horseCrossedFinishLine(Horse horse) {
        int place = finishCount.incrementAndGet();
        horse.setPlace(place);
        long elapsedMs = Math.max(1L, horse.getFinishTimeMs() - raceStartTimeMs);

        boolean isWinner = winnerDeclared.compareAndSet(false, true);
        if (isWinner) {
            winnerHorse = horse;
        }

        Map<String, Object> resultEntry = JsonUtil.mapOf(
            "horseId", horse.getId(),
            "lane", horse.getLane(),
            "playerName", horse.getPlayerName(),
            "place", place,
            "threadName", horse.getThreadName(),
            "elapsedMs", elapsedMs,
            "prize", isWinner ? prize : 0
        );
        finishOrder.add(resultEntry);

        broadcastEvent(JsonUtil.mapOf(
            "type", "HORSE_FINISHED",
            "horseId", horse.getId(),
            "lane", horse.getLane(),
            "playerName", horse.getPlayerName(),
            "place", place,
            "threadName", horse.getThreadName(),
            "elapsedMs", elapsedMs,
            "isWinner", isWinner,
            "prize", isWinner ? prize : 0
        ));

        if (finishOrder.size() == horses.size()) {
            raceFinished.set(true);
            broadcastEvent(JsonUtil.mapOf(
                "type", "RACE_OVER",
                "winner", winnerHorse != null ? winnerHorse.getPlayerName() : "",
                "prize", prize,
                "finishOrder", new ArrayList<>(finishOrder),
                "horses", buildPositions()
            ));
        }
    }

    public void stopAllThreads() {
        for (Thread t : horseThreads.values()) {
            t.interrupt();
        }
        horseThreads.clear();
        for (OutputStream out : sseClients) {
            try {
                out.close();
            } catch (IOException ignored) {}
        }
        sseClients.clear();
    }

    private void broadcastEvent(Map<String, Object> payload) {
        if (sseClients.isEmpty()) return;
        payload.put("raceId", raceId);
        String sseFrame = "data: " + JsonUtil.toJson(payload) + "\n\n";
        byte[] bytes = sseFrame.getBytes(StandardCharsets.UTF_8);

        for (OutputStream out : sseClients) {
            try {
                synchronized (out) {
                    out.write(bytes);
                    out.flush();
                }
            } catch (IOException e) {
                sseClients.remove(out);
            }
        }
    }

    public List<Map<String, Object>> buildPositions() {
        List<Map<String, Object>> list = new ArrayList<>();
        for (Horse h : horses) {
            list.add(JsonUtil.mapOf(
                "id", h.getId(),
                "lane", h.getLane(),
                "playerName", h.getPlayerName(),
                "position", Math.round(h.getPosition() * 100.0) / 100.0,
                "finished", h.isFinished(),
                "place", h.getPlace(),
                "threadName", h.getThreadName()
            ));
        }
        return list;
    }

    public String getRaceId() { return raceId; }
    public List<Horse> getHorses() { return horses; }
    public boolean isRaceStarted() { return raceStarted.get(); }
    public boolean isRaceFinished() { return raceFinished.get(); }
    public List<Map<String, Object>> getFinishOrder() { return new ArrayList<>(finishOrder); }
    public int getEntranceFee() { return entranceFee; }
    public int getPrizePool() { return prizePool; }
    public int getPrize() { return prize; }
    public Horse getWinnerHorse() { return winnerHorse; }
}
