window.AILearningStore = (function () {
    const STORAGE_KEY = "ai_learning_gamification_v1";
    const DAILY_COIN_CAP = 200;

    function getTodayISO() {
        const now = new Date();
        const year = now.getFullYear();
        const month = String(now.getMonth() + 1).padStart(2, "0");
        const day = String(now.getDate()).padStart(2, "0");
        return `${year}-${month}-${day}`;
    }

    function getDefaultState() {
        const today = getTodayISO();
        return {
            streak: 3,
            longestStreak: 3,
            coins: 120,
            freezeCount: 1,
            dailyCoinsEarned: 0,
            dailyTasksDone: 1,
            dailyGoalTarget: 3,
            lastStudyDate: today,
            activeDays: [today],
            heroDemoClaimed: false,
            claimedVouchers: [],
            ledger: [
                { id: "init-1", delta: 120, reason: "Khởi tạo tài khoản", date: today }
            ]
        };
    }

    function loadState() {
        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            if (!raw) {
                const init = getDefaultState();
                localStorage.setItem(STORAGE_KEY, JSON.stringify(init));
                return init;
            }
            const state = JSON.parse(raw);
            const today = getTodayISO();
            if (state.lastStudyDate !== today) {
                state.dailyCoinsEarned = 0;
                state.dailyTasksDone = 0;
            }
            return state;
        } catch (err) {
            return getDefaultState();
        }
    }

    function saveState(state) {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
        renderHeaderBadges(state, false);
    }

    function showToast(message) {
        let container = document.getElementById("toastContainer");
        if (!container) {
            container = document.createElement("div");
            container.id = "toastContainer";
            container.className = "toast-container";
            document.body.appendChild(container);
        }

        const item = document.createElement("div");
        item.className = "toast-item";
        item.textContent = message;
        container.appendChild(item);

        setTimeout(function () {
            item.style.opacity = "0";
            item.style.transform = "translateY(10px)";
            item.style.transition = "all 0.25s ease";
            setTimeout(function () { item.remove(); }, 260);
        }, 2500);
    }

    function renderHeaderBadges(state, animate) {
        const streakEl = document.getElementById("headerStreakCount");
        const coinEl = document.getElementById("headerCoinCount");
        const streakPill = document.getElementById("headerStreakPill");
        const coinPill = document.getElementById("headerCoinPill");

        if (streakEl) streakEl.textContent = state.streak;
        if (coinEl) coinEl.textContent = state.coins;

        if (animate) {
            [streakPill, coinPill].forEach(function (pill) {
                if (!pill) return;
                pill.classList.remove("pop");
                void pill.offsetWidth;
                pill.classList.add("pop");
            });
        }
    }

    function addStudyReward(coinsAmount, reason) {
        const state = loadState();
        const today = getTodayISO();
        const allowed = Math.max(0, Math.min(coinsAmount, DAILY_COIN_CAP - state.dailyCoinsEarned));

        if (!state.activeDays.includes(today)) {
            state.activeDays.push(today);
            state.streak += 1;
            if (state.streak > state.longestStreak) {
                state.longestStreak = state.streak;
            }
        }

        state.lastStudyDate = today;
        state.dailyTasksDone += 1;

        if (allowed > 0) {
            state.coins += allowed;
            state.dailyCoinsEarned += allowed;
            state.ledger.unshift({
                id: "tx-" + Date.now(),
                delta: allowed,
                reason: reason || "Hoàn thành học tập",
                date: today
            });
            showToast(`+${allowed} 🪙 • ${reason}`);
        } else {
            showToast("Đã đạt giới hạn 200 EduCoins hôm nay.");
        }

        saveState(state);
        renderHeaderBadges(state, true);
        return { state, granted: allowed };
    }

    return {
        getState: loadState,
        saveState: saveState,
        addStudyReward: addStudyReward,
        renderHeaderBadges: renderHeaderBadges,
        showToast: showToast,
        getTodayISO: getTodayISO,
        DAILY_COIN_CAP: DAILY_COIN_CAP
    };
})();

