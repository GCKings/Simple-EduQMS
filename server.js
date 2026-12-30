import express from 'express';
import cors from 'cors';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import Database from 'better-sqlite3';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';
import os from 'os';
import crypto from 'crypto';
import { createServer } from 'http';
import { Server } from 'socket.io';
import ngrok from 'ngrok';
// Vite import removed from here, using dynamic import instead
import db, { getDbPath, initDb, setDb } from './db.js';

let currentNgrokUrl = null;
let isNgrokRunning = false;

// Hybrid __dirname resolution for ESM/CJS compatibility
const _dirname = typeof __dirname !== 'undefined'
    ? __dirname
    : path.dirname(fileURLToPath(import.meta.url));

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
const httpServer = createServer(app);
const HOST = process.env.HOST || '0.0.0.0';
const PORT = Number(process.env.PORT || 3000);
const JWT_SECRET = process.env.JWT_SECRET || crypto.randomBytes(32).toString('hex');
const SESSION_COOKIE_NAME = 'qms_session';
const DISABLED_PASSWORD_PLACEHOLDER = '!DISABLED_NO_LOGIN!';

const EXTRA_ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map(origin => origin.trim())
    .filter(Boolean);

const getRequestHost = (req) => {
    const rawHost = req?.headers?.['x-forwarded-host'] || req?.headers?.host || '';
    const firstHost = String(rawHost).split(',')[0].trim().toLowerCase();
    return firstHost.replace(/:(80|443)$/, '');
};

const isAllowedOrigin = (origin, req = null) => {
    if (!origin) return true;
    let parsed;
    try {
        parsed = new URL(origin);
    } catch {
        return false;
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        return false;
    }
    const normalizedOrigin = parsed.origin;
    if (req) {
        const requestHost = getRequestHost(req);
        if (requestHost && parsed.host.toLowerCase() === requestHost) {
            return true;
        }
    }
    if (EXTRA_ALLOWED_ORIGINS.includes(normalizedOrigin)) return true;
    if (process.env.APP_URL) {
        try {
            if (new URL(process.env.APP_URL).origin === normalizedOrigin) return true;
        } catch {
            // ignore invalid APP_URL
        }
    }
    if (currentNgrokUrl) {
        try {
            if (new URL(currentNgrokUrl).origin === normalizedOrigin) return true;
        } catch {
            // ignore invalid URL
        }
    }
    const isLocalHost = parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1' || parsed.hostname === '::1';
    const isPrivateLan = /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[0-1])\.)/.test(parsed.hostname);
    return isLocalHost || isPrivateLan;
};

const parseCookies = (cookieHeader = '') => {
    const cookies = {};
    if (!cookieHeader) return cookies;
    cookieHeader.split(';').forEach((part) => {
        const idx = part.indexOf('=');
        if (idx === -1) return;
        const key = part.slice(0, idx).trim();
        const val = part.slice(idx + 1).trim();
        if (key) {
            try {
                cookies[key] = decodeURIComponent(val);
            } catch {
                cookies[key] = val;
            }
        }
    });
    return cookies;
};

const getTokenFromRequest = (req) => {
    const authHeader = req.headers?.authorization || '';
    if (authHeader.startsWith('Bearer ')) {
        return authHeader.slice(7).trim();
    }
    const cookies = parseCookies(req.headers?.cookie || '');
    return cookies[SESSION_COOKIE_NAME] || null;
};

const getAuthUserFromToken = (token) => {
    if (!token) return null;
    try {
        const decoded = jwt.verify(token, JWT_SECRET, { algorithms: ['HS256'] });
        const authUser = db.prepare('SELECT id, name, email, role, type, status, initials, archived FROM users WHERE id = ?').get(decoded.id);
        if (!authUser || authUser.status !== 'Activo' || authUser.archived === 'Sí') {
            return null;
        }
        return authUser;
    } catch {
        return null;
    }
};

const isSecureRequest = (req) => {
    if (req.secure) return true;
    const proto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim();
    if (proto === 'https') return true;
    const origin = String(req.headers.origin || '');
    return origin.startsWith('https://');
};

const setSessionCookie = (req, res, token) => {
    const secure = isSecureRequest(req);
    const sameSite = secure ? 'None' : 'Lax';
    res.cookie(SESSION_COOKIE_NAME, token, {
        httpOnly: true,
        secure,
        sameSite,
        path: '/',
        maxAge: 8 * 60 * 60 * 1000
    });
};

const clearSessionCookie = (req, res) => {
    const secure = isSecureRequest(req);
    const sameSite = secure ? 'None' : 'Lax';
    res.clearCookie(SESSION_COOKIE_NAME, {
        httpOnly: true,
        secure,
        sameSite,
        path: '/'
    });
};

const sanitizeExternalUrl = (value) => {
    if (!value || typeof value !== 'string') return null;
    const trimmed = value.trim();
    if (!trimmed) return null;
    try {
        const parsed = new URL(trimmed);
        if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
            return parsed.href;
        }
    } catch {
        return null;
    }
    return null;
};

const isBcryptHash = (value) => typeof value === 'string' && /^\$2[aby]\$\d{2}\$.{53}$/.test(value);

const hasConfiguredAdmin = () => {
    const admins = db.prepare("SELECT password FROM users WHERE role = 'admin' AND COALESCE(archived, 'No') != 'Sí'").all();
    return admins.some((row) => isBcryptHash(row.password));
};

// Lightweight in-memory rate limiter for auth attempts
const loginAttempts = new Map();
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const MAX_LOGIN_ATTEMPTS = 10;

const getRateLimitKey = (req, email) => `${req.ip || 'unknown'}:${String(email || '').toLowerCase()}`;

const isLoginRateLimited = (key) => {
    const entry = loginAttempts.get(key);
    if (!entry) return false;
    if (Date.now() > entry.resetAt) {
        loginAttempts.delete(key);
        return false;
    }
    return entry.count >= MAX_LOGIN_ATTEMPTS;
};

const recordFailedLogin = (key) => {
    const now = Date.now();
    const entry = loginAttempts.get(key);
    if (!entry || now > entry.resetAt) {
        loginAttempts.set(key, { count: 1, resetAt: now + LOGIN_WINDOW_MS });
        return;
    }
    entry.count += 1;
};

const clearFailedLogins = (key) => {
    loginAttempts.delete(key);
};

const io = new Server(httpServer, {
    allowRequest: (req, callback) => {
        callback(null, isAllowedOrigin(req.headers?.origin, req));
    },
    cors: {
        origin: (origin, callback) => {
            callback(null, isAllowedOrigin(origin));
        },
        methods: ['GET', 'POST'],
        credentials: true
    }
});

// Authenticate WebSocket connections
io.use((socket, next) => {
    const cookies = parseCookies(socket.handshake.headers?.cookie || '');
    const token = socket.handshake.auth?.token || cookies[SESSION_COOKIE_NAME] || null;
    const authUser = getAuthUserFromToken(token);
    if (!authUser) {
        return next(new Error('No autorizado'));
    }
    socket.data.user = authUser;
    return next();
});

// Security headers (omit X-Frame-Options to remain compatible with preview iframe)
app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    next();
});

app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (origin && !isAllowedOrigin(origin, req)) {
        return res.status(403).json({ error: 'Origen no permitido por CORS' });
    }
    return next();
});

app.use(cors((req, callback) => {
    const origin = req.headers.origin;
    callback(null, {
        origin: isAllowedOrigin(origin, req),
        credentials: true
    });
}));
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));

// Socket.io connection handling
io.on('connection', (socket) => {
    console.log('[WS] Cliente conectado');
    socket.on('disconnect', () => console.log('[WS] Cliente desconectado'));
});

// Helper to broadcast updates
const notifyClients = (module) => {
    io.emit('DATA_UPDATED', { module, timestamp: new Date().toISOString() });
};

const insertAuditLog = (userName, role, module, action, details, shouldNotify = true) => {
    const stmt = db.prepare(`
        INSERT INTO audit_logs (user_name, role, module, action, details)
        VALUES (?, ?, ?, ?, ?)
    `);
    const info = stmt.run(userName || 'Sistema', role || 'n/a', module, action, details || '');
    const newLog = db.prepare('SELECT * FROM audit_logs WHERE id = ?').get(info.lastInsertRowid);
    if (shouldNotify) notifyClients('logs');
    return newLog;
};

const getNextSequentialId = ({ table, prefix, pattern, pad = 0 }) => {
    const rows = db.prepare(`SELECT id FROM ${table} WHERE id LIKE ?`).all(`${prefix}%`);
    const maxNumber = rows.reduce((max, row) => {
        const match = String(row.id || '').match(pattern);
        if (!match) return max;
        const parsed = Number.parseInt(match[1], 10);
        return Number.isFinite(parsed) ? Math.max(max, parsed) : max;
    }, 0);
    const nextNumber = maxNumber + 1;
    return `${prefix}${pad ? String(nextNumber).padStart(pad, '0') : nextNumber}`;
};

const getNextProcessId = (categoryId) => {
    const prefixesByCategory = {
        strat: 'E',
        key: 'K',
        support: 'S'
    };
    const prefix = prefixesByCategory[categoryId] || String(categoryId || 'P').charAt(0).toUpperCase();
    const rows = db.prepare('SELECT id FROM processes WHERE category_id = ? AND id LIKE ?').all(categoryId, `${prefix}%`);
    const maxNumber = rows.reduce((max, row) => {
        const match = String(row.id || '').match(new RegExp(`^${prefix}(\\d+)$`, 'i'));
        if (!match) return max;
        const parsed = Number.parseInt(match[1], 10);
        return Number.isFinite(parsed) ? Math.max(max, parsed) : max;
    }, 0);
    return `${prefix}${maxNumber + 1}`;
};

const ensureBackupDir = () => {
    const backupDir = path.join(path.dirname(getDbPath()), 'backups');
    if (!fs.existsSync(backupDir)) {
        fs.mkdirSync(backupDir, { recursive: true });
    }
    return backupDir;
};

const createJsonBackupSnapshot = ({ reason = 'manual', requestedBy = 'Sistema' } = {}) => {
    const data = exportDatabaseToJSON();
    data.backupReason = reason;
    data.requestedBy = requestedBy;

    const backupDir = ensureBackupDir();
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const filename = `qms_educativo_${reason}_${timestamp}.json`;
    const filePath = path.join(backupDir, filename);
    const serialized = JSON.stringify(data, null, 2);
    fs.writeFileSync(filePath, serialized, 'utf8');

    return { data, serialized, filename, filePath };
};

const authenticateToken = (req, res, next) => {
    const token = getTokenFromRequest(req);

    if (!token) {
        return res.status(401).json({ error: 'Token de autenticación requerido' });
    }

    const authUser = getAuthUserFromToken(token);
    if (!authUser) {
        return res.status(401).json({ error: 'Sesión inválida, expirada o usuario inactivo' });
    }

    req.authUser = authUser;
    next();
};

const requireAdmin = (req, res, next) => {
    if (req.authUser?.role !== 'admin') {
        return res.status(403).json({ error: 'Se requieren permisos de administrador' });
    }
    next();
};

const BACKUP_TABLES = [
    'users', 'audit_logs', 'strategy_mvm', 'strategy_values', 'strategy_swot',
    'strategy_stakeholders', 'strategy_objectives', 'strategy_quality_indicators',
    'risks', 'process_categories', 'processes', 'improvements', 'ishikawas', 'doc_folders', 'documents',
    'audit_surveys', 'trainings', 'training_participants', 'settings'
];

const getAllowedColumnsForTable = (table) => {
    if (!BACKUP_TABLES.includes(table)) return new Set();
    try {
        const info = db.prepare(`PRAGMA table_info("${table}")`).all();
        return new Set(info.map(col => col.name));
    } catch {
        return new Set();
    }
};

// --- JSON Backup/Restore Functions ---

