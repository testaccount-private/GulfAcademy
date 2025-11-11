import { GameEngine } from './engine';
import { NetworkManager } from './network';
import { Renderer } from './renderer';
import { InputState, GameState, TeamSide } from './types';

export class Game {
    private engine: GameEngine;
    private network: NetworkManager;
    private renderer: Renderer;
    private lastTime: number;
    private playerId: string | null;
    private currentInput: InputState;
    private isRunning: boolean;

    constructor(container: HTMLElement) {
        this.engine = new GameEngine();
        this.network = new NetworkManager('wss://your-server-url.com');
        this.renderer = new Renderer(container);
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

    private setupNetworkCallbacks(): void {
        this.network.setGameStateCallback((state: GameState) => {
            this.engine = new GameEngine();
            this.handleGameState(state);
        });

        this.network.setGoalScoredCallback((scorer: string, team: TeamSide) => {
            this.showGoalAnimation(scorer, team);
        });
    }

    private setupInputHandlers(): void {
        document.addEventListener('keydown', (e) => this.handleKeyDown(e));
        document.addEventListener('keyup', (e) => this.handleKeyUp(e));
        
        // Mobile controls
        const touchControls = document.getElementById('touchControls');
        if (touchControls) {
            this.setupTouchControls(touchControls);
        }
    }

    private handleKeyDown(e: KeyboardEvent): void {
        if (!this.playerId) return;

        switch (e.key.toLowerCase()) {
            case 'w': this.currentInput.up = true; break;
            case 's': this.currentInput.down = true; break;
            case 'a': this.currentInput.left = true; break;
            case 'd': this.currentInput.right = true; break;
            case ' ': this.currentInput.shoot = true; break;
        }

        this.network.sendInput(this.currentInput);
    }

    private handleKeyUp(e: KeyboardEvent): void {
        if (!this.playerId) return;

        switch (e.key.toLowerCase()) {
            case 'w': this.currentInput.up = false; break;
            case 's': this.currentInput.down = false; break;
            case 'a': this.currentInput.left = false; break;
            case 'd': this.currentInput.right = false; break;
            case ' ': this.currentInput.shoot = false; break;
        }

        this.network.sendInput(this.currentInput);
    }

    private setupTouchControls(container: HTMLElement): void {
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

        joystick.on('move', (evt: any, data: any) => {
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

    private handleGameState(state: GameState): void {
        this.engine = new GameEngine();
        const localPlayer = state.players.find(p => p.id === this.playerId);
        if (localPlayer) {
            this.renderer.setCamera(localPlayer.pos);
        }
        this.renderer.updateGameState(state);
    }

    private showGoalAnimation(scorer: string, team: TeamSide): void {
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

    public joinGame(team: TeamSide, slotIndex: number, playerName: string): void {
        this.network.joinGame(team, slotIndex, playerName);
    }

    public start(): void {
        if (this.isRunning) return;
        this.isRunning = true;
        this.animate();
    }

    public stop(): void {
        this.isRunning = false;
        this.network.disconnect();
    }

    private animate = (): void => {
        if (!this.isRunning) return;

        const currentTime = performance.now();
        const delta = (currentTime - this.lastTime) / 1000;
        this.lastTime = currentTime;

        this.renderer.render();
        requestAnimationFrame(this.animate);
    }
}