document.addEventListener("DOMContentLoaded", function () {
    const themeToggleButtons = document.querySelectorAll(".theme-toggle");

    function applyTheme(theme) {
        document.documentElement.setAttribute("data-theme", theme);
        localStorage.setItem("ai_theme", theme);

        themeToggleButtons.forEach(function (btn) {
            const label = btn.querySelector(".theme-toggle-label");
            btn.setAttribute("aria-pressed", theme === "dark" ? "true" : "false");
            if (label) {
                label.textContent = theme === "dark" ? "Tối" : "Sáng";
            }
        });

        window.dispatchEvent(new CustomEvent("themechange", { detail: { theme } }));
    }

    applyTheme(localStorage.getItem("ai_theme") || "light");

    themeToggleButtons.forEach(function (btn) {
        btn.addEventListener("click", function () {
            const nextTheme =
                document.documentElement.getAttribute("data-theme") === "dark"
                    ? "light"
                    : "dark";
            applyTheme(nextTheme);
        });
    });

    const currentState = window.AILearningStore.getState();
    window.AILearningStore.renderHeaderBadges(currentState, false);

    const header = document.querySelector(".header");
    if (header) {
        window.addEventListener("scroll", function () {
            header.style.boxShadow =
                window.scrollY > 30 ? "0 4px 20px rgba(15, 23, 42, 0.12)" : "none";
        });
    }

    const mobileMenuBtn = document.getElementById("mobileMenuBtn");
    const mainNav = document.getElementById("mainNavbar") || document.querySelector(".nav");
    if (mobileMenuBtn && mainNav) {
        mobileMenuBtn.addEventListener("click", function () {
            mainNav.classList.toggle("mobile-open");
            mobileMenuBtn.textContent = mainNav.classList.contains("mobile-open") ? "✕" : "☰";
        });
    }

    const heroMiniQuiz = document.getElementById("heroMiniQuiz");
    const heroMiniFeedback = document.getElementById("heroMiniFeedback");

    if (heroMiniQuiz && heroMiniFeedback) {
        const options = heroMiniQuiz.querySelectorAll(".mc-option");
        options.forEach(function (btn) {
            btn.addEventListener("click", function () {
                const isCorrect = this.getAttribute("data-correct") === "true";

                options.forEach(function (item) {
                    item.classList.remove("is-correct", "is-wrong");
                });

                if (isCorrect) {
                    this.classList.add("is-correct");
                    const st = window.AILearningStore.getState();
                    if (!st.heroDemoClaimed) {
                        st.heroDemoClaimed = true;
                        window.AILearningStore.saveState(st);
                        window.AILearningStore.addStudyReward(10, "Micro-Check");
                        heroMiniFeedback.textContent = "Chính xác (+10 🪙)";
                    } else {
                        heroMiniFeedback.textContent = "Chính xác";
                    }
                    heroMiniFeedback.className = "microcheck-feedback ok";
                } else {
                    this.classList.add("is-wrong");
                    heroMiniFeedback.textContent = "Chưa đúng";
                    heroMiniFeedback.className = "microcheck-feedback err";
                }
            });
        });
    }
});
// Hiển thị trạng thái tài khoản & nút Quản trị trên Header
    const currentUser = JSON.parse(localStorage.getItem("currentUser") || "null");
    const headerActions = document.querySelector(".header-actions");
    if (currentUser && headerActions) {
        const isAdminRole = ["super_admin", "partner_manager", "content_manager"].includes(currentUser.role);
        headerActions.innerHTML = "";

        if (isAdminRole) {
            const adminLink = document.createElement("a");
            adminLink.href = "admin.html";
            adminLink.className = "btn btn-primary btn-sm";
            adminLink.textContent = "⚙️ Quản trị";
            headerActions.appendChild(adminLink);
        }

        const logoutBtn = document.createElement("button");
        logoutBtn.type = "button";
        logoutBtn.className = "btn btn-outline btn-sm";
        logoutBtn.textContent = "Đăng xuất";
        logoutBtn.addEventListener("click", function () {
            const token = localStorage.getItem("authToken") || "";
            if (token) {
                fetch("http://localhost:3000/api/auth/logout", {
                    method: "POST",
                    headers: { Authorization: "Bearer " + token }
                }).catch(function () {});
            }
            localStorage.removeItem("currentUser");
            localStorage.removeItem("authToken");
            window.location.href = "login.html";
        });
        headerActions.appendChild(logoutBtn);
    }