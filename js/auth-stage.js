document.addEventListener("DOMContentLoaded", function () {
    const authPage = document.getElementById("authPage");
    const authContainer = document.getElementById("authContainer");
    if (!authPage) return;

    const lampCord = document.getElementById("lampCord");
    const lampCordLine = document.getElementById("lampCordLine");
    const lampCordKnob = document.getElementById("lampCordKnob");
    const lampShadeTrigger = document.getElementById("lampShadeTrigger");

    const blindCord = document.getElementById("blindCord");
    const blindCordLine = document.getElementById("blindCordLine");
    const blindCordKnob = document.getElementById("blindCordKnob");
    const blindCurtain = document.getElementById("blindCurtain");

    const aiMascot = document.getElementById("aiMascot");
    const mascotPupils = document.getElementById("mascotPupils");

    let isStageOpen = false;
    let audioCtx = null;

    function getAudioContext() {
        if (!audioCtx) {
            const Ctx = window.AudioContext || window.webkitAudioContext;
            if (Ctx) audioCtx = new Ctx();
        }
        return audioCtx;
    }

    function playLampSound(on) {
        const ctx = getAudioContext();
        if (!ctx) return;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(on ? 620 : 380, ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(on ? 1100 : 180, ctx.currentTime + 0.045);
        gain.gain.setValueAtTime(0.14, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.055);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.06);
    }

    function playBlindSound(opening) {
        const ctx = getAudioContext();
        if (!ctx) return;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(opening ? 320 : 560, ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(opening ? 740 : 260, ctx.currentTime + 0.2);
        gain.gain.setValueAtTime(0.08, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.22);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.23);
    }

    function setStageOpen(nextState, withSound) {
        isStageOpen = Boolean(nextState);
        authPage.setAttribute("data-stage-open", isStageOpen ? "true" : "false");

        if (withSound) {
            const isDark = document.documentElement.getAttribute("data-theme") === "dark";
            if (isDark) playLampSound(isStageOpen);
            else playBlindSound(isStageOpen);
        }
    }

    function setupPullCord(cordGroup, cordLine, cordKnob, baseY2) {
        if (!cordGroup || !cordLine || !cordKnob) return;

        let isDragging = false;
        let startY = 0;
        let currentPull = 0;
        let didTrigger = false;

        function updateCord(pullPx) {
            const clamped = Math.max(0, Math.min(48, pullPx));
            cordLine.setAttribute("y2", String(baseY2 + clamped));
            cordKnob.setAttribute("transform", `translate(0, ${clamped})`);
        }

        function release() {
            if (!isDragging) return;
            isDragging = false;

            if (!didTrigger && currentPull < 6) {
                setStageOpen(!isStageOpen, true);
            }

            cordKnob.style.transition = "transform 0.3s cubic-bezier(0.34, 1.56, 0.64, 1)";
            updateCord(0);
            setTimeout(function () {
                cordKnob.style.transition = "";
            }, 320);

            currentPull = 0;
            didTrigger = false;
        }

        cordGroup.addEventListener("pointerdown", function (e) {
            isDragging = true;
            startY = e.clientY;
            currentPull = 0;
            didTrigger = false;
            cordGroup.setPointerCapture(e.pointerId);
        });

        cordGroup.addEventListener("pointermove", function (e) {
            if (!isDragging) return;
            currentPull = Math.max(0, e.clientY - startY);
            updateCord(currentPull);
            if (currentPull >= 24 && !didTrigger) {
                didTrigger = true;
                setStageOpen(!isStageOpen, true);
            }
        });

        cordGroup.addEventListener("pointerup", release);
        cordGroup.addEventListener("pointercancel", release);
        cordGroup.addEventListener("keydown", function (e) {
            if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                setStageOpen(!isStageOpen, true);
            }
        });
    }

    setupPullCord(lampCord, lampCordLine, lampCordKnob, 258);
    setupPullCord(blindCord, blindCordLine, blindCordKnob, 230);

    if (lampShadeTrigger) {
        lampShadeTrigger.addEventListener("click", function () {
            setStageOpen(!isStageOpen, true);
        });
    }

    if (blindCurtain) {
        blindCurtain.addEventListener("click", function () {
            setStageOpen(!isStageOpen, true);
        });
    }

    if (authContainer) {
        authContainer.addEventListener("pointerdown", function () {
            if (!isStageOpen) setStageOpen(true, true);
        });
    }

    document.querySelectorAll(".scene-dark-lamp .mood-btn").forEach(function (btn) {
        btn.addEventListener("click", function () {
            authPage.setAttribute("data-lamp-mood", this.getAttribute("data-lamp-mood"));
            document.querySelectorAll(".scene-dark-lamp .mood-btn").forEach(function (b) {
                b.classList.remove("active");
            });
            this.classList.add("active");
            if (!isStageOpen) setStageOpen(true, true);
        });
    });

    document.querySelectorAll(".scene-light-window .mood-btn").forEach(function (btn) {
        btn.addEventListener("click", function () {
            authPage.setAttribute("data-day-mood", this.getAttribute("data-day-mood"));
            document.querySelectorAll(".scene-light-window .mood-btn").forEach(function (b) {
                b.classList.remove("active");
            });
            this.classList.add("active");
            if (!isStageOpen) setStageOpen(true, true);
        });
    });

    // AI Bot theo dõi ô nhập liệu & che mắt khi nhập mật khẩu
    function trackInputEyes(inputEl) {
        if (!mascotPupils || !inputEl) return;
        const len = inputEl.value.length;
        const offsetX = Math.max(-3.2, Math.min(3.5, (len / 24) * 6.5 - 2.5));
        mascotPupils.style.transform = `translate(${offsetX.toFixed(1)}px, 1.5px)`;
    }

    const textInputs = authPage.querySelectorAll('input[type="text"], input[type="email"]');
    textInputs.forEach(function (input) {
        input.addEventListener("focus", function () {
            if (aiMascot) aiMascot.classList.remove("covering", "peeking");
            trackInputEyes(input);
        });
        input.addEventListener("input", function () {
            trackInputEyes(input);
        });
        input.addEventListener("blur", function () {
            if (mascotPupils) mascotPupils.style.transform = "translate(0px, 0px)";
        });
    });

    const passwordFields = authPage.querySelectorAll(".password-field");
    passwordFields.forEach(function (wrap) {
        const input = wrap.querySelector("input");
        const toggleBtn = wrap.querySelector(".toggle-password");
        if (!input) return;

        input.addEventListener("focus", function () {
            if (!aiMascot) return;
            const visible = input.type === "text";
            aiMascot.classList.toggle("peeking", visible);
            aiMascot.classList.toggle("covering", !visible);
        });

        input.addEventListener("blur", function () {
            if (aiMascot) aiMascot.classList.remove("covering", "peeking");
        });

        if (toggleBtn) {
            toggleBtn.addEventListener("click", function () {
                const show = input.type === "password";
                input.type = show ? "text" : "password";
                toggleBtn.textContent = show ? "🙈" : "👁️";
                if (aiMascot && document.activeElement === input) {
                    aiMascot.classList.toggle("peeking", show);
                    aiMascot.classList.toggle("covering", !show);
                }
                input.focus();
            });
        }
    });

    window.addEventListener("authsuccess", function () {
        setStageOpen(true, false);
        if (aiMascot) {
            aiMascot.classList.remove("covering", "peeking");
            aiMascot.classList.add("celebrate");
        }
    });
});