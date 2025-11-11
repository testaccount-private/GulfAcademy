"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.NetworkManager = void 0;
class NetworkManager {
    constructor(serverUrl) {
        // @ts-ignore - Socket.io will be loaded from CDN
        this.socket = io(serverUrl);
        this.setupListeners();
    }
    setupListeners() {
        this.socket.on('message', (message) => {
            switch (message.type) {
                case 'gameState':
                    if (message.state && this.onGameState) {
                        this.onGameState(message.state);
                    }
                    break;
                case 'slotUpdate':
                    if (message.slots && this.onSlotUpdate) {
                        this.onSlotUpdate(message.slots);
                    }
                    break;
                case 'goalScored':
                    if (message.scorer && message.team && this.onGoalScored) {
                        this.onGoalScored(message.scorer, message.team);
                    }
                    break;
                case 'matchReset':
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
            type: 'input',
            input: input
        };
        this.socket.send(message);
    }
    joinGame(team, slotIndex, playerName) {
        const message = {
            type: 'join',
            team: team,
            slotIndex: slotIndex,
            playerName: playerName
        };
        this.socket.send(message);
    }
    leaveGame() {
        const message = {
            type: 'leave'
        };
        this.socket.send(message);
    }
    selectSlot(team, slotIndex) {
        const message = {
            type: 'selectSlot',
            team: team,
            slotIndex: slotIndex
        };
        this.socket.send(message);
    }
    disconnect() {
        this.socket.disconnect();
    }
}
exports.NetworkManager = NetworkManager;
//# sourceMappingURL=network.js.map