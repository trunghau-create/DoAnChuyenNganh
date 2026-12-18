document.addEventListener("DOMContentLoaded", function () {
    const SERVER_ORIGIN =
        window.location.port === "5500" || window.location.protocol === "file:"
            ? "http://localhost:3000"
            : "";
    const CAMPAIGNS_API = `${SERVER_ORIGIN}/api/campaigns`;

    const STOCK_STORAGE_KEY = "ai_reward_stock_v1";
    const FREEZE_COST = 150;
    const MAX_FREEZE = 2;

    // Danh mục dự phòng chỉ dùng khi máy chủ backend chưa bật
    const FALLBACK_CATALOG = [
        {
            id: "hl-20k",
            brand: "highlands",
            brandName: "Highlands Coffee",
            icon: "☕",
            title: "Giảm 20.000đ đơn từ 45.000đ",
            desc: "Áp dụng cho tất cả thức uống Trà & Freeze tại cửa hàng toàn quốc.",
            cost: 100,
            minStreak: 1,
            defaultStock: 25,
            prefix: "HL20",
            validDays: 30,
            fromServer: false
        },
        {
            id: "sp-30k",
            brand: "shopee",
            brandName: "Shopee",
            icon: "🛍️",
            title: "Voucher giảm 30.000đ đơn từ 99.000đ",
            desc: "Áp dụng cho ngành hàng Sách, Văn phòng phẩm và Phụ kiện công nghệ.",
            cost: 150,
            minStreak: 3,
            defaultStock: 18,
            prefix: "SP30",
            validDays: 30,
            fromServer: false
        },
        {
            id: "fhs-25k",
            brand: "fahasa",
            brandName: "Fahasa",
            icon: "📖",
            title: "Giảm 25.000đ mua giáo trình & sách",
            desc: "Áp dụng trực tuyến tại Fahasa.com và hệ thống nhà sách Fahasa.",
            cost: 120,
            minStreak: 2,
            defaultStock: 30,
            prefix: "FHS25",
            validDays: 45,
            fromServer: false
        },
        {
            id: "grab-25k",
            brand: "grab",
            brandName: "GrabFood",
            icon: "🛵",
            title: "Ưu đãi 25.000đ bữa trưa sinh viên",
            desc: "Áp dụng đơn hàng GrabFood từ 60.000đ khung giờ 10:00 - 14:00.",
            cost: 130,
            minStreak: 3,
            defaultStock: 20,
            prefix: "GF25",
            validDays: 15,
            fromServer: false
        }
    ];

    const streakBigCount = document.getElementById("streakBigCount");
    const longestStreakVal = document.getElementById("longestStreakVal");
    const streakTodayBadge = document.getElementById("streakTodayBadge");
    const weekStrip = document.getElementById("weekStrip");
    const dailyCoinText = document.getElementById("dailyCoinText");
    const dailyCoinFill = document.getElementById("dailyCoinFill");

    const walletCoinBalance = document.getElementById("walletCoinBalance");
    const freezeCountText = document.getElementById("freezeCountText");
    const buyFreezeBtn = document.getElementById("buyFreezeBtn");

    const brandFilters = document.getElementById("brandFilters");
    const vouchersGrid = document.getElementById("vouchersGrid");

    const walletTabs = document.getElementById("walletTabs");
    const myVoucherCount = document.getElementById("myVoucherCount");
    const myVouchersPanel = document.getElementById("myVouchersPanel");
    const ledgerPanel = document.getElementById("ledgerPanel");
    const myVouchersList = document.getElementById("myVouchersList");
    const ledgerList = document.getElementById("ledgerList");

    const redeemModal = document.getElementById("redeemModal");
    const redeemBackdrop = document.getElementById("redeemBackdrop");
    const redeemClose = document.getElementById("redeemClose");
    const redeemPreview = document.getElementById("redeemPreview");
    const redeemCancelBtn = document.getElementById("redeemCancelBtn");
    const redeemConfirmBtn = document.getElementById("redeemConfirmBtn");

    let catalog = FALLBACK_CATALOG.slice();
    let activeBrand = "all";
    let pendingVoucher = null;
    let isRedeeming = false;

    function escapeHtml(str) {
        return String(str || "")
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;");
    }

    function loadStockMap() {
        try {
            const raw = JSON.parse(localStorage.getItem(STOCK_STORAGE_KEY) || "{}");
            FALLBACK_CATALOG.forEach(function (v) {
                if (typeof raw[v.id] !== "number") {
                    raw[v.id] = v.defaultStock;
                }
            });
            localStorage.setItem(STOCK_STORAGE_KEY, JSON.stringify(raw));
            return raw;
        } catch (_) {
            const map = {};
            FALLBACK_CATALOG.forEach(function (v) {
                map[v.id] = v.defaultStock;
            });
            return map;
        }
    }

    function saveStockMap(map) {
        localStorage.setItem(STOCK_STORAGE_KEY, JSON.stringify(map));
    }

    function generateVoucherCode(prefix) {
        const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
        let part1 = "";
        let part2 = "";
        for (let i = 0; i < 4; i++) {
            part1 += chars[Math.floor(Math.random() * chars.length)];
            part2 += chars[Math.floor(Math.random() * chars.length)];
        }
        return `${prefix || "VCHR"}-${part1}-${part2}`;
    }

    function getExpiryDateStr(days) {
        const d = new Date();
        d.setDate(d.getDate() + (Number(days) || 30));
        return d.toLocaleDateString("vi-VN");
    }

    // Tự động dựng thanh lọc thương hiệu theo dữ liệu thật (bao gồm cả đối tác mới tự nhập)
    function renderBrandFilters() {
        const brandMap = new Map();
        catalog.forEach(function (v) {
            if (!brandMap.has(v.brand)) {
                brandMap.set(v.brand, { brandName: v.brandName, icon: v.icon || "🎁" });
            }
        });

        if (activeBrand !== "all" && !brandMap.has(activeBrand)) {
            activeBrand = "all";
        }

        brandFilters.innerHTML = "";

        const allBtn = document.createElement("button");
        allBtn.type = "button";
        allBtn.className = "filter-pill" + (activeBrand === "all" ? " active" : "");
        allBtn.setAttribute("data-brand", "all");
        allBtn.textContent = "Tất cả";
        brandFilters.appendChild(allBtn);

        brandMap.forEach(function (info, slug) {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "filter-pill" + (activeBrand === slug ? " active" : "");
            btn.setAttribute("data-brand", slug);
            btn.textContent = `${info.icon} ${info.brandName}`;
            brandFilters.appendChild(btn);
        });

        brandFilters.querySelectorAll(".filter-pill").forEach(function (pill) {
            pill.addEventListener("click", function () {
                activeBrand = this.getAttribute("data-brand") || "all";
                brandFilters.querySelectorAll(".filter-pill").forEach(function (p) {
                    p.classList.toggle("active", p === pill);
                });
                renderStore(window.AILearningStore.getState());
            });
        });
    }

    async function fetchServerCampaigns() {
        try {
            const res = await fetch(CAMPAIGNS_API);
            if (!res.ok) throw new Error("Server error");
            const data = await res.json();
            if (data && data.success && Array.isArray(data.campaigns)) {
                catalog = data.campaigns.map(function (c) {
                    return {
                        id: c.id,
                        brand: c.brand,
                        brandName: c.brandName,
                        icon: c.icon || "🎁",
                        title: c.title,
                        desc: c.desc || "Ưu đãi dành riêng cho thành viên AI Learning Assistant.",
                        cost: Number(c.cost || 100),
                        minStreak: Number(c.minStreak || 0),
                        validDays: Number(c.validDays || 30),
                        availableCount: Number(c.availableCount || 0),
                        fromServer: true
                    };
                });
            }
        } catch (_) {
            // Giữ FALLBACK_CATALOG nếu backend chưa bật
        }

        renderBrandFilters();
        renderAll();
    }

    function renderWeekStrip(state) {
        weekStrip.innerHTML = "";
        const labels = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];
        const now = new Date();
        const jsDay = now.getDay();
        const mondayOffset = jsDay === 0 ? -6 : 1 - jsDay;
        const todayISO = window.AILearningStore.getTodayISO();

        for (let i = 0; i < 7; i++) {
            const d = new Date(now);
            d.setDate(now.getDate() + mondayOffset + i);
            const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

            const diffDays = Math.round((new Date(todayISO) - new Date(iso)) / 86400000);
            const inStreak =
                (state.activeDays || []).includes(iso) ||
                (diffDays >= 0 && diffDays < state.streak);

            const cell = document.createElement("div");
            cell.className = "week-day" + (inStreak ? " active" : "") + (iso === todayISO ? " today" : "");
            cell.innerHTML = `
                <span>${labels[i]}</span>
                <div class="week-day-dot">${inStreak ? "🔥" : "•"}</div>
            `;
            weekStrip.appendChild(cell);
        }
    }

    function renderHub(state) {
        const today = window.AILearningStore.getTodayISO();
        const studiedToday = (state.activeDays || []).includes(today);
        const cap = window.AILearningStore.DAILY_COIN_CAP || 200;
        const earned = Math.min(cap, state.dailyCoinsEarned || 0);

        streakBigCount.textContent = state.streak;
        longestStreakVal.textContent = state.longestStreak || state.streak;

        streakTodayBadge.textContent = studiedToday ? "✓ Đã giữ chuỗi hôm nay" : "Chưa hoàn thành hôm nay";
        streakTodayBadge.className = "streak-status-badge" + (studiedToday ? "" : " pending");

        dailyCoinText.textContent = `${earned} / ${cap} 🪙`;
        dailyCoinFill.style.width = `${Math.round((earned / cap) * 100)}%`;

        walletCoinBalance.textContent = state.coins;
        freezeCountText.textContent = `${state.freezeCount || 0} / ${MAX_FREEZE}`;

        const canBuyFreeze = (state.freezeCount || 0) < MAX_FREEZE && state.coins >= FREEZE_COST;
        buyFreezeBtn.disabled = !canBuyFreeze;
        buyFreezeBtn.textContent =
            (state.freezeCount || 0) >= MAX_FREEZE ? "Đã tối đa (2/2)" : `Mua • ${FREEZE_COST} 🪙`;

        renderWeekStrip(state);
    }

    function renderStore(state) {
        const stockMap = loadStockMap();
        const list =
            activeBrand === "all"
                ? catalog
                : catalog.filter(function (v) {
                      return v.brand === activeBrand;
                  });

        vouchersGrid.innerHTML = "";

        if (list.length === 0) {
            vouchersGrid.innerHTML = `<div class="empty-wallet">Hiện chưa có chiến dịch ưu đãi nào đang mở.</div>`;
            return;
        }

        list.forEach(function (v) {
            const remaining = v.fromServer ? Number(v.availableCount || 0) : (stockMap[v.id] || 0);
            const streakOk = state.streak >= v.minStreak;
            const coinsOk = state.coins >= v.cost;
            const canRedeem = remaining > 0 && streakOk && coinsOk;

            const card = document.createElement("article");
            card.className = "voucher-card";

            card.innerHTML = `
                <div class="voucher-top">
                    <span class="voucher-brand">${escapeHtml(v.icon)} ${escapeHtml(v.brandName)}</span>
                    <span class="voucher-stock">Còn ${remaining} mã</span>
                </div>
                <h3>${escapeHtml(v.title)}</h3>
                <p class="voucher-desc">${escapeHtml(v.desc)}</p>
                <div class="voucher-reqs">
                    <span class="req-badge ${streakOk ? "met" : "unmet"}">
                        ${streakOk ? "✓" : "🔒"} Chuỗi ≥ ${v.minStreak} ngày
                    </span>
                    <span class="req-badge">HSD ${v.validDays} ngày</span>
                </div>
                <div class="voucher-footer">
                    <span class="voucher-price">🪙 ${v.cost}</span>
                    <button type="button" class="btn btn-primary btn-sm redeem-btn" ${canRedeem ? "" : "disabled"}>
                        ${remaining === 0 ? "Hết mã" : !streakOk ? "Chưa đủ chuỗi" : !coinsOk ? "Thiếu điểm" : "Đổi ngay"}
                    </button>
                </div>
            `;

            const btn = card.querySelector(".redeem-btn");
            if (btn && canRedeem) {
                btn.addEventListener("click", function () {
                    openRedeemModal(v);
                });
            }

            vouchersGrid.appendChild(card);
        });
    }

    function renderMyWallet(state) {
        const claimed = state.claimedVouchers || [];
        myVoucherCount.textContent = String(claimed.length);
        myVouchersList.innerHTML = "";

        if (claimed.length === 0) {
            myVouchersList.innerHTML = `<div class="empty-wallet">Bạn chưa đổi mã ưu đãi nào.</div>`;
        } else {
            claimed.forEach(function (item) {
                const row = document.createElement("div");
                row.className = "owned-voucher-item" + (item.used ? " used" : "");

                row.innerHTML = `
                    <div class="owned-info">
                        <h4>${escapeHtml(item.icon)} ${escapeHtml(item.brandName)} — ${escapeHtml(item.title)}</h4>
                        <p>Đổi ngày ${escapeHtml(item.claimedAt)} • Hạn dùng: ${escapeHtml(item.expiresAt)}</p>
                    </div>
                    <div class="owned-code-box">
                        <span class="voucher-code-pill">${escapeHtml(item.code)}</span>
                        <button type="button" class="btn btn-outline btn-sm copy-code-btn">Sao chép</button>
                        <button type="button" class="btn btn-outline btn-sm toggle-used-btn">
                            ${item.used ? "Đã dùng" : "Đánh dấu đã dùng"}
                        </button>
                    </div>
                `;

                row.querySelector(".copy-code-btn").addEventListener("click", function () {
                    if (navigator.clipboard && navigator.clipboard.writeText) {
                        navigator.clipboard.writeText(item.code).catch(function () {});
                    }
                    window.AILearningStore.showToast(`📋 Đã sao chép mã: ${item.code}`);
                });

                row.querySelector(".toggle-used-btn").addEventListener("click", function () {
                    const st = window.AILearningStore.getState();
                    const found = (st.claimedVouchers || []).find(function (c) {
                        return c.code === item.code;
                    });
                    if (found) {
                        found.used = !found.used;
                        window.AILearningStore.saveState(st);
                        renderAll();
                    }
                });

                myVouchersList.appendChild(row);
            });
        }

        const ledger = state.ledger || [];
        ledgerList.innerHTML = "";

        if (ledger.length === 0) {
            ledgerList.innerHTML = `<div class="empty-wallet">Chưa có giao dịch điểm nào.</div>`;
        } else {
            ledger.slice(0, 20).forEach(function (tx) {
                const isPlus = Number(tx.delta) >= 0;
                const row = document.createElement("div");
                row.className = "ledger-item";
                row.innerHTML = `
                    <div>
                        <div class="ledger-reason">${escapeHtml(tx.reason)}</div>
                        <div class="ledger-date">${escapeHtml(tx.date)}</div>
                    </div>
                    <div class="ledger-delta ${isPlus ? "plus" : "minus"}">
                        ${isPlus ? "+" : ""}${tx.delta} 🪙
                    </div>
                `;
                ledgerList.appendChild(row);
            });
        }
    }

    function openRedeemModal(voucher) {
        pendingVoucher = voucher;
        redeemPreview.innerHTML = `
            <strong>${escapeHtml(voucher.icon)} ${escapeHtml(voucher.brandName)} — ${escapeHtml(voucher.title)}</strong>
            <span>Chi phí: ${voucher.cost} EduCoins</span>
        `;
        redeemModal.hidden = false;
    }

    function closeRedeemModal() {
        pendingVoucher = null;
        redeemModal.hidden = true;
    }

    async function confirmRedeem() {
        if (!pendingVoucher || isRedeeming) return;

        const voucher = pendingVoucher;
        const state = window.AILearningStore.getState();

        if (state.streak < voucher.minStreak) {
            window.AILearningStore.showToast(`Cần chuỗi tối thiểu ${voucher.minStreak} ngày.`);
            closeRedeemModal();
            return;
        }
        if (state.coins < voucher.cost) {
            window.AILearningStore.showToast("Số dư EduCoins chưa đủ.");
            closeRedeemModal();
            return;
        }

        let code = "";
        let validDays = voucher.validDays || 30;

        if (voucher.fromServer) {
            isRedeeming = true;
            redeemConfirmBtn.disabled = true;
            try {
                const currentUser = JSON.parse(localStorage.getItem("currentUser") || "null");
                const claimedBy = (currentUser && currentUser.email) || "student@ailearning.vn";
                const res = await fetch(`${CAMPAIGNS_API}/${encodeURIComponent(voucher.id)}/redeem`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ claimedBy })
                });
                const data = await res.json();
                if (!res.ok || !data.code) {
                    throw new Error(data.message || "Không thể đổi mã từ máy chủ.");
                }
                code = data.code;
                validDays = data.validDays || validDays;
                voucher.availableCount = data.remainingCount;
            } catch (err) {
                window.AILearningStore.showToast(`⚠️ ${err.message}`);
                closeRedeemModal();
                fetchServerCampaigns();
                return;
            } finally {
                isRedeeming = false;
                redeemConfirmBtn.disabled = false;
            }
        } else {
            const stockMap = loadStockMap();
            const remaining = stockMap[voucher.id] || 0;
            if (remaining <= 0) {
                window.AILearningStore.showToast("Mã ưu đãi này đã hết.");
                closeRedeemModal();
                return;
            }
            code = generateVoucherCode(voucher.prefix);
            stockMap[voucher.id] = remaining - 1;
            saveStockMap(stockMap);
        }

        const today = window.AILearningStore.getTodayISO();
        state.coins -= voucher.cost;
        state.claimedVouchers = state.claimedVouchers || [];
        state.claimedVouchers.unshift({
            id: voucher.id,
            brandName: voucher.brandName,
            icon: voucher.icon,
            title: voucher.title,
            code,
            claimedAt: new Date().toLocaleDateString("vi-VN"),
            expiresAt: getExpiryDateStr(validDays),
            used: false
        });

        state.ledger = state.ledger || [];
        state.ledger.unshift({
            id: "redeem-" + Date.now(),
            delta: -voucher.cost,
            reason: `Đổi mã ${voucher.brandName}: ${voucher.title}`,
            date: today
        });

        window.AILearningStore.saveState(state);
        window.AILearningStore.renderHeaderBadges(state, true);
        window.AILearningStore.showToast(`🎉 Đổi thành công! Mã: ${code}`);

        closeRedeemModal();
        renderAll();
    }

    buyFreezeBtn.addEventListener("click", function () {
        const state = window.AILearningStore.getState();
        if ((state.freezeCount || 0) >= MAX_FREEZE) return;
        if (state.coins < FREEZE_COST) {
            window.AILearningStore.showToast("Cần 150 EduCoins để mua Streak Freeze.");
            return;
        }

        state.coins -= FREEZE_COST;
        state.freezeCount = (state.freezeCount || 0) + 1;
        state.ledger = state.ledger || [];
        state.ledger.unshift({
            id: "freeze-" + Date.now(),
            delta: -FREEZE_COST,
            reason: "Mua vật phẩm bảo vệ chuỗi (Streak Freeze)",
            date: window.AILearningStore.getTodayISO()
        });

        window.AILearningStore.saveState(state);
        window.AILearningStore.renderHeaderBadges(state, true);
        window.AILearningStore.showToast("🧊 Đã mua 1 Streak Freeze!");
        renderAll();
    });

    walletTabs.querySelectorAll(".wallet-tab").forEach(function (tab) {
        tab.addEventListener("click", function () {
            const target = this.getAttribute("data-tab");
            walletTabs.querySelectorAll(".wallet-tab").forEach(function (t) {
                t.classList.toggle("active", t === tab);
            });
            myVouchersPanel.hidden = target !== "vouchers";
            ledgerPanel.hidden = target !== "ledger";
        });
    });

    redeemBackdrop.addEventListener("click", closeRedeemModal);
    redeemClose.addEventListener("click", closeRedeemModal);
    redeemCancelBtn.addEventListener("click", closeRedeemModal);
    redeemConfirmBtn.addEventListener("click", confirmRedeem);

    function renderAll() {
        const state = window.AILearningStore.getState();
        renderHub(state);
        renderStore(state);
        renderMyWallet(state);
    }

    renderBrandFilters();
    renderAll();
    fetchServerCampaigns();
});