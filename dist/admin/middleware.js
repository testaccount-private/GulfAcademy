"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.adminMiddleware = void 0;
const cors_1 = __importDefault(require("cors"));
const auth_1 = require("./auth");
// CORS configuration
const corsOptions = {
    origin: process.env.ADMIN_ALLOWED_ORIGIN || '*',
    methods: ['GET', 'POST', 'PUT', 'DELETE'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    credentials: true
};
// Error handler middleware
const errorHandler = (err, req, res, next) => {
    console.error('Admin API Error:', err);
    res.status(500).json({
        error: 'Internal Server Error',
        message: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
};
// Rate limiting middleware (simple in-memory implementation)
const rateLimit = {
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 100, // limit each IP to 100 requests per windowMs
    store: new Map()
};
const rateLimitMiddleware = (req, res, next) => {
    const ip = req.ip;
    const now = Date.now();
    const record = rateLimit.store.get(ip);
    if (!record) {
        rateLimit.store.set(ip, { count: 1, resetTime: now + rateLimit.windowMs });
        return next();
    }
    if (now > record.resetTime) {
        record.count = 1;
        record.resetTime = now + rateLimit.windowMs;
        return next();
    }
    if (record.count >= rateLimit.max) {
        return res.status(429).json({ error: 'Too many requests' });
    }
    record.count++;
    next();
};
// Clean up expired rate limit records periodically
setInterval(() => {
    const now = Date.now();
    for (const [ip, record] of rateLimit.store.entries()) {
        if (now > record.resetTime) {
            rateLimit.store.delete(ip);
        }
    }
}, 5 * 60 * 1000); // Clean up every 5 minutes
// Logging middleware
const requestLogger = (req, res, next) => {
    const start = Date.now();
    res.on('finish', () => {
        const duration = Date.now() - start;
        console.log(`[ADMIN API] ${req.method} ${req.originalUrl} - ${res.statusCode} (${duration}ms)`);
    });
    next();
};
// Validate request body middleware
const validateRequestBody = (req, res, next) => {
    if (req.method === 'POST' || req.method === 'PUT') {
        if (!req.body || Object.keys(req.body).length === 0) {
            return res.status(400).json({ error: 'Request body is required' });
        }
    }
    next();
};
exports.adminMiddleware = [
    (0, cors_1.default)(corsOptions),
    requestLogger,
    rateLimitMiddleware,
    validateRequestBody,
    auth_1.requireAdmin,
    errorHandler
];
//# sourceMappingURL=middleware.js.map