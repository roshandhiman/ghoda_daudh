package com.blabla.horserace;

import com.sun.net.httpserver.Headers;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;

import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.Executors;

/**
 * Pure JDK 17 HTTP + SSE Server for the Pixel Arcade Horse Racing Game.
 * Runs on port 8080 with zero external dependencies.
 */
public class HorseRaceServer {

    private static volatile RaceEngine currentEngine = null;

    public static void main(String[] args) throws IOException {
        int port = 8080;
        HttpServer server = HttpServer.create(new InetSocketAddress(port), 0);
        // Cached thread pool so SSE streams and concurrent HTTP requests never block
        server.setExecutor(Executors.newCachedThreadPool());

        server.createContext("/api/race/setup", HorseRaceServer::handleSetup);
        server.createContext("/api/race/start", HorseRaceServer::handleStart);
        server.createContext("/api/race/status", HorseRaceServer::handleStatus);
        server.createContext("/api/race/stream", HorseRaceServer::handleStream);
        server.createContext("/api/race/reset", HorseRaceServer::handleReset);

        server.start();
        System.out.println("====================================================");
        System.out.println("  BLA BLA HORSE RACE - Java Multithreaded Backend");
        System.out.println("  Listening on http://localhost:" + port);
        System.out.println("====================================================");
    }

    private static void handleSetup(HttpExchange ex) throws IOException {
        if (handleCorsPreflight(ex)) return;
        if (!"POST".equalsIgnoreCase(ex.getRequestMethod())) {
            sendJson(ex, 405, JsonUtil.mapOf("error", "Method not allowed"));
            return;
        }

        String body = readBody(ex.getRequestBody());
        GameSetupRequest req = JsonUtil.parseSetupRequest(body);
        List<String> rawNames = req.getPlayerNames();

        if (rawNames == null || rawNames.size() < 2) {
            sendJson(ex, 400, JsonUtil.mapOf("error", "Need at least 2 participants!"));
            return;
        }
        if (rawNames.size() > 8) {
            sendJson(ex, 400, JsonUtil.mapOf("error", "Maximum 8 participants allowed!"));
            return;
        }

        List<String> cleanNames = new ArrayList<>();
        for (String n : rawNames) {
            String trimmed = n == null ? "" : n.trim();
            if (trimmed.isEmpty()) {
                sendJson(ex, 400, JsonUtil.mapOf("error", "All participant names must be non-empty!"));
                return;
            }
            cleanNames.add(trimmed);
        }

        if (currentEngine != null) {
            currentEngine.stopAllThreads();
        }

        int fee = req.getEntranceFee() > 0 ? req.getEntranceFee() : 300;
        int pool = fee * cleanNames.size();
        int prize = pool; // Winner takes full pool (entranceFee * numParticipants)

        RaceEngine engine = new RaceEngine(fee, pool, prize);
        List<Map<String, Object>> horseInfo = new ArrayList<>();

        for (int i = 0; i < cleanNames.size(); i++) {
            String name = cleanNames.get(i);
            String id = "horse-" + (i + 1);
            int lane = i + 1;
            Horse h = new Horse(id, lane, name, engine);
            engine.addHorse(h);
            horseInfo.add(JsonUtil.mapOf(
                "id", id,
                "lane", lane,
                "playerName", name,
                "threadName", "HorseThread-" + lane + "-" + name.replaceAll("\\s+", "")
            ));
        }

        currentEngine = engine;

        sendJson(ex, 200, JsonUtil.mapOf(
            "raceId", engine.getRaceId(),
            "status", "READY",
            "horses", horseInfo,
            "entranceFee", fee,
            "prizePool", pool,
            "prize", prize,
            "message", "Game ready! " + cleanNames.size() + " threads prepared. Winner gets Rs." + prize + "!"
        ));
    }

    private static void handleStart(HttpExchange ex) throws IOException {
        if (handleCorsPreflight(ex)) return;
        if (!"POST".equalsIgnoreCase(ex.getRequestMethod())) {
            sendJson(ex, 405, JsonUtil.mapOf("error", "Method not allowed"));
            return;
        }

        RaceEngine engine = currentEngine;
        if (engine == null) {
            sendJson(ex, 400, JsonUtil.mapOf("error", "No game set up. Call /api/race/setup first."));
            return;
        }
        if (engine.isRaceStarted()) {
            sendJson(ex, 400, JsonUtil.mapOf("error", "Race already started!"));
            return;
        }

        engine.startRace();
        sendJson(ex, 200, JsonUtil.mapOf(
            "raceId", engine.getRaceId(),
            "status", "RACING",
            "message", "Threads launched! " + engine.getHorses().size() + " horses racing concurrently!"
        ));
    }

