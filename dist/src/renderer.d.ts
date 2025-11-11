import { GameState } from './types';
export declare class Renderer {
    private scene;
    private camera;
    private renderer;
    private playerModels;
    private ballModel;
    private pitch;
    private labels;
    constructor(container: HTMLElement);
    private setupRenderer;
    private setupScene;
    private setupLights;
    private setupPitch;
    private createFieldLines;
    private addGoal;
    private createBall;
    private createPlayerModel;
    private loadTexture;
    updateGameState(state: GameState): void;
    private updateBall;
    private updatePlayers;
    private createLabel;
    private updateLabel;
    private removeLabel;
    private worldToScreen;
    private handleResize;
    render(): void;
    setCamera(target: {
        x: number;
        y: number;
        z: number;
    }): void;
}