// Export all database data to JSON (excluding sensitive tokens like ngrok_token)
const exportDatabaseToJSON = () => {
    try {
        const data = {
            exportDate: new Date().toISOString(),
            version: '1.0',
            tables: {}
        };

        BACKUP_TABLES.forEach(table => {
            try {
                const rows = db.prepare(`SELECT * FROM "${table}"`).all();
                if (table === 'settings') {
                    data.tables[table] = rows.map(({ ngrok_token: _ignored, ...safeRow }) => safeRow);
                } else {
                    data.tables[table] = rows;
                }
            } catch (err) {
                console.warn(`Warning: Could not export table ${table}:`, err.message);
                data.tables[table] = [];
            }
        });

        return data;
    } catch (err) {
        console.error('Database export error:', err);
        throw new Error('Error al exportar datos de la base de datos');
    }
};

// Import database data from JSON using strict table and column allowlists
const importDatabaseFromJSON = (jsonData) => {
    try {
        if (!jsonData || typeof jsonData !== 'object' || !jsonData.tables || typeof jsonData.tables !== 'object') {
            throw new Error('Formato de datos JSON inválido');
        }

        // Preserve existing ngrok_token across JSON restore if backup strips it
        let existingNgrokToken = null;
        try {
            existingNgrokToken = db.prepare('SELECT ngrok_token FROM settings WHERE id = 1').get()?.ngrok_token || null;
        } catch {
            existingNgrokToken = null;
        }

        // Begin transaction for atomicity
        const transaction = db.transaction(() => {
            // Temporarily disable foreign key constraints during data clearing
            db.pragma('foreign_keys = OFF');

            // Clear existing data (in reverse dependency order)
            const clearOrder = [
                'training_participants', 'trainings', 'audit_logs', 'audit_surveys', 'strategy_quality_indicators',
                'strategy_objectives', 'strategy_stakeholders', 'strategy_swot', 'strategy_values', 'strategy_mvm',
                'users', 'risks', 'ishikawas', 'improvements', 'processes', 'process_categories',
                'documents', 'doc_folders', 'settings'
            ];

            clearOrder.forEach(table => {
                if (!BACKUP_TABLES.includes(table)) return;
                try {
                    db.prepare(`DELETE FROM "${table}"`).run();
                } catch (err) {
                    console.warn(`Warning: Could not clear table ${table}:`, err.message);
                }
            });

            // Re-enable foreign key constraints before importing data
            db.pragma('foreign_keys = ON');

            // Import data (in dependency order)
            const importOrder = [
                'users', 'settings', 'strategy_mvm', 'strategy_values', 'strategy_swot', 'strategy_stakeholders',
                'strategy_objectives', 'strategy_quality_indicators', 'audit_logs',
                'process_categories', 'processes', 'risks', 'improvements', 'ishikawas',
                'doc_folders', 'documents', 'audit_surveys',
                'trainings', 'training_participants'
            ];

            importOrder.forEach(table => {
                if (!BACKUP_TABLES.includes(table)) return;
                const rows = jsonData.tables[table];
                if (!Array.isArray(rows) || rows.length === 0) return;

                const allowedColumns = getAllowedColumnsForTable(table);
                if (allowedColumns.size === 0) return;

                const columns = Object.keys(rows[0] || {}).filter(col => allowedColumns.has(col));
                if (columns.length === 0) return;

                const quotedCols = columns.map(col => `"${col}"`).join(', ');
                const placeholders = columns.map(() => '?').join(', ');
                const sql = `INSERT INTO "${table}" (${quotedCols}) VALUES (${placeholders})`;

                const stmt = db.prepare(sql);
                rows.forEach(row => {
                    if (!row || typeof row !== 'object') return;
                    try {
                        const values = columns.map(col => {
                            if (table === 'settings' && col === 'ngrok_token' && !row[col]) {
                                return existingNgrokToken;
                            }
                            return row[col] === undefined ? null : row[col];
                        });
                        stmt.run(...values);
                    } catch (err) {
                        console.warn(`Warning: Could not import row into ${table}:`, err.message);
                    }
                });
            });

            if (existingNgrokToken) {
                try {
                    db.prepare('UPDATE settings SET ngrok_token = COALESCE(NULLIF(ngrok_token, \'\'), ?) WHERE id = 1').run(existingNgrokToken);
                } catch {
                    // ignore if settings row does not exist
                }
            }
        });

        transaction();
        return true;
    } catch (err) {
        console.error('Database import error:', err);
        throw new Error('Error al importar datos a la base de datos');
    }
};

// --- Static Frontend Serving ---
const distCandidates = [
    process.env.APP_DIST_PATH,
    path.join(_dirname, 'dist'),
    path.join(_dirname, '../dist'),
    path.join(process.cwd(), 'dist')
].filter(Boolean);

const distPath = distCandidates.find(candidate => fs.existsSync(path.join(candidate, 'index.html'))) || distCandidates[0];

console.log(`[SERVER] _dirname: ${_dirname}`);
console.log(`[SERVER] Intentando servir frontend desde: ${distPath}`);
console.log(`[SERVER] index.html existe: ${fs.existsSync(path.join(distPath, 'index.html'))}`);

// (Vite or static server logic moved to bottom)

// Health check endpoint (no internal filesystem paths exposed)
app.get('/api/health', (req, res) => {
    res.json({
        status: 'ok',
        uptime: Math.round(process.uptime())
    });
});

// --- Authentication Endpoints (public) ---

app.get('/api/auth/setup-status', (req, res) => {
    try {
        res.json({ needsSetup: !hasConfiguredAdmin() });
    } catch (err) {
        console.error('Setup status error:', err);
        res.status(500).json({ error: 'Error del servidor' });
    }
});

app.post('/api/auth/setup', (req, res) => {
    const { name, email, password } = req.body || {};
    const cleanName = String(name || '').trim();
    const cleanEmail = String(email || '').trim().toLowerCase();

    if (!cleanName || !cleanEmail || !password) {
        return res.status(400).json({ error: 'Nombre, correo y contraseña son obligatorios' });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        return res.status(400).json({ error: 'Correo electrónico inválido' });
    }
    if (String(password).length < 8) {
        return res.status(400).json({ error: 'La contraseña debe tener al menos 8 caracteres' });
    }

    try {
        const setupTransaction = db.transaction(() => {
            if (hasConfiguredAdmin()) {
                return null;
            }
            const initials = cleanName.split(/\s+/).map(n => n[0]).join('').toUpperCase().slice(0, 2) || 'AD';
            const hashedPassword = bcrypt.hashSync(String(password), 10);
            const info = db.prepare(`
                INSERT INTO users (name, email, password, role, type, status, initials)
                VALUES (?, ?, ?, 'admin', 'Equipo Directivo', 'Activo', ?)
            `).run(cleanName, cleanEmail, hashedPassword, initials);
            return db.prepare('SELECT id, name, email, role, type, status, initials FROM users WHERE id = ?').get(info.lastInsertRowid);
        });

        const adminUser = setupTransaction();
        if (!adminUser) {
            return res.status(403).json({ error: 'La cuenta de administrador ya está configurada' });
        }

        const token = jwt.sign({ id: adminUser.id, role: adminUser.role }, JWT_SECRET, { expiresIn: '8h', algorithm: 'HS256' });
        setSessionCookie(req, res, token);
        insertAuditLog(adminUser.name, adminUser.role, 'Configuración', 'Inicialización', 'Cuenta de administrador configurada');
        res.status(201).json({ user: adminUser });
    } catch (err) {
        console.error('Setup error:', err);
        if (err.code === 'SQLITE_CONSTRAINT_UNIQUE') {
            return res.status(400).json({ error: 'El correo electrónico ya está en uso' });
        }
        res.status(500).json({ error: 'Error del servidor' });
    }
});

app.post('/api/auth/login', (req, res) => {
    const { email, password } = req.body || {};
    const cleanEmail = String(email || '').trim().toLowerCase();

    if (!cleanEmail || !password) {
        return res.status(400).json({ error: 'Faltan credenciales' });
    }

    const rateKey = getRateLimitKey(req, cleanEmail);
    if (isLoginRateLimited(rateKey)) {
        return res.status(429).json({ error: 'Demasiados intentos fallidos. Intente nuevamente en unos minutos.' });
    }

    try {
        if (!hasConfiguredAdmin()) {
            return res.status(403).json({
                error: 'No hay administrador configurado aún. Cree la cuenta inicial.',
                needsSetup: true
            });
        }

        const user = db.prepare("SELECT * FROM users WHERE LOWER(email) = ? AND status = 'Activo' AND COALESCE(archived, 'No') != 'Sí'").get(cleanEmail);

        if (!user || !isBcryptHash(user.password)) {
            recordFailedLogin(rateKey);
            return res.status(401).json({ error: 'Credenciales inválidas o usuario sin acceso' });
        }

        const validPassword = bcrypt.compareSync(String(password), user.password);
        if (!validPassword) {
            recordFailedLogin(rateKey);
            return res.status(401).json({ error: 'Credenciales inválidas' });
        }

        clearFailedLogins(rateKey);

        // Remove password from response
        const { password: _, ...userWithoutPassword } = user;

        const token = jwt.sign({ id: user.id, role: user.role }, JWT_SECRET, { expiresIn: '8h', algorithm: 'HS256' });
        setSessionCookie(req, res, token);

        res.json({ user: userWithoutPassword });
    } catch (err) {
        console.error('Login error:', err);
        res.status(500).json({ error: 'Error del servidor' });
    }
});

app.post('/api/auth/logout', (req, res) => {
    clearSessionCookie(req, res);
    res.json({ message: 'Sesión cerrada' });
});

// Protect all remaining /api/* routes by default
app.use('/api', (req, res, next) => {
    if (
        req.path === '/health' ||
        req.path === '/auth/login' ||
        req.path === '/auth/logout' ||
        req.path === '/auth/setup-status' ||
        req.path === '/auth/setup'
    ) {
        return next();
    }
    return authenticateToken(req, res, next);
});

app.get('/api/auth/me', (req, res) => {
    res.json({ user: req.authUser });
});

// Network IP endpoint for local sharing (admin only)
app.get('/api/network/ip', requireAdmin, (req, res) => {
    const interfaces = os.networkInterfaces();
    let localIp = 'localhost';

    for (const name of Object.keys(interfaces)) {
        for (const iface of interfaces[name]) {
            if (iface.family === 'IPv4' && !iface.internal) {
                localIp = iface.address;
                break;
            }
        }
        if (localIp !== 'localhost') break;
    }

    res.json({ ip: localIp, port: PORT, url: `http://${localIp}:${PORT}` });
});

// --- Logging Endpoints ---

app.post('/api/logs', (req, res) => {
    const { module, action, details } = req.body || {};
    try {
        const newLog = insertAuditLog(req.authUser?.name || 'Sistema', req.authUser?.role || 'n/a', module, action, details);
        res.status(201).json(newLog);
    } catch (err) {
        console.error('Logs error:', err);
        res.status(500).json({ error: 'Error al guardar log' });
    }
});

app.get('/api/logs', (req, res) => {
    try {
        const logs = db.prepare('SELECT * FROM audit_logs ORDER BY timestamp DESC').all();
        res.json(logs);
    } catch (err) {
        res.status(500).json({ error: 'Error al obtener logs' });
    }
});

// --- User Management Endpoints ---

app.get('/api/users', (req, res) => {
    try {
        const users = db.prepare(`
            SELECT id, name, email, role, type, status, initials, created_at,
                   CASE WHEN password LIKE '$2%' THEN 1 ELSE 0 END as has_password
            FROM users
            WHERE archived != ?
        `).all('Sí');
        res.json(users);
    } catch (err) {
        res.status(500).json({ error: 'Error al obtener usuarios' });
    }
});

