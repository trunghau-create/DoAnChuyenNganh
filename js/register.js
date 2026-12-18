document.addEventListener("DOMContentLoaded", function () {
    const registerForm = document.getElementById("registerForm");
    const message = document.getElementById("message");
    const registerButton = document.getElementById("registerButton");

    if (!registerForm) return;

    function showMessage(text, type) {
        message.textContent = text;
        message.className = "auth-message " + type;
    }

    registerForm.addEventListener("submit", async function (event) {
        event.preventDefault();

        const fullName = document.getElementById("fullName").value.trim();
        const email = document.getElementById("email").value.trim();
        const password = document.getElementById("password").value;
        const confirmPassword = document.getElementById("confirmPassword").value;

        showMessage("", "");

        if (!fullName || !email || !password || !confirmPassword) {
            showMessage("Vui lòng nhập đầy đủ thông tin.", "error");
            return;
        }

        if (password.length < 8) {
            showMessage("Mật khẩu phải có ít nhất 8 ký tự.", "error");
            return;
        }

        if (password !== confirmPassword) {
            showMessage("Mật khẩu xác nhận không khớp.", "error");
            return;
        }

        registerButton.disabled = true;
        registerButton.textContent = "Đang đăng ký...";

        try {
            const response = await fetch("http://localhost:3000/api/auth/register", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ fullName, email, password })
            });

            const result = await response.json();
            if (!response.ok) {
                throw new Error(result.message || "Đăng ký thất bại.");
            }

            showMessage("Đăng ký thành công! Đang chuyển đến đăng nhập...", "success");
            registerForm.reset();
            window.dispatchEvent(new CustomEvent("authsuccess"));

            setTimeout(function () {
                window.location.href = "login.html";
            }, 1200);
        } catch (error) {
            showMessage(error.message || "Không thể kết nối máy chủ.", "error");
            registerButton.disabled = false;
            registerButton.textContent = "Đăng ký";
        }
    });
});