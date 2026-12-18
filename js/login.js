document.addEventListener("DOMContentLoaded", function () {
    const API_BASE = window.location.port === "3000" ? "" : "http://localhost:3000";
    const ADMIN_ROLES = ["super_admin", "partner_manager", "content_manager"];

    const loginForm = document.getElementById("loginForm");
    const emailInput = document.getElementById("email");
    const passwordInput = document.getElementById("password");
    const rememberInput = document.getElementById("remember");
    const loginMessage = document.getElementById("loginMessage");
    const loginButton = document.getElementById("loginButton");

    if (!loginForm) return;

    function showMessage(text, type) {
        if (!loginMessage) return;
        loginMessage.textContent = text;
        loginMessage.className = "auth-message " + (type || "");
    }

    function safeSetStorage(key, value) {
        try {
            localStorage.setItem(key, value);
        } catch (_) {
            localStorage.removeItem("uploadedDocuments");
            localStorage.removeItem("selectedDocument");
            localStorage.setItem(key, value);
        }
    }

    function redirectAfterLogin(user, token) {
        safeSetStorage("currentUser", JSON.stringify(user));
        if (token) {
            safeSetStorage("authToken", token);
        } else {
            localStorage.removeItem("authToken");
        }

        const role = String(user.role || "student").trim().toLowerCase();
        const isAdmin = ADMIN_ROLES.includes(role);
        const targetPage = isAdmin ? "admin.html" : "index.html";

        showMessage(
            isAdmin
                ? "Đăng nhập Quản trị thành công! Đang chuyển sang trang Quản trị..."
                : "Đăng nhập thành công! Đang chuyển sang trang chính...",
            "success"
        );

        window.dispatchEvent(new CustomEvent("authsuccess"));

        setTimeout(function () {
            window.location.replace(targetPage);
        }, 250);
    }

    loginForm.addEventListener("submit", async function (event) {
        event.preventDefault();

        const email = emailInput.value.trim();
        const password = passwordInput.value;
        const remember = rememberInput ? rememberInput.checked : false;

        if (!email || !password) {
            showMessage("Vui lòng nhập đầy đủ email và mật khẩu.", "error");
            return;
        }

        loginButton.disabled = true;
        loginButton.textContent = "Đang đăng nhập...";
        showMessage("", "");

        try {
            const response = await fetch(API_BASE + "/api/auth/login", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ email, password, remember })
            });

            const result = await response.json();

            if (!response.ok) {
                throw new Error(result.message || "Email hoặc mật khẩu không chính xác.");
            }

            if (!result.user || !result.token) {
                throw new Error("Phản hồi đăng nhập thiếu thông tin user hoặc token.");
            }

            redirectAfterLogin(result.user, result.token);
        } catch (error) {
            console.error("[Login Error]:", error);
            const isOffline =
                error instanceof TypeError ||
                String(error.message).includes("Failed to fetch");

            showMessage(
                isOffline
                    ? "Không kết nối được server (http://localhost:3000). Hãy kiểm tra cửa sổ chạy server."
                    : error.message || "Đăng nhập thất bại.",
                "error"
            );

            loginButton.disabled = false;
            loginButton.textContent = "Đăng nhập";
        }
    });
});