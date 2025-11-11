import { TeamSide } from './types';
export declare class Game {
    private engine;
    private network;
    private renderer;
    private lastTime;
    private playerId;
    private currentInput;
    private isRunning;
    constructor(container: HTMLElement);
    private setupNetworkCallbacks;
    private setupInputHandlers;
    private handleKeyDown;
    private handleKeyUp;
    private setupTouchControls;
    private handleGameState;
    private showGoalAnimation;
    joinGame(team: TeamSide, slotIndex: number, playerName: string): void;
    start(): void;
    stop(): void;
    private animate;
}
