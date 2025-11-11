"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const db_1 = __importDefault(require("./db"));
class AdminSocket {
    constructor(io) {
        this.adminSockets = new Set();
        this.io = io;
    }
    static initialize(io) {
        if (!AdminSocket.instance) {
            AdminSocket.instance = new AdminSocket(io);
        }
        return AdminSocket.instance;
    }
    static getInstance() {
        if (!AdminSocket.instance) {
            throw new Error('AdminSocket not initialized');
        }
        return AdminSocket.instance;
    }
    setupAdminNamespace() {
        const adminNamespace = this.io.of('/admin');
        adminNamespace.on('connection', (socket) => {
            console.log('Admin connected:', socket.id);
            this.adminSockets.add(socket.id);
            // Handle admin authentication
            socket.on('authenticate', async (token) => {
                // TODO: Verify admin token
                // For now, we'll assume the token is valid
                socket.emit('authenticated', { success: true });
            });
            // Send initial stats
            this.sendStats(socket);
            // Set up periodic stats updates
            const statsInterval = setInterval(() => {
                this.sendStats(socket);
            }, 30000); // Update every 30 seconds
            // Clean up on disconnect
            socket.on('disconnect', () => {
                console.log('Admin disconnected:', socket.id);
                this.adminSockets.delete(socket.id);
                clearInterval(statsInterval);
            });
            // Handle maintenance mode toggle
            socket.on('maintenance', async (enabled) => {
                try {
                    await db_1.default.setMaintenanceMode(enabled);
                    this.broadcastToAll('maintenanceChanged', { enabled });
                }
                catch (error) {
                    socket.emit('error', { message: 'Failed to toggle maintenance mode' });
                }
            });
            // Handle game management
            socket.on('endGame', async (gameId) => {
                try {
                    const game = await db_1.default.endGame(gameId);
                    this.broadcastToAll('gameEnded', { gameId, game });
                }
                catch (error) {
                    socket.emit('error', { message: 'Failed to end game' });
                }
            });
            // Handle user management
            socket.on('banUser', async (userId) => {
                try {
                    const user = await db_1.default.banUser(userId);
                    this.broadcastToAll('userBanned', { userId, user });
                }
                catch (error) {
                    socket.emit('error', { message: 'Failed to ban user' });
                }
            });
            socket.on('unbanUser', async (userId) => {
                try {
                    const user = await db_1.default.unbanUser(userId);
                    this.broadcastToAll('userUnbanned', { userId, user });
                }
                catch (error) {
                    socket.emit('error', { message: 'Failed to unban user' });
                }
            });
        });
    }
    async sendStats(socket) {
        try {
            const stats = await db_1.default.getStats();
            socket.emit('stats', stats);
        }
        catch (error) {
            socket.emit('error', { message: 'Failed to fetch stats' });
        }
    }
    broadcastToAll(event, data) {
        this.io.of('/admin').emit(event, data);
    }
    // Notify admins about important events
    notifyError(error) {
        this.broadcastToAll('adminNotification', {
            type: 'error',
            message: error,
            timestamp: new Date()
        });
    }
    notifyWarning(warning) {
        this.broadcastToAll('adminNotification', {
            type: 'warning',
            message: warning,
            timestamp: new Date()
        });
    }
    notifyInfo(message) {
        this.broadcastToAll('adminNotification', {
            type: 'info',
            message,
            timestamp: new Date()
        });
    }
}
exports.default = AdminSocket;
//# sourceMappingURL=socket.js.map