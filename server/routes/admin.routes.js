const express = require("express");
const { authenticate, requireRoles } = require("../middleware/auth.middleware");
const adminCtrl = require("../controllers/admin.controller");

const router = express.Router();

// Mọi API dưới /api/admin đều bắt buộc đăng nhập
router.use(authenticate);

// Tổng quan: cả 3 vai trò quản trị đều xem được
router.get(
    "/overview",
    requireRoles("super_admin", "partner_manager", "content_manager"),
    adminCtrl.getOverview
);

// Nhân sự & Người dùng: chỉ Super Admin
router.get("/users", requireRoles("super_admin"), adminCtrl.getUsers);
router.post("/users", requireRoles("super_admin"), adminCtrl.createUserByAdmin);
router.patch("/users/:id", requireRoles("super_admin"), adminCtrl.updateUser);

// Đối tác & Voucher: Super Admin + Partner Manager
router.get("/campaigns", requireRoles("super_admin", "partner_manager"), adminCtrl.getCampaigns);
router.post("/campaigns", requireRoles("super_admin", "partner_manager"), adminCtrl.createCampaign);
router.post("/campaigns/:id/codes", requireRoles("super_admin", "partner_manager"), adminCtrl.importVoucherCodes);
router.patch("/campaigns/:id/toggle", requireRoles("super_admin", "partner_manager"), adminCtrl.toggleCampaignStatus);
router.delete("/campaigns/:id", requireRoles("super_admin", "partner_manager"), adminCtrl.deleteCampaign);

// Học liệu máy chủ: Super Admin + Content Manager
router.get("/documents", requireRoles("super_admin", "content_manager"), adminCtrl.getServerDocuments);
router.delete("/documents/:fileName", requireRoles("super_admin", "content_manager"), adminCtrl.deleteServerDocument);

// Cấu hình AI & Nhật ký kiểm toán: chỉ Super Admin
router.get("/config", requireRoles("super_admin"), adminCtrl.getSystemConfig);
router.put("/config", requireRoles("super_admin"), adminCtrl.updateSystemConfig);
router.get("/audit-logs", requireRoles("super_admin"), adminCtrl.getAuditLogs);

module.exports = router;