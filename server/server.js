require("dotenv").config();
const path = require("path");
const express = require("express");
const cors = require("cors");

const { ensureInitialized } = require("./services/store.service");
const { apiKeysCount, DEFAULT_MODEL } = require("./config/ai");
const { getPublicCampaigns, redeemCampaignCode } = require("./controllers/admin.controller");
const authRoutes = require("./routes/auth.routes");
const documentRoutes = require("./routes/document.routes");
const chatRoutes = require("./routes/chat.routes");
const quizRoutes = require("./routes/quiz.routes");
const adminRoutes = require("./routes/admin.routes");
const errorMiddleware = require("./middleware/error.middleware");

ensureInitialized();

const app = express();
const PORT = process.env.PORT || 3000;
const ROOT_DIR = path.join(__dirname, "..");

app.use(cors());
app.use(express.json({ limit: "15mb" }));

// Chặn truy cập trực tiếp vào mã nguồn backend, file .env và node_modules
app.use((req, res, next) => {
    const reqPath = req.path.toLowerCase();
    if (
        reqPath.startsWith("/server") ||
        reqPath.startsWith("/node_modules") ||
        reqPath.includes("/.") ||
        reqPath.endsWith(".exe") ||
        reqPath.endsWith(".bat")
    ) {
        return res.status(403).json({
            success: false,
            message: "Không có quyền truy cập tài nguyên này."
        });
    }
    next();
});

// Phục vụ trực tiếp giao diện Frontend (index.html, documents.html, css/, js/...)
app.use(express.static(ROOT_DIR));

app.get("/api/health", (_req, res) => {
    res.json({
        success: true,
        message: "AI Learning Assistant Enterprise Backend đang hoạt động!",
        apiKeysLoaded: apiKeysCount,
        defaultModel: DEFAULT_MODEL
    });
});

// Đồng bộ kho Voucher từ Admin sang trang Đổi thưởng (rewards.html)
app.get("/api/campaigns", getPublicCampaigns);
app.post("/api/campaigns/:id/redeem", redeemCampaignCode);

app.use("/api/auth", authRoutes);
app.use("/api/documents", documentRoutes);
app.use("/api/chat", chatRoutes);
app.use("/api/quiz", quizRoutes);
app.use("/api/admin", adminRoutes);

app.use(errorMiddleware);

const httpServer = app.listen(PORT, () => {
    console.log(`Web & API đang chạy tại: http://localhost:${PORT}`);
    console.log("Trang tài liệu: http://localhost:" + PORT + "/documents.html");
    console.log(`API Keys đã nạp: ${apiKeysCount} | Model mặc định: ${DEFAULT_MODEL}`);
    console.log("Admin mặc định: admin@ailearning.vn / Admin@2026");
});

// Đặt timeout 190s (dư biên trên trần 165s của tầng Chuyên ngành sâu)
httpServer.setTimeout(190000);
httpServer.requestTimeout = 190000;
httpServer.keepAliveTimeout = 65000;