const fs = require("fs");
const path = require("path");
const {
    readJSON,
    writeJSON,
    appendAuditLog,
    hashPassword
} = require("../services/store.service");

const UPLOAD_DIR = path.join(__dirname, "..", "uploads");
const VALID_ROLES = ["student", "content_manager", "partner_manager", "super_admin"];

function slugifyBrand(str) {
    const clean = String(str || "")
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/đ/g, "d")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "");
    return clean || "partner";
}

function sanitizePrefix(prefix, fallbackSource) {
    const raw = String(prefix || fallbackSource || "AILA")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/đ/gi, "D")
        .replace(/[^a-zA-Z0-9]/g, "")
        .toUpperCase()
        .slice(0, 6);
    return raw || "VCHR";
}

function listUploadFiles() {
    if (!fs.existsSync(UPLOAD_DIR)) return [];
    return fs
        .readdirSync(UPLOAD_DIR)
        .filter((f) => !f.startsWith("."))
        .map((fileName) => {
            const fullPath = path.join(UPLOAD_DIR, fileName);
            const stat = fs.statSync(fullPath);
            return {
                fileName,
                size: stat.size,
                ext: path.extname(fileName).replace(".", "").toLowerCase(),
                modifiedAt: stat.mtime.toISOString()
            };
        })
        .sort((a, b) => new Date(b.modifiedAt) - new Date(a.modifiedAt));
}

// 1. TỔNG QUAN ĐIỀU HÀNH (EXECUTIVE OVERVIEW)
function getOverview(_req, res) {
    const users = readJSON("users");
    const campaigns = readJSON("campaigns");
    const logs = readJSON("auditLogs");
    const config = readJSON("config");
    const files = listUploadFiles();

    const activeUsers = users.filter((u) => (u.status || "active") === "active").length;
    const suspendedUsers = users.filter((u) => u.status === "suspended").length;
    const staffCount = users.filter((u) => u.role && u.role !== "student").length;

    let totalCodes = 0;
    let availableCodes = 0;
    let claimedCodes = 0;
    campaigns.forEach((c) => {
        (c.codes || []).forEach((item) => {
            totalCodes++;
            if (item.status === "available") availableCodes++;
            else claimedCodes++;
        });
    });

    res.json({
        success: true,
        overview: {
            totalUsers: users.length,
            activeUsers,
            suspendedUsers,
            staffCount,
            totalDocuments: files.length,
            totalStorageBytes: files.reduce((s, f) => s + f.size, 0),
            totalCampaigns: campaigns.length,
            activeCampaigns: campaigns.filter((c) => c.status === "active").length,
            totalCodes,
            availableCodes,
            claimedCodes,
            aiModel: config.aiModel,
            maintenanceMode: Boolean(config.maintenanceMode),
            recentLogs: logs.slice(0, 8)
        }
    });
}

// 2. QUẢN TRỊ NHÂN SỰ & NGƯỜI DÙNG (USERS & RBAC)
function getUsers(_req, res) {
    const users = readJSON("users").map((u) => ({
        id: u.id,
        fullName: u.fullName,
        email: u.email,
        role: u.role || "student",
        status: u.status || "active",
        coins: Number(u.coins || 0),
        streak: Number(u.streak || 0),
        createdAt: u.createdAt
    }));
    res.json({ success: true, users });
}