app.post('/api/users', requireAdmin, (req, res) => {
    const { name, email, password, role, type, status, initials } = req.body || {};

    if (!name || !email || !role) {
        return res.status(400).json({ error: 'Faltan campos obligatorios' });
    }
    const cleanRole = role === 'admin' ? 'admin' : 'user';
    const hasPassword = typeof password === 'string' && password.trim() !== '';
    if (hasPassword && password.trim().length < 6) {
        return res.status(400).json({ error: 'La contraseña debe tener al menos 6 caracteres' });
    }

    try {
        const passwordToStore = hasPassword
            ? bcrypt.hashSync(password, 10)
            : DISABLED_PASSWORD_PLACEHOLDER;
        const stmt = db.prepare(`
            INSERT INTO users (name, email, password, role, type, status, initials)
            VALUES (?, ?, ?, ?, ?, ?, ?)
        `);
        const info = stmt.run(name, String(email).trim().toLowerCase(), passwordToStore, cleanRole, type, status || 'Activo', initials);

        const newUser = db.prepare(`
            SELECT id, name, email, role, type, status, initials,
                   CASE WHEN password LIKE '$2%' THEN 1 ELSE 0 END as has_password
            FROM users WHERE id = ?
        `).get(info.lastInsertRowid);
        notifyClients('users');
        res.status(201).json(newUser);
    } catch (err) {
        console.error('Create user error:', err);
        if (err.code === 'SQLITE_CONSTRAINT_UNIQUE') {
            return res.status(400).json({ error: 'El correo electrónico ya está en uso' });
        }
        res.status(500).json({ error: 'Error al crear usuario' });
    }
});

app.put('/api/users/:id', (req, res) => {
    const { id } = req.params;
    const isSelf = Number(req.authUser?.id) === Number(id);
    const isAdminUser = req.authUser?.role === 'admin';

    if (!isAdminUser && !isSelf) {
        return res.status(403).json({ error: 'No tiene permisos para modificar este usuario' });
    }

    const { name, email, password, role, type, status, initials } = req.body || {};

    try {
        const user = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
        if (!user) return res.status(404).json({ error: 'Usuario no encontrado' });

        // Prevent non-admins from escalating role or changing status
        const effectiveRole = isAdminUser ? (role === 'admin' ? 'admin' : 'user') : user.role;
        const effectiveStatus = isAdminUser ? (status || user.status) : user.status;
        const effectiveName = name || user.name;
        const effectiveEmail = email ? String(email).trim().toLowerCase() : user.email;
        const effectiveType = type || user.type;
        const effectiveInitials = initials || user.initials;

        let updateQuery = 'UPDATE users SET name=?, email=?, role=?, type=?, status=?, initials=? WHERE id=?';
        let queryParams = [effectiveName, effectiveEmail, effectiveRole, effectiveType, effectiveStatus, effectiveInitials, id];

        if (password && password.trim() !== '') {
            if (password.trim().length < 6) {
                return res.status(400).json({ error: 'La contraseña debe tener al menos 6 caracteres' });
            }
            const hashedPassword = bcrypt.hashSync(password, 10);
            updateQuery = 'UPDATE users SET name=?, email=?, password=?, role=?, type=?, status=?, initials=? WHERE id=?';
            queryParams = [effectiveName, effectiveEmail, hashedPassword, effectiveRole, effectiveType, effectiveStatus, effectiveInitials, id];
        }

        db.prepare(updateQuery).run(...queryParams);
        const updatedUser = db.prepare(`
            SELECT id, name, email, role, type, status, initials,
                   CASE WHEN password LIKE '$2%' THEN 1 ELSE 0 END as has_password
            FROM users WHERE id = ?
        `).get(id);

        notifyClients('users');
        res.json(updatedUser);
    } catch (err) {
        console.error('Update user error:', err);
        res.status(500).json({ error: 'Error al actualizar usuario' });
    }
});

app.delete('/api/users/:id', requireAdmin, (req, res) => {
    const { id } = req.params;
    try {
        if (Number(req.authUser?.id) === Number(id)) {
            return res.status(400).json({ error: 'No puede eliminar su propia cuenta de administrador' });
        }
        db.prepare('DELETE FROM users WHERE id = ?').run(id);
        notifyClients('users');
        res.json({ message: 'Usuario eliminado' });
    } catch (err) {
        res.status(500).json({ error: 'Error al eliminar usuario' });
    }
});

// --- Strategy Module Endpoints ---

app.get('/api/strategy/mvm', (req, res) => {
    try {
        const mvm = db.prepare('SELECT mission, vision FROM strategy_mvm WHERE id = 1').get() || { mission: '', vision: '' };
        const values = db.prepare('SELECT value_text FROM strategy_values').all().map(v => v.value_text);
        res.json({ mission: mvm.mission, vision: mvm.vision, values });
    } catch (err) {
        console.error('MVM Get error:', err);
        res.status(500).json({ error: 'Error al obtener Misión, Visión y Valores' });
    }
});

app.put('/api/strategy/mvm', (req, res) => {
    const { mission, vision } = req.body;
    try {
        db.prepare('UPDATE strategy_mvm SET mission = ?, vision = ? WHERE id = 1').run(mission, vision);
        notifyClients('Objetivos Estratégicos');
        res.json({ message: 'Misión y Visión actualizadas' });
    } catch (err) {
        console.error('MVM Update error:', err);
        res.status(500).json({ error: 'Error al actualizar Misión y Visión' });
    }
});

app.post('/api/strategy/values', (req, res) => {
    const { value_text } = req.body;
    try {
        const info = db.prepare('INSERT INTO strategy_values (value_text) VALUES (?)').run(value_text);
        notifyClients('Objetivos Estratégicos');
        res.status(201).json({ id: info.lastInsertRowid, value_text });
    } catch (err) {
        console.error('Value Create error:', err);
        res.status(500).json({ error: 'Error al crear valor' });
    }
});

app.delete('/api/strategy/values', (req, res) => {
    const { value_text } = req.body;
    try {
        db.prepare('DELETE FROM strategy_values WHERE value_text = ?').run(value_text);
        notifyClients('Objetivos Estratégicos');
        res.json({ message: 'Valor eliminado' });
    } catch (err) {
        console.error('Value Delete error:', err);
        res.status(500).json({ error: 'Error al eliminar valor' });
    }
});

app.get('/api/strategy/swot', (req, res) => {
    try {
        const items = db.prepare('SELECT id, category, description FROM strategy_swot').all();
        const swot = { strengths: [], weaknesses: [], opportunities: [], threats: [] };
        items.forEach(item => swot[item.category]?.push({ id: item.id, description: item.description }));
        res.json(swot);
    } catch (err) {
        console.error('SWOT Get error:', err);
        res.status(500).json({ error: 'Error al obtener FODA' });
    }
});

app.post('/api/strategy/swot', (req, res) => {
    const { category, description } = req.body;
    try {
        const info = db.prepare('INSERT INTO strategy_swot (category, description) VALUES (?, ?)').run(category, description);
        notifyClients('Objetivos Estratégicos');
        res.status(201).json({ id: info.lastInsertRowid, category, description });
    } catch (err) {
        console.error('SWOT Create error:', err);
        res.status(500).json({ error: 'Error al crear elemento FODA' });
    }
});

app.put('/api/strategy/swot/:id', (req, res) => {
    const { description } = req.body;
    try {
        db.prepare('UPDATE strategy_swot SET description = ? WHERE id = ?').run(description, req.params.id);
        notifyClients('Objetivos Estratégicos');
        res.json({ message: 'FODA actualizado' });
    } catch (err) {
        console.error('SWOT Update error:', err);
        res.status(500).json({ error: 'Error al actualizar FODA' });
    }
});

app.delete('/api/strategy/swot/:id', (req, res) => {
    try {
        db.prepare('DELETE FROM strategy_swot WHERE id = ?').run(req.params.id);
        notifyClients('Objetivos Estratégicos');
        res.json({ message: 'Elemento FODA eliminado' });
    } catch (err) {
        console.error('SWOT Delete error:', err);
        res.status(500).json({ error: 'Error al eliminar FODA' });
    }
});

app.get('/api/strategy/stakeholders', (req, res) => {
    try {
        const stakeholders = db.prepare('SELECT * FROM strategy_stakeholders').all();
        res.json(stakeholders);
    } catch (err) {
        console.error('Stakeholders Get error:', err);
        res.status(500).json({ error: 'Error al obtener partes interesadas' });
    }
});

app.post('/api/strategy/stakeholders', (req, res) => {
    const { name, type, needs, expectations } = req.body;
    try {
        const info = db.prepare('INSERT INTO strategy_stakeholders (name, type, needs, expectations) VALUES (?, ?, ?, ?)').run(name, type, needs, expectations);
        const stakeholder = db.prepare('SELECT * FROM strategy_stakeholders WHERE id = ?').get(info.lastInsertRowid);
        notifyClients('Objetivos Estratégicos');
        res.status(201).json(stakeholder);
    } catch (err) {
        console.error('Stakeholder Create error:', err);
        res.status(500).json({ error: 'Error al crear parte interesada' });
    }
});

app.put('/api/strategy/stakeholders/:id', (req, res) => {
    const { name, type, needs, expectations } = req.body;
    try {
        db.prepare('UPDATE strategy_stakeholders SET name = ?, type = ?, needs = ?, expectations = ? WHERE id = ?').run(name, type, needs, expectations, req.params.id);
        const stakeholder = db.prepare('SELECT * FROM strategy_stakeholders WHERE id = ?').get(req.params.id);
        notifyClients('Objetivos Estratégicos');
        res.json(stakeholder);
    } catch (err) {
        console.error('Stakeholder Update error:', err);
        res.status(500).json({ error: 'Error al actualizar parte interesada' });
    }
});

app.delete('/api/strategy/stakeholders/:id', (req, res) => {
    try {
        db.prepare('DELETE FROM strategy_stakeholders WHERE id = ?').run(req.params.id);
        notifyClients('Objetivos Estratégicos');
        res.json({ message: 'Parte interesada eliminada' });
    } catch (err) {
        console.error('Stakeholder Delete error:', err);
        res.status(500).json({ error: 'Error al eliminar parte interesada' });
    }
});

app.get('/api/strategy/objectives', (req, res) => {
    try {
        const objectives = db.prepare('SELECT * FROM strategy_objectives WHERE archived != ? ORDER BY id').all('Sí');
        // Attach quality indicators and compute calculated progress
        const withIndicators = objectives.map(obj => {
            const indicators = db.prepare('SELECT * FROM strategy_quality_indicators WHERE objective_id = ? AND archived != ?').all(obj.id, 'Sí');
            let calculatedProgress = obj.progress;
            if (indicators.length > 0) {
                const perfValues = indicators.map(ind => {
                    const t = parseFloat(ind.target) || 0;
                    const c = parseFloat(ind.current_value) || 0;
                    if (t === 0) return 0;
                    const raw = ind.direction === 'down'
                        ? (c <= t ? 100 : Math.max(0, Math.round((t / c) * 100)))
                        : Math.min(100, Math.round((c / t) * 100));
                    return raw;
                });
                calculatedProgress = Math.round(perfValues.reduce((a, b) => a + b, 0) / perfValues.length);
            }
            return { ...obj, progress: calculatedProgress, qualityIndicators: indicators };
        });
        res.json(withIndicators);
    } catch (err) {
        console.error('Objectives Get error:', err);
        res.status(500).json({ error: 'Error al obtener objetivos' });
    }
});

app.post('/api/strategy/objectives', (req, res) => {
    const { title, description, status, source, updated_by } = req.body;
    const updated_at = new Date().toISOString().replace('T', ' ').substring(0, 16);
    const normalizedTitle = title?.trim();
    const normalizedDescription = description?.trim();
    if (!normalizedTitle) {
        return res.status(400).json({ error: 'El nombre del objetivo es obligatorio' });
    }
    if (!normalizedDescription) {
        return res.status(400).json({ error: 'La definicion del objetivo es obligatoria' });
    }
    try {
        const info = db.prepare('INSERT INTO strategy_objectives (title, description, progress, status, source, updated_at, updated_by) VALUES (?, ?, ?, ?, ?, ?, ?)').run(normalizedTitle, normalizedDescription, 0, status || 'En curso', source || '', updated_at, updated_by || null);
        const objective = db.prepare('SELECT * FROM strategy_objectives WHERE id = ?').get(info.lastInsertRowid);
        notifyClients('Objetivos Estratégicos');
        res.status(201).json({ ...objective, qualityIndicators: [] });
    } catch (err) {
        console.error('Objective Create error:', err);
        res.status(500).json({ error: 'Error al crear objetivo' });
    }
});

