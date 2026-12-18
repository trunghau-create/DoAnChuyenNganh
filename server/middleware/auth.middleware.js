const { readJSON } = require("../services/store.service");

function authenticate(req, res, next) {
    const header = req.headers.authorization || "";
    const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";

    if (!token) {
        return res.status(401).json({
            success: false,
            message: "Vui lòng đăng nhập để tiếp tục."
        });
    }

    const sessions = readJSON("sessions");
    const session = sessions.find((s) => s.token === token);
    if (!session) {
        return res.status(401).json({
            success: false,
            message: "Phiên đăng nhập không hợp lệ hoặc đã hết hạn."
        });
    }

    const users = readJSON("users");
    const user = users.find((u) => u.id === session.userId);
    if (!user) {
        return res.status(401).json({
            success: false,
            message: "Tài khoản không tồn tại."
        });
    }

    if (user.status === "suspended") {
        return res.status(403).json({
            success: false,
            message: "Tài khoản đã bị tạm khóa bởi Quản trị viên."
        });
    }

    req.user = {
        id: user.id,
        fullName: user.fullName,
        email: user.email,
        role: user.role || "student",
        status: user.status || "active"
    };
    req.token = token;
    next();
}

function requireRoles(...allowedRoles) {
    return function (req, res, next) {
        if (!req.user) {
            return res.status(401).json({ success: false, message: "Chưa xác thực." });
        }
        if (!allowedRoles.includes(req.user.role)) {
            return res.status(403).json({
                success: false,
                message: `Vai trò "${req.user.role}" không có quyền thực hiện thao tác này.`
            });
        }
        next();
    };
}

module.exports = {
    authenticate,
    requireRoles
};