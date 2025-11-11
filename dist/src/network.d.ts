import { InputState, TeamSide } from './types';
export declare class NetworkManager {
    private socket;
    private onGameState;
    private onSlotUpdate;
    private onGoalScored;
    private onMatchReset;
    constructor(serverUrl: string);
    private setupListeners;
    setGameStateCallback(callback: (state: any) => void): void;
    setSlotUpdateCallback(callback: (slots: any) => void): void;
    setGoalScoredCallback(callback: (scorer: string, team: TeamSide) => void): void;
    setMatchResetCallback(callback: () => void): void;
    sendInput(input: InputState): void;
    joinGame(team: TeamSide, slotIndex: number, playerName: string): void;
    leaveGame(): void;
    selectSlot(team: TeamSide, slotIndex: number): void;
    disconnect(): void;
}