app.put('/api/strategy/objectives/:id', (req, res) => {
    const { title, description, status, source, updated_by } = req.body;
    const updated_at = new Date().toISOString().replace('T', ' ').substring(0, 16);
    const normalizedTitle = title?.trim();
    const normalizedDescription = description?.trim();
    if (!normalizedTitle) {
        return res.status(400).json({ error: 'El nombre del objetivo es obligatorio' });
    }
    if (!normalizedDescription) {
        return res.status(400).json({ error: 'La definicion del objetivo es obligatoria' });
    }
    try {
        db.prepare('UPDATE strategy_objectives SET title = ?, description = ?, status = ?, source = ?, updated_at = ?, updated_by = ? WHERE id = ?').run(normalizedTitle, normalizedDescription, status, source || '', updated_at, updated_by || null, req.params.id);
        const objective = db.prepare('SELECT * FROM strategy_objectives WHERE id = ?').get(req.params.id);
        const indicators = db.prepare('SELECT * FROM strategy_quality_indicators WHERE objective_id = ? AND archived != ?').all(req.params.id, 'Sí');
        notifyClients('Objetivos Estratégicos');
        res.json({ ...objective, qualityIndicators: indicators });
    } catch (err) {
        console.error('Objective Update error:', err);
        res.status(500).json({ error: 'Error al actualizar objetivo' });
    }
});

app.delete('/api/strategy/objectives/:id', (req, res) => {
    try {
        db.prepare('DELETE FROM strategy_quality_indicators WHERE objective_id = ?').run(req.params.id);
        db.prepare('DELETE FROM strategy_objectives WHERE id = ?').run(req.params.id);
        notifyClients('Objetivos Estratégicos');
        res.json({ message: 'Objetivo eliminado' });
    } catch (err) {
        console.error('Objective Delete error:', err);
        res.status(500).json({ error: 'Error al eliminar objetivo' });
    }
});

// --- Quality Indicators Endpoints ---

app.get('/api/strategy/quality-indicators', (req, res) => {
    try {
        const indicators = db.prepare(`
            SELECT qi.*, COALESCE(NULLIF(TRIM(so.title), ''), so.description) as objective_name
            FROM strategy_quality_indicators qi
            INNER JOIN strategy_objectives so ON qi.objective_id = so.id
            WHERE qi.archived != ? AND so.archived != ?
            ORDER BY qi.objective_id, qi.id
        `).all('Sí', 'Sí');
        res.json(indicators);
    } catch (err) {
        console.error('Quality Indicators Get error:', err);
        res.status(500).json({ error: 'Error al obtener indicadores de calidad' });
    }
});

app.post('/api/strategy/quality-indicators', (req, res) => {
    const { objective_id, name, unit, target, current_value, direction, frequency, responsible, notes, updated_by } = req.body;
    
    // Validation
    if (!name || !name.trim()) {
        return res.status(400).json({ error: 'El nombre del indicador es obligatorio' });
    }
    if (!objective_id || isNaN(objective_id)) {
        return res.status(400).json({ error: 'ID de objetivo inválido' });
    }
    const targetNum = parseFloat(target);
    if (isNaN(targetNum) || targetNum < 0) {
        return res.status(400).json({ error: 'La meta debe ser un número positivo' });
    }
    const currentNum = parseFloat(current_value);
    if (isNaN(currentNum) || currentNum < 0) {
        return res.status(400).json({ error: 'El valor actual debe ser un número positivo' });
    }
    if (direction === 'up' && targetNum === 0) {
        return res.status(400).json({ error: 'La meta no puede ser cero cuando la dirección es "mayor es mejor"' });
    }
    if (direction === 'down' && currentNum === 0) {
        return res.status(400).json({ error: 'El valor actual no puede ser cero cuando la dirección es "menor es mejor"' });
    }
    if (!['up', 'down'].includes(direction)) {
        return res.status(400).json({ error: 'Dirección inválida' });
    }
    
    const updated_at = new Date().toISOString().replace('T', ' ').substring(0, 16);
    try {
        const objective = db.prepare('SELECT id, title, description, archived FROM strategy_objectives WHERE id = ?').get(objective_id);
        if (!objective) {
            return res.status(404).json({ error: 'Objetivo estratégico no encontrado' });
        }
        if (objective.archived === 'Sí') {
            return res.status(400).json({ error: 'No se pueden agregar indicadores a un objetivo archivado' });
        }

        const info = db.prepare(`INSERT INTO strategy_quality_indicators (objective_id, name, unit, target, current_value, direction, frequency, responsible, notes, updated_at, updated_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(objective_id, name.trim(), unit || '%', targetNum, currentNum, direction, frequency || 'Mensual', responsible || '', notes || '', updated_at, updated_by || null);
        const indicator = db.prepare(`
            SELECT qi.*, COALESCE(NULLIF(TRIM(so.title), ''), so.description) as objective_name
            FROM strategy_quality_indicators qi
            INNER JOIN strategy_objectives so ON qi.objective_id = so.id
            WHERE qi.id = ? AND qi.archived != ? AND so.archived != ?
        `).get(info.lastInsertRowid, 'Sí', 'Sí');
        notifyClients('Objetivos Estratégicos');
        res.status(201).json(indicator);
    } catch (err) {
        console.error('Quality Indicator Create error:', err);
        res.status(500).json({ error: 'Error al crear indicador de calidad' });
    }
});

app.put('/api/strategy/quality-indicators/:id', (req, res) => {
    const { name, unit, target, current_value, direction, frequency, responsible, notes, updated_by } = req.body;
    
    // Validation
    if (!name || !name.trim()) {
        return res.status(400).json({ error: 'El nombre del indicador es obligatorio' });
    }
    const targetNum = parseFloat(target);
    if (isNaN(targetNum) || targetNum < 0) {
        return res.status(400).json({ error: 'La meta debe ser un número positivo' });
    }
    const currentNum = parseFloat(current_value);
    if (isNaN(currentNum) || currentNum < 0) {
        return res.status(400).json({ error: 'El valor actual debe ser un número positivo' });
    }
    if (direction === 'up' && targetNum === 0) {
        return res.status(400).json({ error: 'La meta no puede ser cero cuando la dirección es "mayor es mejor"' });
    }
    if (direction === 'down' && currentNum === 0) {
        return res.status(400).json({ error: 'El valor actual no puede ser cero cuando la dirección es "menor es mejor"' });
    }
    if (!['up', 'down'].includes(direction)) {
        return res.status(400).json({ error: 'Dirección inválida' });
    }
    
    const updated_at = new Date().toISOString().replace('T', ' ').substring(0, 16);
    try {
        const existingIndicator = db.prepare('SELECT * FROM strategy_quality_indicators WHERE id = ?').get(req.params.id);
        if (!existingIndicator) {
            return res.status(404).json({ error: 'Indicador de calidad no encontrado' });
        }

        const objective = db.prepare('SELECT id, title, description, archived FROM strategy_objectives WHERE id = ?').get(existingIndicator.objective_id);
        if (!objective || objective.archived === 'Sí') {
            return res.status(400).json({ error: 'El objetivo asociado está archivado o no existe' });
        }

        db.prepare(`UPDATE strategy_quality_indicators SET name = ?, unit = ?, target = ?, current_value = ?, direction = ?, frequency = ?, responsible = ?, notes = ?, updated_at = ?, updated_by = ? WHERE id = ?`).run(name.trim(), unit || '%', targetNum, currentNum, direction, frequency || 'Mensual', responsible || '', notes || '', updated_at, updated_by || null, req.params.id);
        const indicator = db.prepare(`
            SELECT qi.*, COALESCE(NULLIF(TRIM(so.title), ''), so.description) as objective_name
            FROM strategy_quality_indicators qi
            INNER JOIN strategy_objectives so ON qi.objective_id = so.id
            WHERE qi.id = ? AND qi.archived != ? AND so.archived != ?
        `).get(req.params.id, 'Sí', 'Sí');
        notifyClients('Objetivos Estratégicos');
        res.json(indicator);
    } catch (err) {
        console.error('Quality Indicator Update error:', err);
        res.status(500).json({ error: 'Error al actualizar indicador de calidad' });
    }
});

app.delete('/api/strategy/quality-indicators/:id', (req, res) => {
    try {
        db.prepare('DELETE FROM strategy_quality_indicators WHERE id = ?').run(req.params.id);
        notifyClients('Objetivos Estratégicos');
        res.json({ message: 'Indicador de calidad eliminado' });
    } catch (err) {
        console.error('Quality Indicator Delete error:', err);
        res.status(500).json({ error: 'Error al eliminar indicador de calidad' });
    }
});

app.post('/api/strategy/quality-indicators/:id/archive', (req, res) => {
    try {
        const archived = req.body?.archived || 'Sí';
        const indicator = db.prepare('SELECT * FROM strategy_quality_indicators WHERE id = ?').get(req.params.id);
        if (!indicator) {
            return res.status(404).json({ error: 'Indicador de calidad no encontrado' });
        }

        const objective = db.prepare('SELECT id, title, description, archived FROM strategy_objectives WHERE id = ?').get(indicator.objective_id);
        if (!objective) {
            return res.status(404).json({ error: 'El objetivo asociado no existe' });
        }

        if (archived === 'No' && objective.archived === 'Sí') {
            return res.status(400).json({ error: 'No se puede recuperar un indicador si su objetivo sigue archivado' });
        }

        const updated_by = req.body?.updated_by || 'Sistema';
        db.prepare('UPDATE strategy_quality_indicators SET archived = ?, updated_by = ? WHERE id = ?').run(archived, updated_by, req.params.id);
        const updatedIndicator = db.prepare(`
            SELECT qi.*, COALESCE(NULLIF(TRIM(so.title), ''), so.description) as objective_name
            FROM strategy_quality_indicators qi
            INNER JOIN strategy_objectives so ON qi.objective_id = so.id
            WHERE qi.id = ?
        `).get(req.params.id);
        notifyClients('Objetivos Estratégicos');
        res.json({ message: archived === 'Sí' ? 'Indicador archivado' : 'Indicador recuperado', indicator: updatedIndicator });
    } catch (err) {
        console.error('Quality Indicator Archive error:', err);
        res.status(500).json({ error: 'Error al cambiar el estado del indicador de calidad' });
    }
});

// --- Risks Module Endpoints ---

app.get('/api/risks', (req, res) => {
    try {
        const risks = db.prepare('SELECT * FROM risks WHERE archived != ?').all('Sí');
        res.json(risks);
    } catch (err) {
        console.error('Risks Get error:', err);
        res.status(500).json({ error: 'Error al obtener riesgos' });
    }
});

app.get('/api/risks/next-id', (req, res) => {
    try {
        res.json({ id: getNextSequentialId({ table: 'risks', prefix: 'R', pattern: /^R(\d+)$/i }) });
    } catch (err) {
        console.error('Risk Next ID error:', err);
        res.status(500).json({ error: 'Error al generar ID de riesgo' });
    }
});

app.post('/api/risks', (req, res) => {
    const { id, risk, process_id, process, description, prob, impact, status, source } = req.body;
    const normalizedRisk = risk?.trim() || description?.trim();
    try {
        db.prepare(`INSERT INTO risks (id, risk, process_id, process, description, prob, impact, status, source) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
            id,
            normalizedRisk,
            process_id || null,
            process || null,
            description,
            prob,
            impact,
            status,
            source || null
        );
        const risk = db.prepare('SELECT * FROM risks WHERE id = ?').get(id);
        notifyClients('risks');
        res.status(201).json(risk);
    } catch (err) {
        console.error('Risk Create error:', err);
        if (err.code === 'SQLITE_CONSTRAINT_PRIMARYKEY') {
            return res.status(400).json({ error: 'El ID del riesgo ya existe' });
        }
        res.status(500).json({ error: 'Error al crear riesgo' });
    }
});

