import { Server as SocketServer } from 'socket.io';
declare class AdminSocket {
    private static instance;
    private io;
    private adminSockets;
    private constructor();
    static initialize(io: SocketServer): AdminSocket;
    static getInstance(): AdminSocket;
    setupAdminNamespace(): void;
    private sendStats;
    broadcastToAll(event: string, data: any): void;
    notifyError(error: string): void;
    notifyWarning(warning: string): void;
    notifyInfo(message: string): void;
}
export default AdminSocket;
