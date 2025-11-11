"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
const fs = __importStar(require("fs/promises"));
const path = __importStar(require("path"));
const DB_PATH = path.join(__dirname, '..', 'database.json');
class AdminDB {
    static async readDB() {
        try {
            const data = await fs.readFile(DB_PATH, 'utf-8');
            return JSON.parse(data);
        }
        catch (error) {
            throw new Error('Failed to read database');
        }
    }
    static async writeDB(data) {
        try {
            await fs.writeFile(DB_PATH, JSON.stringify(data, null, 2));
        }
        catch (error) {
            throw new Error('Failed to write to database');
        }
    }
    static async getStats() {
        const db = await this.readDB();
        return {
            totalUsers: db.users.length,
            totalGames: db.goals.length,
            totalChats: db.chats.length,
            totalEvents: db.events.length
        };
    }
    static async getUsers(page = 1, limit = 10) {
        const db = await this.readDB();
        const start = (page - 1) * limit;
        const end = start + limit;
        return {
            users: db.users.slice(start, end),
            total: db.users.length,
            page,
            limit
        };
    }
    static async banUser(userId) {
        const db = await this.readDB();
        const userIndex = db.users.findIndex(u => u.id === userId);
        if (userIndex === -1) {
            throw new Error('User not found');
        }
        db.users[userIndex].banned = true;
        await this.writeDB(db);
        return db.users[userIndex];
    }
    static async unbanUser(userId) {
        const db = await this.readDB();
        const userIndex = db.users.findIndex(u => u.id === userId);
        if (userIndex === -1) {
            throw new Error('User not found');
        }
        db.users[userIndex].banned = false;
        await this.writeDB(db);
        return db.users[userIndex];
    }
    static async getGames(page = 1, limit = 10) {
        const db = await this.readDB();
        const start = (page - 1) * limit;
        const end = start + limit;
        return {
            games: db.goals.slice(start, end),
            total: db.goals.length,
            page,
            limit
        };
    }
    static async endGame(gameId) {
        const db = await this.readDB();
        const gameIndex = db.goals.findIndex(g => g.id === gameId);
        if (gameIndex === -1) {
            throw new Error('Game not found');
        }
        db.goals[gameIndex].status = 'ended';
        await this.writeDB(db);
        return db.goals[gameIndex];
    }
    static async getConfig() {
        const db = await this.readDB();
        return db.config || {
            maintenance: false,
            maxPlayers: 100
        };
    }
    static async updateConfig(newConfig) {
        const db = await this.readDB();
        db.config = {
            ...db.config || {},
            ...newConfig
        };
        await this.writeDB(db);
        return db.config;
    }
    static async setMaintenanceMode(enabled) {
        const config = await this.getConfig();
        config.maintenance = enabled;
        return this.updateConfig(config);
    }
}
exports.default = AdminDB;
//# sourceMappingURL=db.js.map