function createUserByAdmin(req, res) {
    const { fullName, email, password, role = "student" } = req.body || {};
    if (!fullName || !email || !password) {
        return res.status(400).json({ success: false, message: "Thiếu thông tin tài khoản." });
    }
    if (!VALID_ROLES.includes(role)) {
        return res.status(400).json({ success: false, message: "Vai trò không hợp lệ." });
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const users = readJSON("users");
    if (users.some((u) => u.email === normalizedEmail)) {
        return res.status(409).json({ success: false, message: "Email đã tồn tại." });
    }

    const created = {
        id: "u-" + Date.now(),
        fullName: String(fullName).trim(),
        email: normalizedEmail,
        passwordHash: hashPassword(password),
        role,
        status: "active",
        coins: 120,
        streak: 0,
        createdAt: new Date().toISOString()
    };

    users.unshift(created);
    writeJSON("users", users);

    appendAuditLog({
        actorEmail: req.user.email,
        actorRole: req.user.role,
        action: "CREATE_USER",
        target: normalizedEmail,
        detail: `Cấp tài khoản mới với vai trò ${role}`
    });

    res.status(201).json({ success: true, message: "Đã tạo tài khoản thành công." });
}

function updateUser(req, res) {
    const { id } = req.params;
    const { role, status, coinsDelta, reason } = req.body || {};

    const users = readJSON("users");
    const idx = users.findIndex((u) => u.id === id);
    if (idx === -1) {
        return res.status(404).json({ success: false, message: "Không tìm thấy người dùng." });
    }

    const target = users[idx];
    if (target.id === req.user.id && (status === "suspended" || (role && role !== "super_admin"))) {
        return res.status(400).json({
            success: false,
            message: "Không thể tự khóa hoặc tự hạ quyền tài khoản Super Admin đang đăng nhập."
        });
    }

    const changes = [];
    if (role && VALID_ROLES.includes(role) && role !== target.role) {
        changes.push(`Vai trò: ${target.role || "student"} → ${role}`);
        target.role = role;
    }

    if (status && ["active", "suspended"].includes(status) && status !== target.status) {
        changes.push(`Trạng thái: ${target.status || "active"} → ${status}`);
        target.status = status;
        if (status === "suspended") {
            const sessions = readJSON("sessions").filter((s) => s.userId !== target.id);
            writeJSON("sessions", sessions);
        }
    }

    if (typeof coinsDelta === "number" && !Number.isNaN(coinsDelta) && coinsDelta !== 0) {
        target.coins = Math.max(0, Number(target.coins || 0) + coinsDelta);
        changes.push(`EduCoins: ${coinsDelta > 0 ? "+" : ""}${coinsDelta} (${reason || "Điều chỉnh nội bộ"})`);
    }

    writeJSON("users", users);

    if (changes.length > 0) {
        appendAuditLog({
            actorEmail: req.user.email,
            actorRole: req.user.role,
            action: "UPDATE_USER",
            target: target.email,
            detail: changes.join(" | ")
        });
    }

    res.json({ success: true, message: "Đã cập nhật tài khoản." });
}

// 3. QUẢN TRỊ ĐỐI TÁC & KHO VOUCHER B2B2C
function getCampaigns(_req, res) {
    const campaigns = readJSON("campaigns");
    res.json({ success: true, campaigns });
}

function createCampaign(req, res) {
    const {
        brand = "",
        brandName = "",
        icon = "🎁",
        title,
        desc = "",
        cost = 100,
        minStreak = 1,
        validDays = 30,
        rawCodes = ""
    } = req.body || {};

    const cleanBrandName = String(brandName || "").trim();
    if (!cleanBrandName) {
        return res.status(400).json({ success: false, message: "Vui lòng chọn hoặc nhập tên đối tác / loại voucher." });
    }
    if (!title || !String(title).trim()) {
        return res.status(400).json({ success: false, message: "Vui lòng nhập tên chiến dịch ưu đãi." });
    }

    const cleanBrandSlug =
        brand && String(brand).trim().toLowerCase() !== "custom"
            ? slugifyBrand(brand)
            : slugifyBrand(cleanBrandName);

    const uniqueCodes = [];
    const seen = new Set();
    String(rawCodes)
        .split(/[\n,;]+/)
        .map((s) => s.trim().toUpperCase())
        .filter(Boolean)
        .forEach((code) => {
            if (!seen.has(code)) {
                seen.add(code);
                uniqueCodes.push({ code, status: "available", claimedBy: null, claimedAt: null });
            }
        });

    const campaign = {
        id: "cmp-" + Date.now(),
        brand: cleanBrandSlug,
        brandName: cleanBrandName,
        icon: String(icon || "").trim() || "🎁",
        title: String(title).trim(),
        desc: String(desc).trim(),
        cost: Math.max(10, Number(cost) || 100),
        minStreak: Math.max(0, Number(minStreak) || 0),
        validDays: Math.min(365, Math.max(1, Number(validDays) || 30)),
        status: "active",
        codes: uniqueCodes,
        createdAt: new Date().toISOString()
    };

    const campaigns = readJSON("campaigns");
    campaigns.unshift(campaign);
    writeJSON("campaigns", campaigns);

    appendAuditLog({
        actorEmail: req.user.email,
        actorRole: req.user.role,
        action: "CREATE_CAMPAIGN",
        target: `${campaign.brandName} - ${campaign.title}`,
        detail: `Tạo chiến dịch (${campaign.cost} Coins, HSD ${campaign.validDays} ngày, ${uniqueCodes.length} mã nạp sẵn)`
    });

    res.status(201).json({ success: true, message: "Đã tạo chiến dịch ưu đãi.", campaign });
}

function importVoucherCodes(req, res) {
    const { id } = req.params;
    const { rawCodes = "", autoGenerateCount = 0, prefix = "" } = req.body || {};

    const campaigns = readJSON("campaigns");
    const cmp = campaigns.find((c) => c.id === id);
    if (!cmp) {
        return res.status(404).json({ success: false, message: "Không tìm thấy chiến dịch." });
    }

    const existingSet = new Set((cmp.codes || []).map((x) => x.code));
    const added = [];

    String(rawCodes)
        .split(/[\n,;]+/)
        .map((s) => s.trim().toUpperCase())
        .filter(Boolean)
        .forEach((code) => {
            if (!existingSet.has(code)) {
                existingSet.add(code);
                added.push({ code, status: "available", claimedBy: null, claimedAt: null });
            }
        });

    const genCount = Math.min(50, Math.max(0, Number(autoGenerateCount) || 0));
    const safePrefix = sanitizePrefix(prefix, cmp.brand || cmp.brandName);
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

    for (let i = 0; i < genCount; i++) {
        let p1 = "";
        let p2 = "";
        for (let j = 0; j < 4; j++) {
            p1 += chars[Math.floor(Math.random() * chars.length)];
            p2 += chars[Math.floor(Math.random() * chars.length)];
        }
        const code = `${safePrefix}-${p1}-${p2}`;
        if (!existingSet.has(code)) {
            existingSet.add(code);
            added.push({ code, status: "available", claimedBy: null, claimedAt: null });
        }
    }

    cmp.codes = [...added, ...(cmp.codes || [])];
    writeJSON("campaigns", campaigns);

    appendAuditLog({
        actorEmail: req.user.email,
        actorRole: req.user.role,
        action: "IMPORT_VOUCHERS",
        target: `${cmp.brandName} - ${cmp.title}`,
        detail: `Nạp thêm ${added.length} mã voucher mới`
    });

    res.json({ success: true, message: `Đã nạp thành công ${added.length} mã voucher.`, addedCount: added.length });
}

function toggleCampaignStatus(req, res) {
    const { id } = req.params;
    const campaigns = readJSON("campaigns");
    const cmp = campaigns.find((c) => c.id === id);
    if (!cmp) {
        return res.status(404).json({ success: false, message: "Không tìm thấy chiến dịch." });
    }

    cmp.status = cmp.status === "active" ? "paused" : "active";
    writeJSON("campaigns", campaigns);

    appendAuditLog({
        actorEmail: req.user.email,
        actorRole: req.user.role,
        action: "TOGGLE_CAMPAIGN",
        target: `${cmp.brandName} - ${cmp.title}`,
        detail: `Đổi trạng thái sang ${cmp.status}`
    });

    res.json({ success: true, status: cmp.status });
}

function deleteCampaign(req, res) {
    const { id } = req.params;
    const campaigns = readJSON("campaigns");
    const idx = campaigns.findIndex((c) => c.id === id);
    if (idx === -1) {
        return res.status(404).json({ success: false, message: "Không tìm thấy chiến dịch." });
    }

    const [removed] = campaigns.splice(idx, 1);
    writeJSON("campaigns", campaigns);

    appendAuditLog({
        actorEmail: req.user.email,
        actorRole: req.user.role,
        action: "DELETE_CAMPAIGN",
        target: `${removed.brandName} - ${removed.title}`,
        detail: `Đã xóa chiến dịch (${(removed.codes || []).length} mã trong kho)`
    });

    res.json({ success: true, message: "Đã xóa chiến dịch thành công." });
}

// 3B. API CÔNG KHAI ĐỒNG BỘ SANG TRANG ĐỔI THƯỞNG (rewards.html)
function getPublicCampaigns(_req, res) {
    const campaigns = readJSON("campaigns")
        .filter((c) => c.status === "active")
        .map((c) => {
            const codes = Array.isArray(c.codes) ? c.codes : [];
            const availableCount = codes.filter((x) => x.status === "available").length;
            return {
                id: c.id,
                brand: c.brand,
                brandName: c.brandName,
                icon: c.icon || "🎁",
                title: c.title,
                desc: c.desc || "",
                cost: Number(c.cost || 100),
                minStreak: Number(c.minStreak || 0),
                validDays: Number(c.validDays || 30),
                availableCount,
                totalCount: codes.length
            };
        });

    res.json({ success: true, campaigns });
}

function redeemCampaignCode(req, res) {
    const { id } = req.params;
    const { claimedBy = "student" } = req.body || {};

    const campaigns = readJSON("campaigns");
    const cmp = campaigns.find((c) => c.id === id);
    if (!cmp || cmp.status !== "active") {
        return res.status(404).json({ success: false, message: "Chiến dịch không tồn tại hoặc đã tạm dừng." });
    }

    const codes = Array.isArray(cmp.codes) ? cmp.codes : [];
    const slot = codes.find((x) => x.status === "available");
    if (!slot) {
        return res.status(409).json({ success: false, message: "Chiến dịch này đã hết mã khả dụng." });
    }

    slot.status = "claimed";
    slot.claimedBy = String(claimedBy || "student").trim().slice(0, 120);
    slot.claimedAt = new Date().toISOString();

    writeJSON("campaigns", campaigns);

    const remainingCount = codes.filter((x) => x.status === "available").length;

    appendAuditLog({
        actorEmail: slot.claimedBy,
        actorRole: "student",
        action: "REDEEM_VOUCHER",
        target: `${cmp.brandName} - ${cmp.title}`,
        detail: `Đổi thành công mã ${slot.code} (còn ${remainingCount}/${codes.length})`
    });

    res.json({
        success: true,
        code: slot.code,
        remainingCount,
        validDays: Number(cmp.validDays || 30)
    });
}

// 4. QUẢN TRỊ HỌC LIỆU TRÊN SERVER
function getServerDocuments(_req, res) {
    res.json({ success: true, documents: listUploadFiles() });
}

function deleteServerDocument(req, res) {
    const fileName = path.basename(req.params.fileName || "");
    const targetPath = path.join(UPLOAD_DIR, fileName);

    if (!fs.existsSync(targetPath)) {
        return res.status(404).json({ success: false, message: "Không tìm thấy tệp trên máy chủ." });
    }

    fs.unlinkSync(targetPath);

    appendAuditLog({
        actorEmail: req.user.email,
        actorRole: req.user.role,
        action: "DELETE_DOCUMENT",
        target: fileName,
        detail: "Xóa tài liệu khỏi bộ nhớ máy chủ"
    });

    res.json({ success: true, message: "Đã xóa tài liệu khỏi máy chủ." });
}

// 5. CẤU HÌNH HỆ THỐNG & AI
function getSystemConfig(_req, res) {
    res.json({ success: true, config: readJSON("config") });
}

function updateSystemConfig(req, res) {
    const current = readJSON("config");
    const body = req.body || {};

    const updated = {
        ...current,
        aiModel: body.aiModel || current.aiModel,
        supportedThreshold: Math.min(95, Math.max(50, Number(body.supportedThreshold) || current.supportedThreshold)),
        partialThreshold: Math.min(69, Math.max(15, Number(body.partialThreshold) || current.partialThreshold)),
        dailyCoinCap: Math.min(1000, Math.max(50, Number(body.dailyCoinCap) || current.dailyCoinCap)),
        maxUploadMB: Math.min(50, Math.max(1, Number(body.maxUploadMB) || current.maxUploadMB)),
        openKnowledgeEnabled: typeof body.openKnowledgeEnabled === "boolean" ? body.openKnowledgeEnabled : current.openKnowledgeEnabled,
        maintenanceMode: typeof body.maintenanceMode === "boolean" ? body.maintenanceMode : current.maintenanceMode,
        updatedAt: new Date().toISOString()
    };

    writeJSON("config", updated);

    appendAuditLog({
        actorEmail: req.user.email,
        actorRole: req.user.role,
        action: "UPDATE_CONFIG",
        target: "system_config",
        detail: `Model: ${updated.aiModel} | Ngưỡng kiểm chứng: ${updated.supportedThreshold}%/${updated.partialThreshold}% | Trần điểm: ${updated.dailyCoinCap}`
    });

    res.json({ success: true, message: "Đã lưu cấu hình hệ thống.", config: updated });
}

// 6. NHẬT KÝ KIỂM TOÁN (AUDIT LOGS)
function getAuditLogs(_req, res) {
    res.json({ success: true, logs: readJSON("auditLogs") });
}

module.exports = {
    getOverview,
    getUsers,
    createUserByAdmin,
    updateUser,
    getCampaigns,
    createCampaign,
    importVoucherCodes,
    toggleCampaignStatus,
    deleteCampaign,
    getPublicCampaigns,
    redeemCampaignCode,
    getServerDocuments,
    deleteServerDocument,
    getSystemConfig,
    updateSystemConfig,
    getAuditLogs
};