app.put('/api/risks/:id', (req, res) => {
    const { risk, process_id, process, description, prob, impact, status, source } = req.body;
    const normalizedRisk = risk?.trim() || description?.trim();
    try {
        db.prepare(`UPDATE risks SET risk = ?, process_id = ?, process = ?, description = ?, prob = ?, impact = ?, status = ?, source = ? WHERE id = ?`).run(
            normalizedRisk,
            process_id || null,
            process || null,
            description,
            prob,
            impact,
            status,
            source || null,
            req.params.id
        );
        const risk = db.prepare('SELECT * FROM risks WHERE id = ?').get(req.params.id);
        notifyClients('risks');
        res.json(risk);
    } catch (err) {
        console.error('Risk Update error:', err);
        res.status(500).json({ error: 'Error al actualizar riesgo' });
    }
});

app.delete('/api/risks/:id', (req, res) => {
    try {
        db.prepare('DELETE FROM risks WHERE id = ?').run(req.params.id);
        notifyClients('risks');
        res.json({ message: 'Riesgo eliminado' });
    } catch (err) {
        console.error('Risk Delete error:', err);
        res.status(500).json({ error: 'Error al eliminar riesgo' });
    }
});

// Archive a risk (marks as archived instead of deleting)
app.post('/api/risks/:id/archive', (req, res) => {
    try {
        const archived = req.body?.archived || 'Sí';
        db.prepare('UPDATE risks SET archived = ? WHERE id = ?').run(archived, req.params.id);
        const risk = db.prepare('SELECT * FROM risks WHERE id = ?').get(req.params.id);
        notifyClients('risks');
        res.json({ message: 'Riesgo archivado', risk });
    } catch (err) {
        console.error('Risk Archive error:', err);
        res.status(500).json({ error: 'Error al archivar riesgo' });
    }
});

// Archive a user (marks as archived instead of deleting)
app.post('/api/users/:id/archive', requireAdmin, (req, res) => {
    try {
        if (Number(req.authUser?.id) === Number(req.params.id)) {
            return res.status(400).json({ error: 'No puede archivar su propia cuenta de administrador' });
        }
        const archived = req.body?.archived || 'Sí';
        db.prepare('UPDATE users SET archived = ? WHERE id = ?').run(archived, req.params.id);
        const user = db.prepare('SELECT id, name, email, role, type, status, initials, archived FROM users WHERE id = ?').get(req.params.id);
        notifyClients('users');
        res.json({ message: 'Usuario archivado', user });
    } catch (err) {
        console.error('User Archive error:', err);
        res.status(500).json({ error: 'Error al archivar usuario' });
    }
});

// Archive a strategy objective (marks as archived instead of deleting)
app.post('/api/strategy/objectives/:id/archive', (req, res) => {
    try {
        const archived = req.body?.archived || 'Sí';
        const objective = db.prepare('SELECT * FROM strategy_objectives WHERE id = ?').get(req.params.id);
        if (!objective) {
            return res.status(404).json({ error: 'Objetivo estratégico no encontrado' });
        }

        const archiveObjectiveTransaction = db.transaction(() => {
            db.prepare('UPDATE strategy_objectives SET archived = ? WHERE id = ?').run(archived, req.params.id);
            db.prepare('UPDATE strategy_quality_indicators SET archived = ? WHERE objective_id = ?').run(archived, req.params.id);
        });

        archiveObjectiveTransaction();

        const archivedObjective = db.prepare('SELECT * FROM strategy_objectives WHERE id = ?').get(req.params.id);
        const archivedIndicators = db.prepare('SELECT id, objective_id, archived FROM strategy_quality_indicators WHERE objective_id = ?').all(req.params.id);
        notifyClients('Objetivos Estratégicos');
        res.json({ message: 'Objetivo estratégico archivado', objective: archivedObjective, indicators: archivedIndicators });
    } catch (err) {
        console.error('Strategy Objective Archive error:', err);
        res.status(500).json({ error: 'Error al archivar objetivo estratégico' });
    }
});

// Archive a document (marks as archived instead of deleting)
app.post('/api/docs/:id/archive', (req, res) => {
    try {
        const archived = req.body?.archived || 'Sí';
        db.prepare('UPDATE documents SET archived = ? WHERE id = ?').run(archived, req.params.id);
        const document = db.prepare('SELECT * FROM documents WHERE id = ?').get(req.params.id);
        notifyClients('Documentos');
        res.json({ message: 'Documento archivado', document });
    } catch (err) {
        console.error('Document Archive error:', err);
        res.status(500).json({ error: 'Error al archivar documento' });
    }
});

// Archive a document folder (marks as archived instead of deleting)
app.post('/api/docs/folders/:id/archive', (req, res) => {
    try {
        const archived = req.body?.archived || 'Sí';
        db.prepare('UPDATE doc_folders SET archived = ? WHERE id = ?').run(archived, req.params.id);
        const folder = db.prepare('SELECT * FROM doc_folders WHERE id = ?').get(req.params.id);
        notifyClients('Documentos');
        res.json({ message: 'Carpeta archivada', folder });
    } catch (err) {
        console.error('Folder Archive error:', err);
        res.status(500).json({ error: 'Error al archivar carpeta' });
    }
});

// --- Archived Records Endpoints ---

// Get archived strategy objectives
app.get('/api/strategy/objectives/archived', (req, res) => {
    try {
        const objectives = db.prepare('SELECT * FROM strategy_objectives WHERE archived = ?').all('Sí');
        // Attach quality indicators
        const withIndicators = objectives.map(obj => {
            const indicators = db.prepare('SELECT * FROM strategy_quality_indicators WHERE objective_id = ? AND archived = ?').all(obj.id, 'Sí');
            return { ...obj, qualityIndicators: indicators };
        });
        res.json(withIndicators);
    } catch (err) {
        console.error('Get Archived Objectives error:', err);
        res.status(500).json({ error: 'Error al obtener objetivos archivados' });
    }
});

app.get('/api/strategy/quality-indicators/archived', (req, res) => {
    try {
        const indicators = db.prepare(`
            SELECT qi.*, COALESCE(NULLIF(TRIM(so.title), ''), so.description) as objective_name, so.archived as objective_archived
            FROM strategy_quality_indicators qi
            LEFT JOIN strategy_objectives so ON qi.objective_id = so.id
            WHERE qi.archived = ?
            ORDER BY qi.objective_id, qi.id
        `).all('Sí');
        res.json(indicators);
    } catch (err) {
        console.error('Get Archived Quality Indicators error:', err);
        res.status(500).json({ error: 'Error al obtener indicadores archivados' });
    }
});

app.get('/api/risks/archived', (req, res) => {
    try {
        const risks = db.prepare('SELECT * FROM risks WHERE archived = ? ORDER BY id').all('Sí');
        res.json(risks);
    } catch (err) {
        console.error('Get Archived Risks error:', err);
        res.status(500).json({ error: 'Error al obtener riesgos archivados' });
    }
});

app.get('/api/processes/archived', (req, res) => {
    try {
        const processes = db.prepare('SELECT * FROM processes WHERE archived = ? ORDER BY id').all('Sí');
        const parsedProcesses = processes.map(p => ({
            ...p,
            entries: JSON.parse(p.entries || '[]'),
            controls: JSON.parse(p.controls || '[]'),
            outputs: JSON.parse(p.outputs || '[]'),
            indicators: JSON.parse(p.indicators || '[]')
        }));
        res.json(parsedProcesses);
    } catch (err) {
        console.error('Get Archived Processes error:', err);
        res.status(500).json({ error: 'Error al obtener procesos archivados' });
    }
});

app.get('/api/improvements/archived', (req, res) => {
    try {
        const improvements = db.prepare('SELECT * FROM improvements WHERE archived = ? ORDER BY date DESC').all('Sí');
        res.json(improvements);
    } catch (err) {
        console.error('Get Archived Improvements error:', err);
        res.status(500).json({ error: 'Error al obtener planes de mejora archivados' });
    }
});

app.get('/api/users/archived', requireAdmin, (req, res) => {
    try {
        const users = db.prepare('SELECT id, name, email, role, type, status, initials, archived, created_at FROM users WHERE archived = ? ORDER BY created_at DESC').all('Sí');
        res.json(users);
    } catch (err) {
        console.error('Get Archived Users error:', err);
        res.status(500).json({ error: 'Error al obtener usuarios archivados' });
    }
});

app.get('/api/docs/archived', (req, res) => {
    try {
        const docs = db.prepare('SELECT * FROM documents WHERE archived = ? ORDER BY updated_at DESC, id DESC').all('Sí');
        res.json(docs);
    } catch (err) {
        console.error('Get Archived Documents error:', err);
        res.status(500).json({ error: 'Error al obtener documentos archivados' });
    }
});

app.get('/api/docs/folders/archived', (req, res) => {
    try {
        const folders = db.prepare('SELECT * FROM doc_folders WHERE archived = ? ORDER BY name').all('Sí');
        res.json(folders);
    } catch (err) {
        console.error('Get Archived Folders error:', err);
        res.status(500).json({ error: 'Error al obtener carpetas archivadas' });
    }
});

// Get archived trainings
app.get('/api/trainings/archived', (req, res) => {
    try {
        const trainings = db.prepare('SELECT * FROM trainings WHERE archived = ? ORDER BY date DESC').all('Sí');
        res.json(trainings);
    } catch (err) {
        console.error('Get Archived Trainings error:', err);
        res.status(500).json({ error: 'Error al obtener formaciones archivadas' });
    }
});

// --- Processes Module Endpoints ---

app.get('/api/process-categories', (req, res) => {
    try {
        const categories = db.prepare('SELECT * FROM process_categories').all();
        res.json(categories);
    } catch (err) {
        res.status(500).json({ error: 'Error al obtener categorías de procesos' });
    }
});

app.get('/api/processes', (req, res) => {
    try {
        const processes = db.prepare('SELECT * FROM processes WHERE archived != ?').all('Sí');
        // Parse JSON strings back to arrays
        const parsedProcesses = processes.map(p => ({
            ...p,
            entries: JSON.parse(p.entries || '[]'),
            controls: JSON.parse(p.controls || '[]'),
            outputs: JSON.parse(p.outputs || '[]'),
            indicators: JSON.parse(p.indicators || '[]')
        }));
        res.json(parsedProcesses);
    } catch (err) {
        console.error('Processes Get error:', err);
        res.status(500).json({ error: 'Error al obtener procesos' });
    }
});

app.get('/api/processes/next-id', (req, res) => {
    const categoryId = req.query.category_id;
    if (!categoryId) {
        return res.status(400).json({ error: 'La categoría del proceso es requerida' });
    }

    try {
        res.json({ id: getNextProcessId(categoryId) });
    } catch (err) {
        console.error('Process Next ID error:', err);
        res.status(500).json({ error: 'Error al generar código de proceso' });
    }
});

