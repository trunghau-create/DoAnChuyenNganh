const crypto = require("crypto");
const {
    hashPassword,
    verifyPassword,
    readJSON,
    writeJSON,
    appendAuditLog
} = require("../services/store.service");

function register(req, res) {
    const { fullName, email, password } = req.body || {};

    if (!fullName || !email || !password) {
        return res.status(400).json({ success: false, message: "Vui lòng nhập đầy đủ thông tin." });
    }
    if (String(password).length < 8) {
        return res.status(400).json({ success: false, message: "Mật khẩu phải có ít nhất 8 ký tự." });
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const users = readJSON("users");
    if (users.some((u) => u.email === normalizedEmail)) {
        return res.status(409).json({ success: false, message: "Email đã được đăng ký." });
    }

    const newUser = {
        id: "u-" + Date.now(),
        fullName: String(fullName).trim(),
        email: normalizedEmail,
        passwordHash: hashPassword(password),
        role: "student",
        status: "active",
        coins: 120,
        streak: 1,
        createdAt: new Date().toISOString()
    };

    users.push(newUser);
    writeJSON("users", users);

    res.status(201).json({
        success: true,
        message: "Đăng ký thành công!",
        user: {
            id: newUser.id,
            fullName: newUser.fullName,
            email: newUser.email,
            role: newUser.role,
            status: newUser.status
        }
    });
}

function login(req, res) {
    const { email, password } = req.body || {};
    if (!email || !password) {
        return res.status(400).json({ success: false, message: "Vui lòng nhập email và mật khẩu." });
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const users = readJSON("users");
    const user = users.find((u) => u.email === normalizedEmail);

    if (!user || !verifyPassword(password, user.passwordHash)) {
        return res.status(401).json({ success: false, message: "Email hoặc mật khẩu không chính xác." });
    }

    if (user.status === "suspended") {
        return res.status(403).json({
            success: false,
            message: "Tài khoản đang bị tạm khóa. Vui lòng liên hệ Quản trị viên."
        });
    }

    const token = crypto.randomBytes(24).toString("hex");
    const sessions = readJSON("sessions");
    sessions.push({
        token,
        userId: user.id,
        createdAt: new Date().toISOString()
    });
    writeJSON("sessions", sessions.slice(-200));

    if (user.role && user.role !== "student") {
        appendAuditLog({
            actorEmail: user.email,
            actorRole: user.role,
            action: "ADMIN_LOGIN",
            target: user.email,
            detail: "Đăng nhập cổng quản trị"
        });
    }

    res.json({
        success: true,
        message: "Đăng nhập thành công!",
        token,
        user: {
            id: user.id,
            fullName: user.fullName,
            email: user.email,
            role: user.role || "student",
            status: user.status || "active"
        }
    });
}

function me(req, res) {
    res.json({ success: true, user: req.user });
}

function logout(req, res) {
    const sessions = readJSON("sessions").filter((s) => s.token !== req.token);
    writeJSON("sessions", sessions);
    res.json({ success: true, message: "Đã đăng xuất." });
}

module.exports = { register, login, me, logout };