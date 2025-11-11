"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.Game = void 0;
const engine_1 = require("./engine");
const network_1 = require("./network");
const renderer_1 = require("./renderer");
class Game {
    constructor(container) {
        this.animate = () => {
            if (!this.isRunning)
                return;
            const currentTime = performance.now();
            const delta = (currentTime - this.lastTime) / 1000;
            this.lastTime = currentTime;
            this.renderer.render();
            requestAnimationFrame(this.animate);
        };
        this.engine = new engine_1.GameEngine();
        this.network = new network_1.NetworkManager('wss://your-server-url.com');
        this.renderer = new renderer_1.Renderer(container);
        this.lastTime = performance.now();
        this.playerId = null;
        this.isRunning = false;
        this.currentInput = {
            up: false,
            down: false,
            left: false,
            right: false,
            shoot: false
        };
        this.setupNetworkCallbacks();
        this.setupInputHandlers();
    }
    setupNetworkCallbacks() {
        this.network.setGameStateCallback((state) => {
            this.engine = new engine_1.GameEngine();
            this.handleGameState(state);
        });
        this.network.setGoalScoredCallback((scorer, team) => {
            this.showGoalAnimation(scorer, team);
        });
    }
    setupInputHandlers() {
        document.addEventListener('keydown', (e) => this.handleKeyDown(e));
        document.addEventListener('keyup', (e) => this.handleKeyUp(e));
        // Mobile controls
        const touchControls = document.getElementById('touchControls');
        if (touchControls) {
            this.setupTouchControls(touchControls);
        }
    }
    handleKeyDown(e) {
        if (!this.playerId)
            return;
        switch (e.key.toLowerCase()) {
            case 'w':
                this.currentInput.up = true;
                break;
            case 's':
                this.currentInput.down = true;
                break;
            case 'a':
                this.currentInput.left = true;
                break;
            case 'd':
                this.currentInput.right = true;
                break;
            case ' ':
                this.currentInput.shoot = true;
                break;
        }
        this.network.sendInput(this.currentInput);
    }
    handleKeyUp(e) {
        if (!this.playerId)
            return;
        switch (e.key.toLowerCase()) {
            case 'w':
                this.currentInput.up = false;
                break;
            case 's':
                this.currentInput.down = false;
                break;
            case 'a':
                this.currentInput.left = false;
                break;
            case 'd':
                this.currentInput.right = false;
                break;
            case ' ':
                this.currentInput.shoot = false;
                break;
        }
        this.network.sendInput(this.currentInput);
    }
    setupTouchControls(container) {
        const joystickZone = document.createElement('div');
        joystickZone.id = 'joystickZone';
        container.appendChild(joystickZone);
        const shootBtn = document.createElement('button');
        shootBtn.id = 'shootButton';
        shootBtn.textContent = 'SHOOT';
        container.appendChild(shootBtn);
        // @ts-ignore - nipplejs will be loaded from CDN
        const joystick = nipplejs.create({
            zone: joystickZone,
            mode: 'static',
            position: { left: '100px', bottom: '100px' },
            color: 'white'
        });
        joystick.on('move', (evt, data) => {
            const angle = data.angle.degree;
            this.currentInput.up = (angle > 270 || angle <= 90);
            this.currentInput.down = (angle > 90 && angle <= 270);
            this.currentInput.left = (angle > 180 && angle <= 360);
            this.currentInput.right = (angle > 0 && angle <= 180);
            this.network.sendInput(this.currentInput);
        });
        joystick.on('end', () => {
            this.currentInput.up = false;
            this.currentInput.down = false;
            this.currentInput.left = false;
            this.currentInput.right = false;
            this.network.sendInput(this.currentInput);
        });
        shootBtn.addEventListener('touchstart', () => {
            this.currentInput.shoot = true;
            this.network.sendInput(this.currentInput);
        });
        shootBtn.addEventListener('touchend', () => {
            this.currentInput.shoot = false;
            this.network.sendInput(this.currentInput);
        });
    }
    handleGameState(state) {
        this.engine = new engine_1.GameEngine();
        const localPlayer = state.players.find(p => p.id === this.playerId);
        if (localPlayer) {
            this.renderer.setCamera(localPlayer.pos);
        }
        this.renderer.updateGameState(state);
    }
    showGoalAnimation(scorer, team) {
        const overlay = document.createElement('div');
        overlay.className = 'goal-overlay';
        overlay.innerHTML = `
            <div class="goal-text">GOAL!</div>
            <div class="scorer-text">${scorer}</div>
            <div class="team-text">${team.toUpperCase()}</div>
        `;
        document.body.appendChild(overlay);
        setTimeout(() => {
            overlay.classList.add('fade-out');
            setTimeout(() => {
                document.body.removeChild(overlay);
            }, 1000);
        }, 2000);
    }
    joinGame(team, slotIndex, playerName) {
        this.network.joinGame(team, slotIndex, playerName);
    }
    start() {
        if (this.isRunning)
            return;
        this.isRunning = true;
        this.animate();
    }
    stop() {
        this.isRunning = false;
        this.network.disconnect();
    }
}
exports.Game = Game;
//# sourceMappingURL=game.js.map