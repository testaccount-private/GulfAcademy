import { GameState, InputState } from './types';
export declare class GameEngine {
    private state;
    private inputs;
    private slots;
    constructor();
    private createInitialState;
    update(delta: number): void;
    private handleShot;
    private handleDribble;
    private checkGoals;
    private resetAfterGoal;
    private resetPlayerPositions;
    private getFormationSlot;
    getState(): GameState;
    setInput(playerId: string, input: InputState): void;
    clearInput(playerId: string): void;
}
