"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = __importDefault(require("express"));
const socket_io_1 = require("socket.io");
const http_1 = require("http");
const engine_1 = require("./src/engine");
const app = (0, express_1.default)();
const server = (0, http_1.createServer)(app);
const io = new socket_io_1.Server(server);
app.use(express_1.default.static('.'));
const gameEngine = new engine_1.GameEngine();
const slots = {
    home: Array(11).fill(null),
    away: Array(11).fill(null)
};
const playerSockets = new Map(); // socketId -> playerId
const activePlayers = new Map(); // playerId -> Player
const TICK_RATE = 60;
const TICK_INTERVAL = 1000 / TICK_RATE;
let lastTickTime = performance.now();
function gameLoop() {
    const currentTime = performance.now();
    const delta = (currentTime - lastTickTime) / 1000;
    lastTickTime = currentTime;
    gameEngine.update(delta);
    // Broadcast game state to all clients
    const message = {
        type: 'gameState',
        state: gameEngine.getState()
    };
    io.emit('message', message);
}
setInterval(gameLoop, TICK_INTERVAL);
io.on('connection', (socket) => {
    console.log('Client connected:', socket.id);
    // Send current slot state
    const slotsMessage = {
        type: 'slotUpdate',
        slots: slots
    };
    socket.emit('message', slotsMessage);
    socket.on('message', (message) => {
        switch (message.type) {
            case 'join':
                if (message.team && typeof message.slotIndex === 'number' && message.playerName) {
                    handleJoin(socket, message.team, message.slotIndex, message.playerName);
                }
                break;
            case 'leave':
                handleLeave(socket);
                break;
            case 'input':
                if (message.input) {
                    handleInput(socket, message.input);
                }
                break;
            case 'selectSlot':
                if (message.team && typeof message.slotIndex === 'number') {
                    handleSlotSelection(socket, message.team, message.slotIndex);
                }
                break;
        }
    });
    socket.on('disconnect', () => {
        handleLeave(socket);
        console.log('Client disconnected:', socket.id);
    });
});
function handleJoin(socket, team, slotIndex, playerName) {
    if (slots[team][slotIndex] !== null) {
        return; // Slot already taken
    }
    const playerId = generatePlayerId();
    playerSockets.set(socket.id, playerId);
    slots[team][slotIndex] = playerId;
    const player = {
        id: playerId,
        name: playerName,
        team: team,
        role: determineRole(slotIndex),
        slotIndex: slotIndex,
        pos: { x: 0, y: 0, z: 0 },
        vel: { x: 0, y: 0, z: 0 },
        rotation: { x: 0, y: 0, z: 0 },
        isBot: false
    };
    activePlayers.set(playerId, player);
    const state = gameEngine.getState();
    state.players.push(player);
    // Broadcast updated slots
    const message = {
        type: 'slotUpdate',
        slots: slots
    };
    io.emit('message', message);
}
function handleLeave(socket) {
    const playerId = playerSockets.get(socket.id);
    if (playerId) {
        playerSockets.delete(socket.id);
        activePlayers.delete(playerId);
        // Remove from slots
        for (const team of ['home', 'away']) {
            const index = slots[team].indexOf(playerId);
            if (index !== -1) {
                slots[team][index] = null;
            }
        }
        // Remove from game state
        const state = gameEngine.getState();
        state.players = state.players.filter(p => p.id !== playerId);
        // Broadcast updated slots
        const message = {
            type: 'slotUpdate',
            slots: slots
        };
        io.emit('message', message);
    }
}
function handleInput(socket, input) {
    const playerId = playerSockets.get(socket.id);
    if (playerId) {
        gameEngine.setInput(playerId, input);
    }
}
function handleSlotSelection(socket, team, slotIndex) {
    const playerId = playerSockets.get(socket.id);
    if (!playerId || slots[team][slotIndex] !== null) {
        return; // Invalid player or slot taken
    }
    // Remove from old slot
    for (const t of ['home', 'away']) {
        const oldIndex = slots[t].indexOf(playerId);
        if (oldIndex !== -1) {
            slots[t][oldIndex] = null;
        }
    }
    // Assign to new slot
    slots[team][slotIndex] = playerId;
    const player = activePlayers.get(playerId);
    if (player) {
        player.team = team;
        player.slotIndex = slotIndex;
        player.role = determineRole(slotIndex);
    }
    // Broadcast updated slots
    const message = {
        type: 'slotUpdate',
        slots: slots
    };
    io.emit('message', message);
}
function generatePlayerId() {
    return Math.random().toString(36).substr(2, 9);
}
function determineRole(slotIndex) {
    if (slotIndex === 0)
        return 'GK';
    if (slotIndex <= 4)
        return 'DEF';
    if (slotIndex <= 7)
        return 'MID';
    return 'FWD';
}
const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
});
//# sourceMappingURL=server.js.map