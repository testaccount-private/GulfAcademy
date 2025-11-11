"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.GameEngine = void 0;
const physics_1 = require("./physics");
const types_1 = require("./types");
class GameEngine {
    constructor() {
        this.state = this.createInitialState();
        this.inputs = new Map();
        this.slots = {
            home: Array(11).fill(null),
            away: Array(11).fill(null)
        };
    }
    createInitialState() {
        return {
            ball: {
                pos: { x: 0, y: 0.22, z: 0 },
                vel: { x: 0, y: 0, z: 0 },
                rotation: { x: 0, y: 0, z: 0 }
            },
            players: [],
            score: { home: 0, away: 0 },
            possession: null,
            matchTime: 0,
            isKickoff: true
        };
    }
    update(delta) {
        // Update ball physics
        physics_1.Physics.updateBall(this.state.ball, delta);
        // Update players
        for (const player of this.state.players) {
            const input = player.isBot ? null : this.inputs.get(player.id);
            physics_1.Physics.updatePlayer(player, input, delta);
            // Check ball possession
            if (physics_1.Physics.checkCollision(this.state.ball, player)) {
                this.state.possession = player.team;
                if (input?.shoot) {
                    this.handleShot(player);
                }
                else {
                    this.handleDribble(player);
                }
            }
        }
        // Check for goals
        this.checkGoals();
        // Update match time
        if (!this.state.isKickoff) {
            this.state.matchTime += delta;
        }
    }
    handleShot(player) {
        const powerFactor = 25;
        const dirX = player.team === 'home' ? 1 : -1;
        this.state.ball.vel.x = dirX * powerFactor;
        this.state.ball.vel.y = 5;
        this.state.ball.vel.z = (Math.random() - 0.5) * 10;
        // Offset ball from player
        this.state.ball.pos.x = player.pos.x + dirX * 1.5;
        this.state.ball.pos.z = player.pos.z;
    }
    handleDribble(player) {
        const DRIBBLE_OFFSET = 1.2;
        const dirX = player.team === 'home' ? 1 : -1;
        // Keep ball close to player
        this.state.ball.pos.x = player.pos.x + dirX * DRIBBLE_OFFSET;
        this.state.ball.pos.z = player.pos.z;
        // Match player velocity
        this.state.ball.vel.x = player.vel.x;
        this.state.ball.vel.z = player.vel.z;
    }
    checkGoals() {
        const { ball } = this.state;
        const GOAL_WIDTH = 7.32;
        const GOAL_HEIGHT = 2.44;
        // Check if ball is near either goal
        if (Math.abs(ball.pos.x) > 45 && Math.abs(ball.pos.z) < GOAL_WIDTH / 2 && ball.pos.y < GOAL_HEIGHT) {
            if (ball.pos.x > 45) {
                this.state.score.home++;
                this.resetAfterGoal('home');
            }
            else if (ball.pos.x < -45) {
                this.state.score.away++;
                this.resetAfterGoal('away');
            }
        }
    }
    resetAfterGoal(scoringTeam) {
        this.state.ball.pos = { x: 0, y: 0.22, z: 0 };
        this.state.ball.vel = { x: 0, y: 0, z: 0 };
        this.state.isKickoff = true;
        // Reset player positions
        this.resetPlayerPositions();
    }
    resetPlayerPositions() {
        const formation = types_1.FORMATIONS['4-3-3'];
        for (const player of this.state.players) {
            const slot = this.getFormationSlot(player.slotIndex, player.team);
            if (slot) {
                player.pos = {
                    x: player.team === 'home' ? slot.x : -slot.x,
                    y: 0,
                    z: slot.z
                };
                player.vel = { x: 0, y: 0, z: 0 };
            }
        }
    }
    getFormationSlot(index, team) {
        const formation = types_1.FORMATIONS['4-3-3'];
        let slotIndex = 0;
        for (const role of ['GK', 'DEF', 'MID', 'FWD']) {
            for (const pos of formation[role]) {
                if (slotIndex === index) {
                    return { ...pos, role };
                }
                slotIndex++;
            }
        }
        return null;
    }
    getState() {
        return this.state;
    }
    setInput(playerId, input) {
        this.inputs.set(playerId, input);
    }
    clearInput(playerId) {
        this.inputs.delete(playerId);
    }
}
exports.GameEngine = GameEngine;
//# sourceMappingURL=engine.js.map