document.addEventListener("DOMContentLoaded", function () {
    const SERVER_ORIGIN =
        window.location.port === "5500" || window.location.protocol === "file:"
            ? "http://localhost:3000"
            : "";
    const API_BASE = `${SERVER_ORIGIN}/api/admin`;
    const token = localStorage.getItem("authToken") || "";
    const currentUser = JSON.parse(localStorage.getItem("currentUser") || "null");

    const ADMIN_ROLES = ["super_admin", "partner_manager", "content_manager"];
    if (!token || !currentUser || !ADMIN_ROLES.includes(currentUser.role)) {
        alert("Bạn cần đăng nhập bằng tài khoản Quản trị viên (admin@ailearning.vn / Admin@2026).");
        window.location.href = "login.html";
        return;
    }

    const sectionMeta = {
        overview: ["Tổng quan điều hành", "Giám sát toàn bộ hệ thống, nhân sự, đối tác và chính sách AI"],
        users: ["Nhân sự & Người dùng", "Phân quyền RBAC, khóa/mở tài khoản và điều chỉnh EduCoins"],
        campaigns: ["Đối tác & Kho Voucher", "Tạo chiến dịch B2B2C và nạp lô mã ưu đãi"],
        documents: ["Học liệu máy chủ", "Kiểm duyệt và quản lý các tệp tải lên"],
        config: ["Cấu hình AI & Hệ thống", "Tùy chỉnh mô hình Gemini, ngưỡng kiểm chứng và trần điểm ngày"],
        audit: ["Nhật ký kiểm toán", "Theo dõi toàn bộ thao tác nhạy cảm của đội ngũ quản trị"]
    };

    const adminRoleChip = document.getElementById("adminRoleChip");
    const adminNameDisplay = document.getElementById("adminNameDisplay");
    const adminEmailDisplay = document.getElementById("adminEmailDisplay");
    const sectionTitle = document.getElementById("sectionTitle");
    const sectionSubtitle = document.getElementById("sectionSubtitle");
    const navButtons = document.querySelectorAll(".admin-nav-item");
    const sections = document.querySelectorAll(".admin-section");

    const cmpBrandSelect = document.getElementById("cmpBrand");
    const customBrandFields = document.getElementById("customBrandFields");
    const cmpCustomBrandName = document.getElementById("cmpCustomBrandName");
    const cmpCustomIcon = document.getElementById("cmpCustomIcon");

    let activeSection = "overview";
    let cachedUsers = [];

    // Khởi tạo thông tin & lọc menu theo vai trò RBAC
    adminRoleChip.textContent = currentUser.role.replace("_", " ").toUpperCase();
    adminNameDisplay.textContent = currentUser.fullName || "Quản trị viên";
    adminEmailDisplay.textContent = currentUser.email || "";

    navButtons.forEach(function (btn) {
        const rolesAttr = btn.getAttribute("data-roles");
        if (rolesAttr && !rolesAttr.split(",").includes(currentUser.role)) {
            btn.hidden = true;
        }
        btn.addEventListener("click", function () {
            switchSection(this.getAttribute("data-section"));
        });
    });

    function notify(msg) {
        if (window.AILearningStore && window.AILearningStore.showToast) {
            window.AILearningStore.showToast(msg);
        } else {
            alert(msg);
        }
    }

    function escapeHtml(str) {
        return String(str || "")
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;");
    }

    function slugifyBrand(text) {
        const clean = String(text || "")
            .toLowerCase()
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .replace(/đ/g, "d")
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-+|-+$/g, "");
        return clean || "partner";
    }

    function makeCodePrefix(brand, brandName) {
        const source = slugifyBrand(brand || brandName).replace(/-/g, "").toUpperCase();
        return (source.slice(0, 4) || "VCHR");
    }

    function syncCustomBrandUI() {
        const isCustom = cmpBrandSelect && cmpBrandSelect.value === "custom";
        if (customBrandFields) {
            customBrandFields.hidden = !isCustom;
        }
        if (cmpCustomBrandName) {
            cmpCustomBrandName.required = isCustom;
            if (isCustom) cmpCustomBrandName.focus();
        }
    }

    if (cmpBrandSelect) {
        cmpBrandSelect.addEventListener("change", syncCustomBrandUI);
        syncCustomBrandUI();
    }

    async function apiFetch(endpoint, options) {
        const opts = Object.assign({ headers: {} }, options || {});
        opts.headers["Authorization"] = "Bearer " + token;
        if (opts.body && !opts.headers["Content-Type"]) {
            opts.headers["Content-Type"] = "application/json";
        }

        const res = await fetch(API_BASE + endpoint, opts);
        const rawText = await res.text();
        let data = {};
        try {
            data = rawText ? JSON.parse(rawText) : {};
        } catch (_) {
            data = { message: "Phản hồi máy chủ không hợp lệ." };
        }

        if (res.status === 401) {
            localStorage.removeItem("authToken");
            localStorage.removeItem("currentUser");
            window.location.href = "login.html";
            throw new Error("Phiên đăng nhập hết hạn.");
        }
        if (!res.ok) {
            throw new Error(data.message || data.error || "Thao tác thất bại.");
        }
        return data;
    }

    function switchSection(secName) {
        activeSection = secName;
        navButtons.forEach(function (b) {
            b.classList.toggle("active", b.getAttribute("data-section") === secName);
        });
        sections.forEach(function (s) {
            s.classList.toggle("active", s.id === "sec-" + secName);
        });
        if (sectionMeta[secName]) {
            sectionTitle.textContent = sectionMeta[secName][0];
            sectionSubtitle.textContent = sectionMeta[secName][1];
        }
        loadSectionData(secName);
    }

    async function loadSectionData(secName) {
        try {
            if (secName === "overview") await loadOverview();
            else if (secName === "users") await loadUsers();
            else if (secName === "campaigns") await loadCampaigns();
            else if (secName === "documents") await loadDocuments();
            else if (secName === "config") await loadConfig();
            else if (secName === "audit") await loadAuditLogs();
        } catch (err) {
            notify("⚠️ " + err.message);
        }
    }

    // 1. TỔNG QUAN
    async function loadOverview() {
        const { overview } = await apiFetch("/overview");
        document.getElementById("kpiUsers").textContent = overview.totalUsers;
        document.getElementById("kpiUsersSub").textContent =
            `${overview.activeUsers} hoạt động • ${overview.staffCount} quản trị`;

        document.getElementById("kpiDocs").textContent = overview.totalDocuments;
        document.getElementById("kpiDocsSub").textContent =
            `${(overview.totalStorageBytes / 1024 / 1024).toFixed(2)} MB lưu trữ`;

        document.getElementById("kpiVouchers").textContent = `${overview.availableCodes} / ${overview.totalCodes}`;
        document.getElementById("kpiVouchersSub").textContent =
            `${overview.activeCampaigns}/${overview.totalCampaigns} chiến dịch đang chạy`;

        document.getElementById("kpiModel").textContent = overview.aiModel;
        document.getElementById("kpiSystemStatus").textContent = overview.maintenanceMode
            ? "⚠️ Đang bật chế độ bảo trì"
            : "🟢 Hoạt động ổn định";

        const tbody = document.getElementById("overviewLogsBody");
        tbody.innerHTML = overview.recentLogs.length
            ? overview.recentLogs
                  .map(
                      (l) => `
                <tr>
                    <td>${new Date(l.timestamp).toLocaleString("vi-VN")}</td>
                    <td>${escapeHtml(l.actorEmail)}</td>
                    <td><strong>${escapeHtml(l.action)}</strong></td>
                    <td>${escapeHtml(l.target)}</td>
                    <td>${escapeHtml(l.detail)}</td>
                </tr>`
                  )
                  .join("")
            : `<tr><td colspan="5">Chưa có hoạt động quản trị nào.</td></tr>`;
    }

    // 2. NGƯỜI DÙNG & RBAC
    async function loadUsers() {
        const { users } = await apiFetch("/users");
        cachedUsers = users;
        renderUsersTable(users);
    }

    function renderUsersTable(list) {
        const tbody = document.getElementById("usersTableBody");
        tbody.innerHTML = "";

        list.forEach(function (u) {
            const tr = document.createElement("tr");
            const isLocked = u.status === "suspended";

            tr.innerHTML = `
                <td>
                    <strong>${escapeHtml(u.fullName)}</strong><br>
                    <small style="color:var(--text-light)">${escapeHtml(u.email)}</small>
                </td>
                <td>
                    <select class="mini-select role-select">
                        <option value="student" ${u.role === "student" ? "selected" : ""}>student</option>
                        <option value="content_manager" ${u.role === "content_manager" ? "selected" : ""}>content_manager</option>
                        <option value="partner_manager" ${u.role === "partner_manager" ? "selected" : ""}>partner_manager</option>
                        <option value="super_admin" ${u.role === "super_admin" ? "selected" : ""}>super_admin</option>
                    </select>
                </td>
                <td>
                    <span class="status-tag ${isLocked ? "status-suspended" : "status-active"}">
                        ${isLocked ? "Tạm khóa" : "Hoạt động"}
                    </span>
                </td>
                <td>🪙 ${u.coins} • 🔥 ${u.streak}</td>
                <td>
                    <div class="action-row">
                        <button type="button" class="mini-btn add-coin-btn">+100 🪙</button>
                        <button type="button" class="mini-btn ${isLocked ? "" : "danger"} lock-btn">
                            ${isLocked ? "Mở khóa" : "Khóa"}
                        </button>
                    </div>
                </td>
            `;

            tr.querySelector(".role-select").addEventListener("change", async function () {
                try {
                    await apiFetch(`/users/${u.id}`, {
                        method: "PATCH",
                        body: JSON.stringify({ role: this.value })
                    });
                    notify(`Đã đổi vai trò ${u.email} → ${this.value}`);
                    loadUsers();
                } catch (err) {
                    notify("⚠️ " + err.message);
                    loadUsers();
                }
            });

            tr.querySelector(".add-coin-btn").addEventListener("click", async function () {
                try {
                    await apiFetch(`/users/${u.id}`, {
                        method: "PATCH",
                        body: JSON.stringify({ coinsDelta: 100, reason: "Thưởng từ Quản trị viên" })
                    });
                    notify(`Đã thưởng +100 EduCoins cho ${u.email}`);
                    loadUsers();
                } catch (err) {
                    notify("⚠️ " + err.message);
                }
            });

            tr.querySelector(".lock-btn").addEventListener("click", async function () {
                const nextStatus = isLocked ? "active" : "suspended";
                try {
                    await apiFetch(`/users/${u.id}`, {
                        method: "PATCH",
                        body: JSON.stringify({ status: nextStatus })
                    });
                    notify(nextStatus === "suspended" ? `Đã khóa ${u.email}` : `Đã mở khóa ${u.email}`);
                    loadUsers();
                } catch (err) {
                    notify("⚠️ " + err.message);
                }
            });

            tbody.appendChild(tr);
        });
    }

    document.getElementById("userSearchInput").addEventListener("input", function () {
        const q = this.value.trim().toLowerCase();
        renderUsersTable(
            cachedUsers.filter(
                (u) => u.fullName.toLowerCase().includes(q) || u.email.toLowerCase().includes(q)
            )
        );
    });

    document.getElementById("createUserForm").addEventListener("submit", async function (e) {
        e.preventDefault();
        try {
            await apiFetch("/users", {
                method: "POST",
                body: JSON.stringify({
                    fullName: document.getElementById("newUserName").value.trim(),
                    email: document.getElementById("newUserEmail").value.trim(),
                    password: document.getElementById("newUserPass").value,
                    role: document.getElementById("newUserRole").value
                })
            });
            this.reset();
            notify("Đã cấp tài khoản mới thành công.");
            loadUsers();
        } catch (err) {
            notify("⚠️ " + err.message);
        }
    });

    // 3. ĐỐI TÁC & VOUCHER
    async function loadCampaigns() {
        const { campaigns } = await apiFetch("/campaigns");
        const container = document.getElementById("campaignsAdminList");
        container.innerHTML = "";

        if (!campaigns || campaigns.length === 0) {
            container.innerHTML = `<p style="color:var(--text-light);padding:8px 0;">Chưa có chiến dịch ưu đãi nào.</p>`;
            return;
        }

        campaigns.forEach(function (c) {
            const codes = Array.isArray(c.codes) ? c.codes : [];
            const avail = codes.filter((x) => x.status === "available").length;
            const total = codes.length;
            const isActive = c.status === "active";
            const isOutOfStock = isActive && avail === 0;

            const statusClass = !isActive
                ? "status-paused"
                : isOutOfStock
                  ? "status-empty"
                  : "status-active";
            const statusLabel = !isActive
                ? "Tạm dừng"
                : isOutOfStock
                  ? "Hết mã"
                  : "Đang chạy";

            const codesHtml = codes.length
                ? codes
                      .map(function (item) {
                          const isAvail = item.status === "available";
                          const who = item.claimedBy ? ` (${escapeHtml(item.claimedBy)})` : "";
                          return `
                              <span class="cmp-code-chip ${isAvail ? "avail" : "claimed"}">
                                  <code>${escapeHtml(item.code)}</code>
                                  <small>${isAvail ? "Còn" : "Đã đổi" + who}</small>
                              </span>
                          `;
                      })
                      .join("")
                : `<small style="color:var(--text-light)">Chưa có mã nào. Bấm "+ Sinh nhanh 10 mã" để nạp.</small>`;

            const card = document.createElement("div");
            card.className = "cmp-admin-card-wrap";
            card.innerHTML = `
                <div class="cmp-admin-card">
                    <div class="cmp-admin-info">
                        <h3>${escapeHtml(c.icon || "🎁")} ${escapeHtml(c.brandName)} — ${escapeHtml(c.title)}</h3>
                        <p>
                            🪙 ${c.cost} Coins • 🔥 Chuỗi ≥ ${c.minStreak} • ⏳ HSD ${c.validDays || 30} ngày •
                            Kho mã: <strong>${avail}/${total}</strong> khả dụng
                        </p>
                        ${c.desc ? `<small class="cmp-admin-desc">${escapeHtml(c.desc)}</small>` : ""}
                    </div>
                    <div class="action-row">
                        <span class="status-tag ${statusClass}">${statusLabel}</span>
                        <button type="button" class="mini-btn view-codes-btn">Xem mã (${total})</button>
                        <button type="button" class="mini-btn gen-codes-btn">+ Sinh nhanh 10 mã</button>
                        <button type="button" class="mini-btn toggle-cmp-btn">${isActive ? "Tạm dừng" : "Kích hoạt"}</button>
                        <button type="button" class="mini-btn danger del-cmp-btn">Xóa</button>
                    </div>
                </div>
                <div class="cmp-codes-drawer" hidden>
                    <div class="cmp-codes-grid">${codesHtml}</div>
                </div>
            `;

            const drawer = card.querySelector(".cmp-codes-drawer");
            card.querySelector(".view-codes-btn").addEventListener("click", function () {
                drawer.hidden = !drawer.hidden;
                this.textContent = drawer.hidden ? `Xem mã (${total})` : "Ẩn mã";
            });

            card.querySelector(".gen-codes-btn").addEventListener("click", async function () {
                try {
                    const prefix = makeCodePrefix(c.brand, c.brandName);
                    const res = await apiFetch(`/campaigns/${c.id}/codes`, {
                        method: "POST",
                        body: JSON.stringify({ autoGenerateCount: 10, prefix })
                    });
                    notify(res.message);
                    loadCampaigns();
                } catch (err) {
                    notify("⚠️ " + err.message);
                }
            });

            card.querySelector(".toggle-cmp-btn").addEventListener("click", async function () {
                try {
                    await apiFetch(`/campaigns/${c.id}/toggle`, { method: "PATCH" });
                    notify("Đã cập nhật trạng thái chiến dịch.");
                    loadCampaigns();
                } catch (err) {
                    notify("⚠️ " + err.message);
                }
            });

            card.querySelector(".del-cmp-btn").addEventListener("click", async function () {
                if (!confirm(`Xóa chiến dịch "${c.brandName} — ${c.title}"?`)) return;
                try {
                    await apiFetch(`/campaigns/${c.id}`, { method: "DELETE" });
                    notify("Đã xóa chiến dịch.");
                    loadCampaigns();
                } catch (err) {
                    notify("⚠️ " + err.message);
                }
            });

            container.appendChild(card);
        });
    }

    document.getElementById("createCampaignForm").addEventListener("submit", async function (e) {
        e.preventDefault();

        let brand = "";
        let brandName = "";
        let icon = "🎁";

        if (cmpBrandSelect.value === "custom") {
            brandName = cmpCustomBrandName.value.trim();
            if (!brandName) {
                notify("⚠️ Vui lòng nhập tên đối tác / loại voucher mới.");
                cmpCustomBrandName.focus();
                return;
            }
            brand = slugifyBrand(brandName);
            icon = (cmpCustomIcon.value || "").trim() || "🎁";
        } else {
            const parts = cmpBrandSelect.value.split("|");
            brand = parts[0] || "partner";
            brandName = parts[1] || "Đối tác";
            icon = parts[2] || "🎁";
        }

        try {
            await apiFetch("/campaigns", {
                method: "POST",
                body: JSON.stringify({
                    brand,
                    brandName,
                    icon,
                    title: document.getElementById("cmpTitle").value.trim(),
                    cost: Number(document.getElementById("cmpCost").value),
                    minStreak: Number(document.getElementById("cmpStreak").value),
                    validDays: Number(document.getElementById("cmpValidDays").value) || 30,
                    desc: document.getElementById("cmpDesc").value.trim(),
                    rawCodes: document.getElementById("cmpCodes").value
                })
            });
            this.reset();
            syncCustomBrandUI();
            notify(`Đã phát hành chiến dịch "${brandName}" thành công.`);
            loadCampaigns();
        } catch (err) {
            notify("⚠️ " + err.message);
        }
    });

    // 4. HỌC LIỆU MÁY CHỦ
    async function loadDocuments() {
        const { documents } = await apiFetch("/documents");
        const tbody = document.getElementById("docsTableBody");
        tbody.innerHTML = "";

        if (documents.length === 0) {
            tbody.innerHTML = `<tr><td colspan="5">Chưa có tệp nào trên máy chủ.</td></tr>`;
            return;
        }

        documents.forEach(function (doc) {
            const tr = document.createElement("tr");
            tr.innerHTML = `
                <td><strong>${escapeHtml(doc.fileName)}</strong></td>
                <td>${escapeHtml(doc.ext.toUpperCase())}</td>
                <td>${(doc.size / 1024).toFixed(1)} KB</td>
                <td>${new Date(doc.modifiedAt).toLocaleString("vi-VN")}</td>
                <td><button type="button" class="mini-btn danger del-doc-btn">Xóa tệp</button></td>
            `;
            tr.querySelector(".del-doc-btn").addEventListener("click", async function () {
                if (!confirm(`Xóa tệp "${doc.fileName}" khỏi máy chủ?`)) return;
                try {
                    await apiFetch(`/documents/${encodeURIComponent(doc.fileName)}`, { method: "DELETE" });
                    notify("Đã xóa tệp khỏi máy chủ.");
                    loadDocuments();
                } catch (err) {
                    notify("⚠️ " + err.message);
                }
            });
            tbody.appendChild(tr);
        });
    }

    // 5. CẤU HÌNH HỆ THỐNG
    async function loadConfig() {
        const { config } = await apiFetch("/config");
        document.getElementById("cfgAiModel").value = config.aiModel;
        document.getElementById("cfgDailyCap").value = config.dailyCoinCap;
        document.getElementById("cfgSupported").value = config.supportedThreshold;
        document.getElementById("cfgPartial").value = config.partialThreshold;
        document.getElementById("cfgMaxUpload").value = config.maxUploadMB;
        document.getElementById("cfgOpenKnowledge").checked = Boolean(config.openKnowledgeEnabled);
        document.getElementById("cfgMaintenance").checked = Boolean(config.maintenanceMode);
    }

    document.getElementById("systemConfigForm").addEventListener("submit", async function (e) {
        e.preventDefault();
        try {
            await apiFetch("/config", {
                method: "PUT",
                body: JSON.stringify({
                    aiModel: document.getElementById("cfgAiModel").value.trim(),
                    dailyCoinCap: Number(document.getElementById("cfgDailyCap").value),
                    supportedThreshold: Number(document.getElementById("cfgSupported").value),
                    partialThreshold: Number(document.getElementById("cfgPartial").value),
                    maxUploadMB: Number(document.getElementById("cfgMaxUpload").value),
                    openKnowledgeEnabled: document.getElementById("cfgOpenKnowledge").checked,
                    maintenanceMode: document.getElementById("cfgMaintenance").checked
                })
            });
            notify("Đã lưu cấu hình hệ thống & ghi nhật ký kiểm toán.");
        } catch (err) {
            notify("⚠️ " + err.message);
        }
    });

    // 6. NHẬT KÝ KIỂM TOÁN
    async function loadAuditLogs() {
        const { logs } = await apiFetch("/audit-logs");
        const tbody = document.getElementById("auditTableBody");
        tbody.innerHTML = logs.length
            ? logs
                  .map(
                      (l) => `
                <tr>
                    <td>${new Date(l.timestamp).toLocaleString("vi-VN")}</td>
                    <td>${escapeHtml(l.actorEmail)}</td>
                    <td>${escapeHtml(l.actorRole)}</td>
                    <td><strong>${escapeHtml(l.action)}</strong></td>
                    <td>${escapeHtml(l.target)}</td>
                    <td>${escapeHtml(l.detail)}</td>
                </tr>`
                  )
                  .join("")
            : `<tr><td colspan="6">Chưa có bản ghi kiểm toán nào.</td></tr>`;
    }

    document.getElementById("refreshAdminBtn").addEventListener("click", function () {
        loadSectionData(activeSection);
        notify("Đã làm mới dữ liệu.");
    });

    document.getElementById("adminLogoutBtn").addEventListener("click", function () {
        fetch(`${SERVER_ORIGIN}/api/auth/logout`, {
            method: "POST",
            headers: { Authorization: "Bearer " + token }
        }).catch(function () {});
        localStorage.removeItem("authToken");
        localStorage.removeItem("currentUser");
        window.location.href = "login.html";
    });

    switchSection("overview");
});