    private static void handleStatus(HttpExchange ex) throws IOException {
        if (handleCorsPreflight(ex)) return;
        RaceEngine engine = currentEngine;
        if (engine == null) {
            sendJson(ex, 200, JsonUtil.mapOf("status", "NO_GAME"));
            return;
        }

        String status = engine.isRaceFinished() ? "FINISHED" : (engine.isRaceStarted() ? "RACING" : "READY");
        Horse winner = engine.getWinnerHorse();

        sendJson(ex, 200, JsonUtil.mapOf(
            "raceId", engine.getRaceId(),
            "status", status,
            "horses", engine.buildPositions(),
            "finishOrder", engine.getFinishOrder(),
            "winner", winner != null ? winner.getPlayerName() : null,
            "prize", engine.getPrize(),
            "prizePool", engine.getPrizePool(),
            "entranceFee", engine.getEntranceFee()
        ));
    }

    private static void handleStream(HttpExchange ex) throws IOException {
        if (handleCorsPreflight(ex)) return;
        RaceEngine engine = currentEngine;

        Headers headers = ex.getResponseHeaders();
        addCorsHeaders(headers);
        headers.set("Content-Type", "text/event-stream; charset=UTF-8");
        headers.set("Cache-Control", "no-cache");
        headers.set("Connection", "keep-alive");
        ex.sendResponseHeaders(200, 0);

        OutputStream out = ex.getResponseBody();
        if (engine == null) {
            String msg = "data: " + JsonUtil.toJson(JsonUtil.mapOf("type", "NO_GAME")) + "\n\n";
            out.write(msg.getBytes(StandardCharsets.UTF_8));
            out.flush();
            out.close();
            return;
        }

        engine.registerSseClient(out);
        String connected = "data: " + JsonUtil.toJson(JsonUtil.mapOf(
            "type", "CONNECTED",
            "raceId", engine.getRaceId(),
            "horses", engine.buildPositions(),
            "prize", engine.getPrize()
        )) + "\n\n";
        out.write(connected.getBytes(StandardCharsets.UTF_8));
        out.flush();
        // Keep connection open until client disconnects or engine resets
        while (currentEngine == engine) {
            try {
                Thread.sleep(500);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                break;
            }
        }
        engine.removeSseClient(out);
        try {
            out.close();
        } catch (IOException ignored) {}
    }

    private static void handleReset(HttpExchange ex) throws IOException {
        if (handleCorsPreflight(ex)) return;
        if (currentEngine != null) {
            currentEngine.stopAllThreads();
            currentEngine = null;
        }
        sendJson(ex, 200, JsonUtil.mapOf("status", "RESET", "message", "Game reset. Ready for a new race!"));
    }

    private static boolean handleCorsPreflight(HttpExchange ex) throws IOException {
        if ("OPTIONS".equalsIgnoreCase(ex.getRequestMethod())) {
            addCorsHeaders(ex.getResponseHeaders());
            ex.sendResponseHeaders(204, -1);
            return true;
        }
        return false;
    }

    private static void addCorsHeaders(Headers headers) {
        headers.set("Access-Control-Allow-Origin", "*");
        headers.set("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
        headers.set("Access-Control-Allow-Headers", "Content-Type");
    }

    private static void sendJson(HttpExchange ex, int statusCode, Map<String, Object> body) throws IOException {
        byte[] bytes = JsonUtil.toJson(body).getBytes(StandardCharsets.UTF_8);
        Headers headers = ex.getResponseHeaders();
        addCorsHeaders(headers);
        headers.set("Content-Type", "application/json; charset=UTF-8");
        ex.sendResponseHeaders(statusCode, bytes.length);
        try (OutputStream out = ex.getResponseBody()) {
            out.write(bytes);
        }
    }

    private static String readBody(InputStream in) throws IOException {
        return new String(in.readAllBytes(), StandardCharsets.UTF_8);
    }
}
