package com.blabla.horserace;

import java.util.List;

/**
 * Request payload to configure a new horse race game.
 */
public class GameSetupRequest {
    private List<String> playerNames;
    private int entranceFee = 300;

    public List<String> getPlayerNames() { return playerNames; }
    public void setPlayerNames(List<String> playerNames) { this.playerNames = playerNames; }

    public int getEntranceFee() { return entranceFee; }
    public void setEntranceFee(int entranceFee) { this.entranceFee = entranceFee; }
}
