import express from 'express';
import { Server } from 'socket.io';
import { createServer } from 'http';
import { GameEngine } from './src/engine';
import { ClientMessage, ServerMessage, TeamSide, Player, GameState } from './src/types';

const app = express();
const server = createServer(app);
const io = new Server(server);

app.use(express.static('.'));

const gameEngine = new GameEngine();
const slots = {
    home: Array(11).fill(null),
    away: Array(11).fill(null)
};
const playerSockets = new Map<string, string>(); // socketId -> playerId
const activePlayers = new Map<string, Player>(); // playerId -> Player

const TICK_RATE = 60;
const TICK_INTERVAL = 1000 / TICK_RATE;

let lastTickTime = performance.now();

function gameLoop() {
    const currentTime = performance.now();
    const delta = (currentTime - lastTickTime) / 1000;
    lastTickTime = currentTime;

    gameEngine.update(delta);

    // Broadcast game state to all clients
    const message: ServerMessage = {
        type: 'gameState',
        state: gameEngine.getState()
    };
    io.emit('message', message);
}

setInterval(gameLoop, TICK_INTERVAL);

io.on('connection', (socket) => {
    console.log('Client connected:', socket.id);

    // Send current slot state
    const slotsMessage: ServerMessage = {
        type: 'slotUpdate',
        slots: slots
    };
    socket.emit('message', slotsMessage);

    socket.on('message', (message: ClientMessage) => {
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

function handleJoin(socket: any, team: TeamSide, slotIndex: number, playerName: string) {
    if (slots[team][slotIndex] !== null) {
        return; // Slot already taken
    }

    const playerId = generatePlayerId();
    playerSockets.set(socket.id, playerId);
    slots[team][slotIndex] = playerId;

    const player: Player = {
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
    const message: ServerMessage = {
        type: 'slotUpdate',
        slots: slots
    };
    io.emit('message', message);
}

function handleLeave(socket: any) {
    const playerId = playerSockets.get(socket.id);
    if (playerId) {
        playerSockets.delete(socket.id);
        activePlayers.delete(playerId);

        // Remove from slots
        for (const team of ['home', 'away'] as TeamSide[]) {
            const index = slots[team].indexOf(playerId);
            if (index !== -1) {
                slots[team][index] = null;
            }
        }

        // Remove from game state
        const state = gameEngine.getState();
        state.players = state.players.filter(p => p.id !== playerId);

        // Broadcast updated slots
        const message: ServerMessage = {
            type: 'slotUpdate',
            slots: slots
        };
        io.emit('message', message);
    }
}

function handleInput(socket: any, input: any) {
    const playerId = playerSockets.get(socket.id);
    if (playerId) {
        gameEngine.setInput(playerId, input);
    }
}

function handleSlotSelection(socket: any, team: TeamSide, slotIndex: number) {
    const playerId = playerSockets.get(socket.id);
    if (!playerId || slots[team][slotIndex] !== null) {
        return; // Invalid player or slot taken
    }

    // Remove from old slot
    for (const t of ['home', 'away'] as TeamSide[]) {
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
    const message: ServerMessage = {
        type: 'slotUpdate',
        slots: slots
    };
    io.emit('message', message);
}

function generatePlayerId(): string {
    return Math.random().toString(36).substr(2, 9);
}

function determineRole(slotIndex: number) {
    if (slotIndex === 0) return 'GK';
    if (slotIndex <= 4) return 'DEF';
    if (slotIndex <= 7) return 'MID';
    return 'FWD';
}

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
});