app.post('/api/processes', (req, res) => {
    const { id, category_id, name, description, scope, entries, controls, outputs, responsible, indicators } = req.body;
    try {
        db.prepare(`INSERT INTO processes (id, category_id, name, description, scope, entries, controls, outputs, responsible, indicators, version) 
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
            id, category_id, name, description || null, scope || null,
            JSON.stringify(entries || []),
            JSON.stringify(controls || []),
            JSON.stringify(outputs || []),
            responsible || null,
            JSON.stringify(indicators || []),
            '1.0'
        );
        const process = db.prepare('SELECT * FROM processes WHERE id = ?').get(id);
        notifyClients('processes');
        res.status(201).json({
            ...process,
            entries: JSON.parse(process.entries),
            controls: JSON.parse(process.controls),
            outputs: JSON.parse(process.outputs),
            indicators: JSON.parse(process.indicators)
        });
    } catch (err) {
        console.error('Process Create error:', err);
        if (err.code === 'SQLITE_CONSTRAINT_PRIMARYKEY') {
            return res.status(400).json({ error: 'El código del proceso ya existe, incluso si el proceso está archivado' });
        }
        res.status(500).json({ error: 'Error al crear proceso' });
    }
});

app.put('/api/processes/:id', (req, res) => {
    const { category_id, name, description, scope, entries, controls, outputs, responsible, indicators } = req.body;
    try {
        const oldProc = db.prepare('SELECT * FROM processes WHERE id = ?').get(req.params.id);
        if (!oldProc) return res.status(404).json({ error: 'Process not found' });

        let changedFields = 0;
        if (oldProc.name !== name) changedFields++;
        if ((oldProc.description || '') !== (description || '')) changedFields++;
        if ((oldProc.scope || '') !== (scope || '')) changedFields++;
        if (oldProc.responsible !== responsible) changedFields++;
        if (oldProc.entries !== JSON.stringify(entries || [])) changedFields++;
        if (oldProc.controls !== JSON.stringify(controls || [])) changedFields++;
        if (oldProc.outputs !== JSON.stringify(outputs || [])) changedFields++;
        if (oldProc.indicators !== JSON.stringify(indicators || [])) changedFields++;
        
        let currentVersion = oldProc.version || '1.0';
        let [major, minor] = currentVersion.split('.').map(Number);
        
        if (changedFields >= 2) {
            major += 1;
            minor = 0;
        } else if (changedFields === 1) {
            minor += 1;
        }
        
        const newVersion = `${major}.${minor}`;

        db.prepare(`UPDATE processes SET category_id = ?, name = ?, description = ?, scope = ?, entries = ?, controls = ?, outputs = ?, responsible = ?, indicators = ?, version = ? WHERE id = ?`).run(
            category_id, name, description || null, scope || null,
            JSON.stringify(entries || []),
            JSON.stringify(controls || []),
            JSON.stringify(outputs || []),
            responsible,
            JSON.stringify(indicators || []),
            newVersion,
            req.params.id
        );
        const process = db.prepare('SELECT * FROM processes WHERE id = ?').get(req.params.id);
        notifyClients('processes');
        res.json({
            ...process,
            entries: JSON.parse(process.entries),
            controls: JSON.parse(process.controls),
            outputs: JSON.parse(process.outputs),
            indicators: JSON.parse(process.indicators)
        });
    } catch (err) {
        console.error('Process Update error:', err);
        res.status(500).json({ error: 'Error al actualizar proceso' });
    }
});

app.delete('/api/processes/:id', (req, res) => {
    try {
        db.prepare('DELETE FROM processes WHERE id = ?').run(req.params.id);
        notifyClients('processes');
        res.json({ message: 'Proceso eliminado' });
    } catch (err) {
        console.error('Process Delete error:', err);
        res.status(500).json({ error: 'Error al eliminar proceso' });
    }
});

// Archive a process (marks as archived instead of deleting)
app.post('/api/processes/:id/archive', (req, res) => {
    try {
        const archived = req.body?.archived || 'Sí';
        db.prepare('UPDATE processes SET archived = ? WHERE id = ?').run(archived, req.params.id);
        const process = db.prepare('SELECT * FROM processes WHERE id = ?').get(req.params.id);
        notifyClients('processes');
        res.json({ message: 'Proceso archivado', process });
    } catch (err) {
        console.error('Process Archive error:', err);
        res.status(500).json({ error: 'Error al archivar proceso' });
    }
});

// --- Improvement Module Endpoints ---

app.get('/api/improvements', (req, res) => {
    try {
        const improvements = db.prepare('SELECT * FROM improvements WHERE archived != ?').all('Sí');
        res.json(improvements);
    } catch (err) {
        console.error('Improvements Get error:', err);
        res.status(500).json({ error: 'Error al obtener acciones de mejora' });
    }
});

app.get('/api/improvements/next-id', (req, res) => {
    const type = req.query.type === 'proactive' ? 'proactive' : 'corrective';
    const year = new Date().getFullYear();
    const codePrefix = `${type === 'corrective' ? 'AC' : 'PM'}-${year}-`;
    try {
        res.json({
            id: getNextSequentialId({
                table: 'improvements',
                prefix: codePrefix,
                pattern: new RegExp(`^${codePrefix}(\\d+)$`, 'i'),
                pad: 3
            })
        });
    } catch (err) {
        console.error('Improvement Next ID error:', err);
        res.status(500).json({ error: 'Error al generar ID de acción de mejora' });
    }
});

app.post('/api/improvements', (req, res) => {
    const { id, type, source, description, priority, status, date, owner, problem, risk_id, ishikawa_id } = req.body;
    try {
        db.prepare(`INSERT INTO improvements (id, type, source, description, priority, status, date, owner, problem, risk_id, ishikawa_id) 
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(id, type, source, description, priority, status, date, owner, problem || null, risk_id || null, ishikawa_id || null);
        const improvement = db.prepare('SELECT * FROM improvements WHERE id = ?').get(id);
        notifyClients('improvements');
        res.status(201).json(improvement);
    } catch (err) {
        console.error('Improvement Create error:', err);
        if (err.code === 'SQLITE_CONSTRAINT_PRIMARYKEY') {
            return res.status(400).json({ error: 'El ID de la acción ya existe' });
        }
        res.status(500).json({ error: 'Error al crear acción de mejora' });
    }
});

app.put('/api/improvements/:id', (req, res) => {
    const { type, source, description, priority, status, date, owner, problem, risk_id, ishikawa_id } = req.body;
    try {
        db.prepare(`UPDATE improvements SET type = ?, source = ?, description = ?, priority = ?, status = ?, date = ?, owner = ?, problem = ?, risk_id = ?, ishikawa_id = ? WHERE id = ?`).run(
            type, source, description, priority, status, date, owner, problem || null, risk_id || null, ishikawa_id || null, req.params.id
        );
        const improvement = db.prepare('SELECT * FROM improvements WHERE id = ?').get(req.params.id);
        notifyClients('improvements');
        res.json(improvement);
    } catch (err) {
        console.error('Improvement Update error:', err);
        res.status(500).json({ error: 'Error al actualizar acción de mejora' });
    }
});

app.delete('/api/improvements/:id', (req, res) => {
    try {
        db.prepare('DELETE FROM improvements WHERE id = ?').run(req.params.id);
        notifyClients('improvements');
        res.json({ message: 'Acción de mejora eliminada' });
    } catch (err) {
        console.error('Improvement Delete error:', err);
        res.status(500).json({ error: 'Error al eliminar acción de mejora' });
    }
});

// Archive an improvement (marks as archived instead of deleting)
app.post('/api/improvements/:id/archive', (req, res) => {
    try {
        const archived = req.body?.archived || 'Sí';
        db.prepare('UPDATE improvements SET archived = ? WHERE id = ?').run(archived, req.params.id);
        const improvement = db.prepare('SELECT * FROM improvements WHERE id = ?').get(req.params.id);
        notifyClients('improvements');
        res.json({ message: 'Acción de mejora archivada', improvement });
    } catch (err) {
        console.error('Improvement Archive error:', err);
        res.status(500).json({ error: 'Error al archivar acción de mejora' });
    }
});

// --- Ishikawa Endpoints ---

app.get('/api/ishikawas', (req, res) => {
    try {
        const ishikawas = db.prepare('SELECT * FROM ishikawas WHERE archived != ?').all('Sí');
        res.json(ishikawas);
    } catch (err) {
        console.error('Ishikawa Get error:', err);
        res.status(500).json({ error: 'Error al obtener análisis Ishikawa' });
    }
});

app.get('/api/ishikawas/next-id', (req, res) => {
    const year = new Date().getFullYear();
    const codePrefix = `ISH-${year}-`;
    try {
        res.json({
            id: getNextSequentialId({
                table: 'ishikawas',
                prefix: codePrefix,
                pattern: new RegExp(`^${codePrefix}(\\d+)$`, 'i'),
                pad: 3
            })
        });
    } catch (err) {
        console.error('Ishikawa Next ID error:', err);
        res.status(500).json({ error: 'Error al generar ID de problema identificado' });
    }
});

app.post('/api/ishikawas', (req, res) => {
    const { id, problem, causes, date, owner, source } = req.body;
    try {
        db.prepare(`INSERT INTO ishikawas (id, problem, causes, date, owner, source) VALUES (?, ?, ?, ?, ?, ?)`).run(id, problem, JSON.stringify(causes), date, owner, source || null);
        const ishikawa = db.prepare('SELECT * FROM ishikawas WHERE id = ?').get(id);
        notifyClients('improvements');
        res.status(201).json(ishikawa);
    } catch (err) {
        console.error('Ishikawa Create error:', err);
        if (err.code === 'SQLITE_CONSTRAINT_PRIMARYKEY') {
            return res.status(400).json({ error: 'El ID del problema identificado ya existe' });
        }
        res.status(500).json({ error: 'Error al crear análisis Ishikawa' });
    }
});

app.put('/api/ishikawas/:id', (req, res) => {
    const { problem, causes, date, owner, source } = req.body;
    try {
        db.prepare(`UPDATE ishikawas SET problem = ?, causes = ?, date = ?, owner = ?, source = ? WHERE id = ?`).run(problem, JSON.stringify(causes), date, owner, source || null, req.params.id);
        const ishikawa = db.prepare('SELECT * FROM ishikawas WHERE id = ?').get(req.params.id);
        notifyClients('improvements');
        res.json(ishikawa);
    } catch (err) {
        console.error('Ishikawa Update error:', err);
        res.status(500).json({ error: 'Error al actualizar análisis Ishikawa' });
    }
});

app.delete('/api/ishikawas/:id', (req, res) => {
    try {
        db.prepare('UPDATE ishikawas SET archived = ? WHERE id = ?').run('Sí', req.params.id);
        notifyClients('improvements');
        res.json({ message: 'Ishikawa archivado' });
    } catch (err) {
        console.error('Ishikawa Delete error:', err);
        res.status(500).json({ error: 'Error al eliminar Ishikawa' });
    }
});

// --- Documents Module Endpoints ---

app.get('/api/doc-folders', (req, res) => {
    try {
        const folders = db.prepare('SELECT * FROM doc_folders WHERE archived != ?').all('Sí');
        res.json(folders);
    } catch (err) {
        res.status(500).json({ error: 'Error al obtener carpetas' });
    }
});

app.post('/api/doc-folders', (req, res) => {
    const { name } = req.body;
    try {
        const info = db.prepare('INSERT INTO doc_folders (name) VALUES (?)').run(name);
        const folder = db.prepare('SELECT * FROM doc_folders WHERE id = ?').get(info.lastInsertRowid);
        notifyClients('Documentos');
        res.status(201).json(folder);
    } catch (err) {
        console.error('Folder Create error:', err);
        if (err.code === 'SQLITE_CONSTRAINT_UNIQUE') {
            return res.status(400).json({ error: 'La carpeta ya existe' });
        }
        res.status(500).json({ error: 'Error al crear carpeta' });
    }
});

app.get('/api/docs', (req, res) => {
    try {
        const docs = db.prepare('SELECT * FROM documents WHERE archived != ?').all('Sí');
        res.json(docs);
    } catch (err) {
        console.error('Docs Get error:', err);
        res.status(500).json({ error: 'Error al obtener documentos' });
    }
});

app.post('/api/docs', (req, res) => {
    const { name, folder, type, size, date, status, drive_url, updated_by } = req.body || {};
    const updated_at = new Date().toISOString().replace('T', ' ').substring(0, 16);
    const safeDriveUrl = sanitizeExternalUrl(drive_url);
    try {
        const info = db.prepare(`INSERT INTO documents (name, folder, type, size, date, status, drive_url, updated_by, updated_at) 
                                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
            name, folder, type, size || '', date, status || 'Vigente', safeDriveUrl, updated_by || req.authUser?.name || null, updated_at
        );
        const doc = db.prepare('SELECT * FROM documents WHERE id = ?').get(info.lastInsertRowid);
        notifyClients('Documentos');
        res.status(201).json(doc);
    } catch (err) {
        console.error('Doc Create error:', err);
        res.status(500).json({ error: 'Error al crear documento' });
    }
});

app.put('/api/docs/:id', (req, res) => {
    const { name, folder, type, size, date, status, drive_url, updated_by } = req.body || {};
    const updated_at = new Date().toISOString().replace('T', ' ').substring(0, 16);
    const safeDriveUrl = sanitizeExternalUrl(drive_url);
    try {
        db.prepare(`UPDATE documents SET name = ?, folder = ?, type = ?, size = ?, date = ?, status = ?, drive_url = ?, updated_by = ?, updated_at = ? WHERE id = ?`).run(
            name, folder, type, size || '', date, status, safeDriveUrl, updated_by || req.authUser?.name || null, updated_at, req.params.id
        );
        const doc = db.prepare('SELECT * FROM documents WHERE id = ?').get(req.params.id);
        notifyClients('Documentos');
        res.json(doc);
    } catch (err) {
        console.error('Doc Update error:', err);
        res.status(500).json({ error: 'Error al actualizar documento' });
    }
});

app.delete('/api/docs/:id', (req, res) => {
    try {
        db.prepare('DELETE FROM documents WHERE id = ?').run(req.params.id);
        notifyClients('Documentos');
        res.json({ message: 'Documento eliminado' });
    } catch (err) {
        console.error('Doc Delete error:', err);
        res.status(500).json({ error: 'Error al eliminar documento' });
    }
});

// --- Training Module Endpoints ---

app.get('/api/trainings', (req, res) => {
    try {
        const trainings = db.prepare('SELECT * FROM trainings WHERE archived != ? ORDER BY date DESC').all('Sí');
        res.json(trainings);
    } catch (err) {
        console.error('Trainings Get error:', err);
        res.status(500).json({ error: 'Error al obtener formaciones' });
    }
});

app.post('/api/trainings', (req, res) => {
    const { title, date, hours, facilitator, location, status, description } = req.body;
    try {
        const stmt = db.prepare(`
            INSERT INTO trainings (title, date, hours, facilitator, location, status, description)
            VALUES (?, ?, ?, ?, ?, ?, ?)
        `);
        const info = stmt.run(title, date, hours || 0, facilitator || null, location || null, status || 'Planificada', description || null);
        const newTraining = db.prepare('SELECT * FROM trainings WHERE id = ?').get(info.lastInsertRowid);
        notifyClients('trainings');
        res.status(201).json(newTraining);
    } catch (err) {
        console.error('Training Create error:', err);
        res.status(500).json({ error: 'Error al crear formación' });
    }
});

app.put('/api/trainings/:id', (req, res) => {
    const { title, date, hours, facilitator, location, status, description } = req.body;
    try {
        db.prepare(`
            UPDATE trainings SET title = ?, date = ?, hours = ?, facilitator = ?, location = ?, status = ?, description = ?
            WHERE id = ?
        `).run(title, date, hours || 0, facilitator, location, status, description, req.params.id);
        const updated = db.prepare('SELECT * FROM trainings WHERE id = ?').get(req.params.id);
        notifyClients('trainings');
        res.json(updated);
    } catch (err) {
        console.error('Training Update error:', err);
        res.status(500).json({ error: 'Error al actualizar formación' });
    }
});

app.delete('/api/trainings/:id', (req, res) => {
    try {
        db.prepare('DELETE FROM trainings WHERE id = ?').run(req.params.id);
        notifyClients('trainings');
        res.json({ message: 'Formación eliminada' });
    } catch (err) {
        res.status(500).json({ error: 'Error al eliminar formación' });
    }
});

// Archive a training (marks as archived instead of deleting)
app.post('/api/trainings/:id/archive', (req, res) => {
    try {
        const archived = req.body?.archived || 'Sí';
        db.prepare('UPDATE trainings SET archived = ? WHERE id = ?').run(archived, req.params.id);
        const training = db.prepare('SELECT * FROM trainings WHERE id = ?').get(req.params.id);
        notifyClients('trainings');
        res.json({ message: 'Formación archivada', training });
    } catch (err) {
        console.error('Training Archive error:', err);
        res.status(500).json({ error: 'Error al archivar formación' });
    }
});

// Participants Management
app.get('/api/trainings/:id/participants', (req, res) => {
    try {
        const participants = db.prepare(`
            SELECT u.id, u.name, u.email, u.role, tp.attendance
            FROM training_participants tp
            JOIN users u ON tp.user_id = u.id
            WHERE tp.training_id = ?
        `).all(req.params.id);
        res.json(participants);
    } catch (err) {
        res.status(500).json({ error: 'Error al obtener participantes' });
    }
});

app.post('/api/trainings/:id/participants', (req, res) => {
    const { user_id, attendance } = req.body;
    try {
        db.prepare(`
            INSERT INTO training_participants (training_id, user_id, attendance)
            VALUES (?, ?, ?)
            ON CONFLICT(training_id, user_id) DO UPDATE SET attendance = excluded.attendance
        `).run(req.params.id, user_id, attendance || 'Pendiente');
        notifyClients('trainings');
        res.status(201).json({ message: 'Participante registrado' });
    } catch (err) {
        console.error('Add participant error:', err);
        res.status(500).json({ error: 'Error al registrar participante' });
    }
});

app.delete('/api/trainings/:id/participants/:userId', (req, res) => {
    try {
        db.prepare('DELETE FROM training_participants WHERE training_id = ? AND user_id = ?')
          .run(req.params.id, req.params.userId);
        notifyClients('trainings');
        res.json({ message: 'Participante removido' });
    } catch (err) {
        res.status(500).json({ error: 'Error al remover participante' });
    }
});

// Personnel training stats
app.get('/api/personnel/training-stats', (req, res) => {
    try {
        const stats = db.prepare(`
            SELECT u.id, u.name, u.role, u.type,
                   COUNT(tp.training_id) as total_courses,
                   SUM(CASE WHEN tp.attendance = 'Asistió' THEN t.hours ELSE 0 END) as total_hours
            FROM users u
            LEFT JOIN training_participants tp ON u.id = tp.user_id
            LEFT JOIN trainings t ON tp.training_id = t.id
            WHERE u.archived != 'Sí'
            GROUP BY u.id
            ORDER BY total_hours DESC
        `).all();
        res.json(stats);
    } catch (err) {
        console.error('Personnel stats error:', err);
        res.status(500).json({ error: 'Error al obtener estadísticas de personal' });
    }
});

// Personnel detailed training history
app.get('/api/personnel/:id/history', (req, res) => {
    try {
        const history = db.prepare(`
            SELECT t.id, t.title, t.date, t.hours, tp.attendance
            FROM trainings t
            JOIN training_participants tp ON t.id = tp.training_id
            WHERE tp.user_id = ?
            ORDER BY t.date DESC
        `).all(req.params.id);
        res.json(history);
    } catch (err) {
        res.status(500).json({ error: 'Error al obtener historial' });
    }
});

// --- Audit & Surveys Module Endpoints ---

app.get('/api/audit-surveys', (req, res) => {
    try {
        const items = db.prepare(`
            SELECT asu.*, doc.name as doc_name, doc.drive_url as doc_drive_url, ss.name as stakeholder_name
            FROM audit_surveys asu
            LEFT JOIN documents doc ON asu.doc_id = doc.id
            LEFT JOIN strategy_stakeholders ss ON asu.stakeholder_id = ss.id
            ORDER BY asu.date ASC
        `).all();
        res.json(items);
    } catch (err) {
        console.error('AuditSurveys Get error:', err);
        res.status(500).json({ error: 'Error al obtener auditorías y encuestas' });
    }
});

app.post('/api/audit-surveys', (req, res) => {
    const { type, title, date, responsible, doc_id, result_url, status, stakeholder_id } = req.body || {};
    const safeResultUrl = sanitizeExternalUrl(result_url);
    try {
        const stmt = db.prepare(`
            INSERT INTO audit_surveys (type, title, date, responsible, doc_id, result_url, status, stakeholder_id)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `);
        const info = stmt.run(type, title, date, responsible, doc_id || null, safeResultUrl, status || 'Pendiente', stakeholder_id || null);
        
        const newItem = db.prepare(`
            SELECT asu.*, doc.name as doc_name, doc.drive_url as doc_drive_url, ss.name as stakeholder_name
            FROM audit_surveys asu
            LEFT JOIN documents doc ON asu.doc_id = doc.id
            LEFT JOIN strategy_stakeholders ss ON asu.stakeholder_id = ss.id
            WHERE asu.id = ?
        `).get(info.lastInsertRowid);
        
        notifyClients('audit-surveys');
        res.status(201).json(newItem);
    } catch (err) {
        console.error('AuditSurveys Create error:', err);
        res.status(500).json({ error: 'Error al crear registro' });
    }
});

app.put('/api/audit-surveys/:id', (req, res) => {
    const { title, date, responsible, doc_id, result_url, status, stakeholder_id } = req.body || {};
    const safeResultUrl = sanitizeExternalUrl(result_url);
    try {
        db.prepare(`
            UPDATE audit_surveys 
            SET title = ?, date = ?, responsible = ?, doc_id = ?, result_url = ?, status = ?, stakeholder_id = ?
            WHERE id = ?
        `).run(title, date, responsible, doc_id || null, safeResultUrl, status, stakeholder_id || null, req.params.id);
        
        const item = db.prepare(`
            SELECT asu.*, doc.name as doc_name, doc.drive_url as doc_drive_url, ss.name as stakeholder_name
            FROM audit_surveys asu
            LEFT JOIN documents doc ON asu.doc_id = doc.id
            LEFT JOIN strategy_stakeholders ss ON asu.stakeholder_id = ss.id
            WHERE asu.id = ?
        `).get(req.params.id);
        
        notifyClients('audit-surveys');
        res.json(item);
    } catch (err) {
        console.error('AuditSurveys Update error:', err);
        res.status(500).json({ error: 'Error al actualizar registro' });
    }
});

app.delete('/api/audit-surveys/:id', (req, res) => {
    try {
        db.prepare('DELETE FROM audit_surveys WHERE id = ?').run(req.params.id);
        notifyClients('audit-surveys');
        res.json({ message: 'Registro eliminado' });
    } catch (err) {
        console.error('AuditSurveys Delete error:', err);
        res.status(500).json({ error: 'Error al eliminar registro' });
    }
});

// --- Settings Module Endpoints ---

app.get('/api/settings', (req, res) => {
    try {
        const settings = db.prepare('SELECT * FROM settings WHERE id = 1').get() || {};
        const { ngrok_token: storedToken, ...safeSettings } = settings;
        if (safeSettings.levels) {
            safeSettings.levels = JSON.parse(safeSettings.levels);
        }
        safeSettings.has_ngrok_token = Boolean((process.env.NGROK_AUTHTOKEN || storedToken || '').trim());
        res.json(safeSettings);
    } catch (err) {
        console.error('Settings Get error:', err);
        res.status(500).json({ error: 'Error al obtener configuración' });
    }
});

app.put('/api/settings', requireAdmin, (req, res) => {
    const {
        name, address, phone, email, website, type, levels, rnc, director, studentsCount, staffCount,
        legal_provisions, service_catalog, teachersCount, adminCount, supportCount, qms_scope,
        process_map_image, organigram_image, regional, district, prevYear, promoted, reproved,
        dropout, history, maleInitial, femaleInitial, malePrimary, femalePrimary,
        maleSecondary, femaleSecondary, ngrok_token, clear_ngrok_token
    } = req.body || {};

    try {
        const existing = db.prepare('SELECT ngrok_token FROM settings WHERE id = 1').get() || {};
        let nextNgrokToken = existing.ngrok_token || null;
        if (clear_ngrok_token === true) {
            nextNgrokToken = null;
        } else if (typeof ngrok_token === 'string' && ngrok_token.trim() !== '') {
            nextNgrokToken = ngrok_token.trim();
        }

        db.prepare(`INSERT OR REPLACE INTO settings (
            id, name, address, phone, email, website, type, levels, rnc, director,
            studentsCount, staffCount, legal_provisions, service_catalog, teachersCount,
            adminCount, supportCount, qms_scope, process_map_image, organigram_image,
            regional, district, prevYear, promoted, reproved, dropout, history,
            maleInitial, femaleInitial, malePrimary, femalePrimary, maleSecondary, femaleSecondary, ngrok_token
        ) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
            name, address, phone, email, website, type, JSON.stringify(levels || []), rnc, director,
            studentsCount, staffCount, legal_provisions, service_catalog, teachersCount,
            adminCount, supportCount, qms_scope, process_map_image, organigram_image,
            regional, district, prevYear, promoted, reproved, dropout, history,
            maleInitial, femaleInitial, malePrimary, femalePrimary, maleSecondary, femaleSecondary, nextNgrokToken
        );
        notifyClients('settings');
        res.json({
            message: 'Configuración actualizada',
            has_ngrok_token: Boolean((process.env.NGROK_AUTHTOKEN || nextNgrokToken || '').trim())
        });
    } catch (err) {
        console.error('Settings Update error:', err);
        res.status(500).json({ error: 'Error al actualizar configuración' });
    }
});

// --- Ngrok Endpoints (admin only) ---
app.get('/api/ngrok/status', requireAdmin, async (req, res) => {
    res.json({ isRunning: isNgrokRunning, url: currentNgrokUrl });
});

let isStartingNgrok = false;

app.post('/api/ngrok/start', requireAdmin, async (req, res) => {
    if (isStartingNgrok) {
        return res.status(429).json({ error: 'Ngrok ya se está iniciando, por favor espere.' });
    }
    isStartingNgrok = true;
    try {
        if (!isNgrokRunning) {
            const settings = db.prepare('SELECT ngrok_token FROM settings WHERE id = 1').get() || {};
            const authToken = (process.env.NGROK_AUTHTOKEN || settings.ngrok_token || '').trim();

            if (!authToken) {
                isStartingNgrok = false;
                return res.status(400).json({ error: 'Token de Ngrok requerido. Configúrelo en NGROK_AUTHTOKEN o en el panel de acceso antes de iniciarlo.' });
            }

            const options = {
                addr: PORT,
                host_header: 'localhost:' + PORT,
                authtoken: authToken
            };

            try {
                await ngrok.disconnect();
                await ngrok.kill();
            } catch (cleanupErr) {
                console.error('Ngrok cleanup error:', cleanupErr.message);
            }

            try {
                currentNgrokUrl = await ngrok.connect(options);
                isNgrokRunning = true;
            } catch (ngrokErr) {
                console.error('Ngrok binary error:', ngrokErr.message || 'unknown error');

                const apiStr = ngrokErr.body;
                const isAlreadyExists = (ngrokErr.message && ngrokErr.message.includes('already exists')) ||
                    (typeof apiStr === 'string' && apiStr.includes('already exists')) ||
                    ngrokErr.error_code === 102 ||
                    (ngrokErr.body && typeof ngrokErr.body === 'object' && ngrokErr.body.error_code === 102);

                if (isAlreadyExists) {
                    try {
                        const api = ngrok.getApi();
                        if (api) {
                            const tunnelsResponse = await api.listTunnels();
                            const tunnelsList = tunnelsResponse.tunnels || [];
                            if (tunnelsList.length > 0) {
                                currentNgrokUrl = tunnelsList[0].public_url;
                                isNgrokRunning = true;
                                isStartingNgrok = false;
                                return res.json({ isRunning: isNgrokRunning, url: currentNgrokUrl });
                            }
                        }
                    } catch (e) {
                        console.error('Failed to get existing tunnels:', e.message);
                    }
                }

                let errMsg = 'Error al iniciar el túnel de Ngrok.';
                if (ngrokErr.message && (ngrokErr.message.includes('socket hang up') || ngrokErr.message.includes('ERR_NGROK_'))) {
                    errMsg = 'El token proporcionado podría ser inválido o hubo un error de conexión inicial con ngrok.';
                } else if (typeof apiStr === 'string' && apiStr.includes('details')) {
                    try {
                        const parsedBody = JSON.parse(apiStr);
                        if (parsedBody.details && parsedBody.details.err) {
                            errMsg = parsedBody.details.err;
                        }
                    } catch {
                        // ignore JSON parse errors
                    }
                }

                isStartingNgrok = false;
                return res.status(500).json({ error: 'Error al iniciar ngrok', details: errMsg });
            }
        }
        isStartingNgrok = false;
        res.json({ isRunning: isNgrokRunning, url: currentNgrokUrl });
    } catch (err) {
        console.error('Ngrok Start error:', err.message);
        isStartingNgrok = false;
        res.status(500).json({ error: 'Error interno al iniciar ngrok' });
    }
});

app.post('/api/ngrok/stop', requireAdmin, async (req, res) => {
    try {
        if (isNgrokRunning) {
            await ngrok.disconnect();
            currentNgrokUrl = null;
            isNgrokRunning = false;
        }
        res.json({ isRunning: isNgrokRunning, url: currentNgrokUrl });
    } catch (err) {
        console.error('Ngrok Stop error:', err.message);
        res.status(500).json({ error: 'Error al detener ngrok' });
    }
});

// --- Backup & Restore Endpoints ---

const handleBackupDownload = (req, res) => {
    try {
        const format = req.query.format || 'sqlite';

        if (format === 'json') {
            const snapshot = createJsonBackupSnapshot({
                reason: 'manual_backup',
                requestedBy: req.authUser?.name || 'Sistema'
            });

            insertAuditLog(
                req.authUser?.name || 'Sistema',
                req.authUser?.role || 'n/a',
                'Configuración',
                'Respaldo',
                `Copia de seguridad JSON generada y guardada en servidor como ${snapshot.filename}`
            );

            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.setHeader('Content-Disposition', `attachment; filename="${snapshot.filename}"`);
            res.send(snapshot.serialized);
        } else {
            const dbPath = getDbPath();
            const filename = `qms_educativo_backup_${new Date().toISOString().split('T')[0]}.sqlite`;

            insertAuditLog(
                req.authUser?.name || 'Sistema',
                req.authUser?.role || 'n/a',
                'Configuración',
                'Respaldo',
                `Copia de seguridad SQLite descargada como ${filename}`
            );

            res.download(dbPath, filename);
        }
    } catch (err) {
        console.error('Backup error:', err);
        res.status(500).json({ error: 'Error al generar copia de seguridad' });
    }
};

app.get('/api/backup', authenticateToken, requireAdmin, handleBackupDownload);
app.post('/api/backup', authenticateToken, requireAdmin, handleBackupDownload);

app.post('/api/restore', authenticateToken, requireAdmin, express.raw({ type: 'application/octet-stream', limit: '100mb' }), (req, res) => {
    try {
        if (!req.body || req.body.length === 0) {
            return res.status(400).json({ error: 'Data de archivo inválida o vacía.' });
        }

        const preRestoreSnapshot = createJsonBackupSnapshot({
            reason: 'pre_restore',
            requestedBy: req.authUser?.name || 'Sistema'
        });

        // Auto-detect format based on file content
        let format = 'sqlite'; // default
        try {
            const content = req.body.toString('utf8').trim();
            // Check if it starts with '{' (JSON format)
            if (content.startsWith('{')) {
                JSON.parse(content); // Validate it's valid JSON
                format = 'json';
            }
        } catch (e) {
            // If JSON parsing fails, assume it's SQLite binary format
            format = 'sqlite';
        }

        // Restore database based on detected format
        if (format === 'json') {
            // Restore from JSON
            let jsonData;
            try {
                const jsonString = req.body.toString('utf8');
                jsonData = JSON.parse(jsonString);
            } catch (parseErr) {
                return res.status(400).json({ error: 'Archivo JSON inválido o corrupto.' });
            }

            try {
                // Import data from JSON (this clears and reimports all data)
                importDatabaseFromJSON(jsonData);
                console.log('Database restored successfully from JSON backup.');
                insertAuditLog(
                    req.authUser?.name || 'Sistema',
                    req.authUser?.role || 'n/a',
                    'Configuración',
                    'Restauración',
                    `Base de datos restaurada desde JSON. Respaldo automático previo guardado como ${preRestoreSnapshot.filename}`,
                    false
                );
                
                // Notify all connected clients to refresh their data
                notifyClients('All');
                notifyClients('logs');
                
                // Send single response
                return res.json({ 
                    success: true,
                    message: 'Restauración exitosa desde JSON. Los datos han sido actualizados.',
                    format: 'json',
                    preRestoreBackup: preRestoreSnapshot.filename
                });
            } catch (importErr) {
                console.error('JSON import error:', importErr);
                return res.status(500).json({ error: 'Error al importar datos: ' + importErr.message });
            }

        } else {
            // Original SQLite restore — validate SQLite magic header before overwriting live DB
            const sqliteMagic = Buffer.from('SQLite format 3\0', 'utf8');
            if (req.body.length < 16 || !req.body.subarray(0, 16).equals(sqliteMagic)) {
                return res.status(400).json({ error: 'El archivo cargado no es una base de datos SQLite válida ni un respaldo JSON válido.' });
            }

            const dbPath = getDbPath();

            try {
                db.close();
            } catch (e) {
                console.warn('DB close warning: ', e);
            }

            try {
                fs.writeFileSync(dbPath, req.body);
                console.log('Database restored successfully via SQLite backup.');

                // Reload the database connection
                const newDb = new Database(dbPath);
                newDb.pragma('journal_mode = WAL');
                newDb.pragma('foreign_keys = ON');
                setDb(newDb);
                insertAuditLog(
                    req.authUser?.name || 'Sistema',
                    req.authUser?.role || 'n/a',
                    'Configuración',
                    'Restauración',
                    `Base de datos restaurada desde SQLite. Respaldo automático previo guardado como ${preRestoreSnapshot.filename}`,
                    false
                );

                // Notify all connected clients to refresh their data
                notifyClients('All');
                notifyClients('logs');

                // Send single response
                return res.json({
                    success: true,
                    message: 'Restauración exitosa desde SQLite. Los datos han sido actualizados.',
                    format: 'sqlite',
                    preRestoreBackup: preRestoreSnapshot.filename
                });
            } catch (writeErr) {
                console.error('SQLite write error:', writeErr);
                return res.status(500).json({ error: 'Error al escribir el archivo SQLite.' });
            }
        }

    } catch (err) {
        console.error('Restore error:', err);
        res.status(500).json({ error: 'Error crítico al restaurar la base de datos.' });
    }
});


async function startServer() {
    if (process.env.NODE_ENV !== "production") {
        const { createServer: createViteServer } = await import('vite');
        const vite = await createViteServer({
            server: { middlewareMode: true },
            appType: "spa",
        });
        app.use(vite.middlewares);
    } else {
        // Catch-all route for SPA navigation (Express 5 compatible)
        app.use(express.static(distPath));
        app.use((req, res, next) => {
            if (req.url.startsWith('/api')) {
                return res.status(404).json({ error: 'Endpoint no encontrado' });
            }
            const indexPath = path.join(distPath, 'index.html');
            if (fs.existsSync(indexPath)) {
                res.sendFile(indexPath);
            } else {
                res.status(404).send('Frontend not found. Please run build.');
            }
        });
    }

    const server = httpServer.listen(PORT, Object.keys(process.env).includes('AI_STUDIO') ? undefined : HOST, () => {
        console.log(`Backend server running on port ${PORT}`);
        if (process.send) {
            process.send('server-ready');
        }
    });

    // For graceful shutdown in Electron
    process.on('SIGTERM', () => {
        console.log('[SERVER] Recibida señal SIGTERM, cerrando...');
        server.close(() => {
            process.exit(0);
        });
    });
}
startServer();

process.on('uncaughtException', (err) => {
    console.error(`[SERVER] Error fatal no capturado: ${err.message}`);
    console.error(err.stack);
    process.exit(1);
});
