export interface Vector3 {
    x: number;
    y: number;
    z: number;
}
export interface Player {
    id: string;
    team: 'home' | 'away';
    role: string;
    pos: Vector3;
    vel: Vector3;
    userData?: {
        controlled?: boolean;
        aggression?: number;
        intelligence?: number;
        stamina?: number;
    };
}
export interface Ball {
    pos: Vector3;
    vel: Vector3;
}
export interface MatchState {
    inProgress: boolean;
    timeElapsed: number;
    score: {
        home: number;
        away: number;
    };
    penalty?: boolean;
    possession?: 'home' | 'away' | null;
    lastUpdate: number;
}
export interface InputState {
    up: boolean;
    down: boolean;
    left: boolean;
    right: boolean;
    shoot: boolean;
    pass: boolean;
    dribble: boolean;
}
export interface Formation {
    pos: [number, number, number];
    role: string;
}
