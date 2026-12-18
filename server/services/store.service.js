const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const DATA_DIR = path.join(__dirname, "..", "data");

const FILES = {
    users: path.join(DATA_DIR, "users.json"),
    sessions: path.join(DATA_DIR, "sessions.json"),
    campaigns: path.join(DATA_DIR, "campaigns.json"),
    auditLogs: path.join(DATA_DIR, "audit_logs.json"),
    config: path.join(DATA_DIR, "system_config.json")
};

function hashPassword(password, salt) {
    const useSalt = salt || crypto.randomBytes(16).toString("hex");
    const derived = crypto.scryptSync(password, useSalt, 64).toString("hex");
    return `${useSalt}:${derived}`;
}

function verifyPassword(password, storedHash) {
    const [salt, key] = String(storedHash).split(":");
    if (!salt || !key) return false;
    const derived = crypto.scryptSync(password, salt, 64).toString("hex");
    return crypto.timingSafeEqual(Buffer.from(key, "hex"), Buffer.from(derived, "hex"));
}

const DEFAULT_CONFIG = {
    aiModel: process.env.GEMINI_MODEL || "gemini-3.8-flash",
    supportedThreshold: 70,
    partialThreshold: 40,
    dailyCoinCap: 200,
    maxUploadMB: 10,
    openKnowledgeEnabled: true,
    maintenanceMode: false,
    updatedAt: new Date().toISOString()
};

const DEFAULT_CAMPAIGNS = [
    {
        id: "cmp-hl-20k",
        brand: "highlands",
        brandName: "Highlands Coffee",
        icon: "☕",
        title: "Giảm 20.000đ đơn từ 45.000đ",
        desc: "Áp dụng cho tất cả thức uống Trà & Freeze tại cửa hàng toàn quốc.",
        cost: 100,
        minStreak: 1,
        validDays: 30,
        status: "active",
        codes: [
            { code: "HL20-A8K2-9M4P", status: "available", claimedBy: null, claimedAt: null },
            { code: "HL20-B4N7-2Q8R", status: "available", claimedBy: null, claimedAt: null },
            { code: "HL20-C9X1-5T3V", status: "available", claimedBy: null, claimedAt: null }
        ],
        createdAt: new Date().toISOString()
    },
    {
        id: "cmp-sp-30k",
        brand: "shopee",
        brandName: "Shopee",
        icon: "🛍️",
        title: "Voucher giảm 30.000đ đơn từ 99.000đ",
        desc: "Áp dụng ngành hàng Sách, Văn phòng phẩm và Phụ kiện công nghệ.",
        cost: 150,
        minStreak: 3,
        validDays: 30,
        status: "active",
        codes: [
            { code: "SP30-E5W9-7K2L", status: "available", claimedBy: null, claimedAt: null },
            { code: "SP30-F3Z6-4P8M", status: "available", claimedBy: null, claimedAt: null }
        ],
        createdAt: new Date().toISOString()
    },
    {
        id: "cmp-fhs-25k",
        brand: "fahasa",
        brandName: "Fahasa",
        icon: "📖",
        title: "Giảm 25.000đ mua giáo trình & sách",
        desc: "Áp dụng trực tuyến tại Fahasa.com và hệ thống nhà sách Fahasa.",
        cost: 120,
        minStreak: 2,
        validDays: 45,
        status: "active",
        codes: [
            { code: "FHS25-H7D4-3N9W", status: "available", claimedBy: null, claimedAt: null },
            { code: "FHS25-J2R8-6Y1B", status: "available", claimedBy: null, claimedAt: null }
        ],
        createdAt: new Date().toISOString()
    }
];

function ensureInitialized() {
    if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
    }

    if (!fs.existsSync(FILES.users)) {
        const defaultAdmin = [
            {
                id: "u-admin-01",
                fullName: "Quản trị viên Hệ thống",
                email: "admin@ailearning.vn",
                passwordHash: hashPassword("Admin@2026"),
                role: "super_admin",
                status: "active",
                coins: 999,
                streak: 14,
                createdAt: new Date().toISOString()
            }
        ];
        fs.writeFileSync(FILES.users, JSON.stringify(defaultAdmin, null, 2), "utf8");
    } else {
        const existing = JSON.parse(fs.readFileSync(FILES.users, "utf8"));
        const hasAdmin = existing.some((u) => u.role === "super_admin");
        if (!hasAdmin) {
            existing.unshift({
                id: "u-admin-01",
                fullName: "Quản trị viên Hệ thống",
                email: "admin@ailearning.vn",
                passwordHash: hashPassword("Admin@2026"),
                role: "super_admin",
                status: "active",
                coins: 999,
                streak: 14,
                createdAt: new Date().toISOString()
            });
            fs.writeFileSync(FILES.users, JSON.stringify(existing, null, 2), "utf8");
        }
    }

    if (!fs.existsSync(FILES.sessions)) fs.writeFileSync(FILES.sessions, "[]", "utf8");
    if (!fs.existsSync(FILES.campaigns)) fs.writeFileSync(FILES.campaigns, JSON.stringify(DEFAULT_CAMPAIGNS, null, 2), "utf8");
    if (!fs.existsSync(FILES.auditLogs)) fs.writeFileSync(FILES.auditLogs, "[]", "utf8");

    if (!fs.existsSync(FILES.config)) {
        fs.writeFileSync(FILES.config, JSON.stringify(DEFAULT_CONFIG, null, 2), "utf8");
    } else {
        // Tự động nâng cấp nếu file cũ đang lưu model gemini-2.5-flash đã ngừng hỗ trợ
        const cfg = JSON.parse(fs.readFileSync(FILES.config, "utf8"));
        if (!cfg.aiModel || cfg.aiModel === "gemini-2.5-flash") {
            cfg.aiModel = DEFAULT_CONFIG.aiModel;
            cfg.updatedAt = new Date().toISOString();
            fs.writeFileSync(FILES.config, JSON.stringify(cfg, null, 2), "utf8");
        }
    }
}

function readJSON(key) {
    ensureInitialized();
    return JSON.parse(fs.readFileSync(FILES[key], "utf8"));
}

function writeJSON(key, data) {
    ensureInitialized();
    fs.writeFileSync(FILES[key], JSON.stringify(data, null, 2), "utf8");
}

function appendAuditLog({ actorEmail, actorRole, action, target, detail }) {
    const logs = readJSON("auditLogs");
    logs.unshift({
        id: "log-" + Date.now() + "-" + Math.floor(Math.random() * 1000),
        timestamp: new Date().toISOString(),
        actorEmail: actorEmail || "system",
        actorRole: actorRole || "system",
        action,
        target: target || "-",
        detail: detail || ""
    });
    writeJSON("auditLogs", logs.slice(0, 300));
}

module.exports = {
    hashPassword,
    verifyPassword,
    readJSON,
    writeJSON,
    appendAuditLog,
    ensureInitialized
};