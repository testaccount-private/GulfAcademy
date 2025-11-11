interface DatabaseSchema {
    users: any[];
    goals: any[];
    chats: any[];
    events: any[];
    registrations: any[];
    config?: {
        maintenance: boolean;
        maxPlayers: number;
        [key: string]: any;
    };
}
declare class AdminDB {
    private static readDB;
    private static writeDB;
    static getStats(): Promise<{
        totalUsers: number;
        totalGames: number;
        totalChats: number;
        totalEvents: number;
    }>;
    static getUsers(page?: number, limit?: number): Promise<{
        users: any[];
        total: number;
        page: number;
        limit: number;
    }>;
    static banUser(userId: string): Promise<any>;
    static unbanUser(userId: string): Promise<any>;
    static getGames(page?: number, limit?: number): Promise<{
        games: any[];
        total: number;
        page: number;
        limit: number;
    }>;
    static endGame(gameId: string): Promise<any>;
    static getConfig(): Promise<{
        [key: string]: any;
        maintenance: boolean;
        maxPlayers: number;
    }>;
    static updateConfig(newConfig: Partial<DatabaseSchema['config']>): Promise<{
        [key: string]: any;
        maintenance: boolean;
        maxPlayers: number;
    } | undefined>;
    static setMaintenanceMode(enabled: boolean): Promise<{
        [key: string]: any;
        maintenance: boolean;
        maxPlayers: number;
    } | undefined>;
}
export default AdminDB;
