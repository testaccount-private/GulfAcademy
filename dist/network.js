class NetworkManager {
  constructor(serverUrl) {
    this.socket = io(serverUrl);
    this.setupListeners();
  }
  setupListeners() {
    this.socket.on("message", (message) => {
      switch (message.type) {
        case "gameState":
          if (message.state && this.onGameState) {
            this.onGameState(message.state);
          }
          break;
        case "slotUpdate":
          if (message.slots && this.onSlotUpdate) {
            this.onSlotUpdate(message.slots);
          }
          break;
        case "goalScored":
          if (message.scorer && message.team && this.onGoalScored) {
            this.onGoalScored(message.scorer, message.team);
          }
          break;
        case "matchReset":
          if (this.onMatchReset) {
            this.onMatchReset();
          }
          break;
      }
    });
  }
  setGameStateCallback(callback) {
    this.onGameState = callback;
  }
  setSlotUpdateCallback(callback) {
    this.onSlotUpdate = callback;
  }
  setGoalScoredCallback(callback) {
    this.onGoalScored = callback;
  }
  setMatchResetCallback(callback) {
    this.onMatchReset = callback;
  }
  sendInput(input) {
    const message = {
      type: "input",
      input
    };
    this.socket.send(message);
  }
  joinGame(team, slotIndex, playerName) {
    const message = {
      type: "join",
      team,
      slotIndex,
      playerName
    };
    this.socket.send(message);
  }
  leaveGame() {
    const message = {
      type: "leave"
    };
    this.socket.send(message);
  }
  selectSlot(team, slotIndex) {
    const message = {
      type: "selectSlot",
      team,
      slotIndex
    };
    this.socket.send(message);
  }
  disconnect() {
    this.socket.disconnect();
  }
}
export {
  NetworkManager
};
//# sourceMappingURL=network.js.map
