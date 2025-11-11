import { Ball, Player, InputState } from './types';
export declare class Physics {
    private static readonly GRAVITY;
    private static readonly BALL_DRAG;
    private static readonly GROUND_FRICTION;
    private static readonly BALL_RADIUS;
    private static readonly MAX_BALL_SPEED;
    static updateBall(ball: Ball, delta: number): void;
    static updatePlayer(player: Player, input: InputState | null, delta: number): void;
    static checkCollision(ball: Ball, player: Player): boolean;
}
