"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.requireAdmin = requireAdmin;
const express_1 = require("express");
const bcrypt_1 = __importDefault(require("bcrypt"));
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const router = (0, express_1.Router)();
// Admin login
router.post('/login', async (req, res) => {
    try {
        const { username, password } = req.body;
        // TODO: Replace with actual admin credentials verification
        const isValidAdmin = username === process.env.ADMIN_USERNAME &&
            await bcrypt_1.default.compare(password, process.env.ADMIN_PASSWORD_HASH);
        if (!isValidAdmin) {
            return res.status(401).json({ error: 'Invalid credentials' });
        }
        // Generate JWT token
        const token = jsonwebtoken_1.default.sign({ username, role: 'admin' }, process.env.JWT_SECRET || 'your-secret-key', { expiresIn: '24h' });
        res.json({ token });
    }
    catch (error) {
        res.status(500).json({ error: 'Login failed' });
    }
});
// Admin authentication middleware
function requireAdmin(req, res, next) {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return res.status(401).json({ error: 'No token provided' });
    }
    const token = authHeader.split(' ')[1];
    try {
        const decoded = jsonwebtoken_1.default.verify(token, process.env.JWT_SECRET || 'your-secret-key');
        req.user = decoded;
        if (decoded.role !== 'admin') {
            return res.status(403).json({ error: 'Not authorized' });
        }
        next();
    }
    catch (error) {
        res.status(401).json({ error: 'Invalid token' });
    }
}
exports.default = router;
//# sourceMappingURL=auth.js.map