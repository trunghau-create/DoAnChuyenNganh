document.addEventListener("DOMContentLoaded", function () {
    const API_BASE =
        window.location.port === "5500" || window.location.protocol === "file:"
            ? "http://localhost:3000"
            : "";
    const API_URL = `${API_BASE}/api/chat`;

    const workspace = document.querySelector(".chatbot-workspace");
    const chatForm = document.getElementById("chatForm");
    const chatInput = document.getElementById("chatInput");
    const sendButton = document.getElementById("sendButton");
    const chatMessages = document.getElementById("chatMessages");
    const chatSuggestions = document.getElementById("chatSuggestions");
    const chatStatusBadge = document.getElementById("chatStatusBadge");

    const modeButtons = document.querySelectorAll(".mode-btn");
    const levelButtons = document.querySelectorAll(".level-btn");
    const depthButtons = document.querySelectorAll(".depth-btn");
    const documentSelect = document.getElementById("documentSelect");
    const selectedDocName = document.getElementById("selectedDocName");
    const selectedDocMeta = document.getElementById("selectedDocMeta");
    const newChatButton = document.getElementById("newChatButton");
    const goQuizButton = document.getElementById("goQuizButton");

    const toggleEvidenceBtn = document.getElementById("toggleEvidencePanel");
    const closeEvidenceBtn = document.getElementById("closeEvidencePanel");
    const evidenceCount = document.getElementById("evidenceCount");
    const evidenceDocLabel = document.getElementById("evidenceDocLabel");
    const evidencePanelBody = document.getElementById("evidencePanelBody");

    const DEPTH_CONFIG = {
        auto: {
            badge: "🤖 Tự động",
            loadingText: "Đang phân loại câu hỏi & truy xuất nguồn",
            maxHintSec: null,
            clientTimeoutMs: 180000 // Chốt trần cứng 3 phút
        },
        fast: {
            badge: "⚡ Nhanh",
            loadingText: "Đang trả lời nhanh",
            maxHintSec: 12,
            clientTimeoutMs: 22000
        },
        deep: {
            badge: "🔍 Sâu",
            loadingText: "Đang phân tích sâu 5 khối & kiểm chứng nguồn",
            maxHintSec: 60,
            clientTimeoutMs: 75000
        },
        expert: {
            badge: "🧠 Chuyên ngành",
            loadingText: "Đang suy luận thuật toán / chuyên ngành sâu",
            maxHintSec: 165,
            clientTimeoutMs: 180000 // Không bao giờ vượt quá 3 phút
        }
    };

    let documents = JSON.parse(localStorage.getItem("uploadedDocuments") || "[]");
    let selectedDocument = JSON.parse(localStorage.getItem("selectedDocument") || "null");
    let currentMode = selectedDocument ? "document" : "open";
    let currentLevel = "beginner";
    let currentDepth = "auto";
    let currentRetrievedChunks = [];
    let isSending = false;
    let activeAbortController = null;
    let activeAbortReason = null;

    function escapeHtml(str) {
        return String(str || "")
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;");
    }

    function updateKnowledgeTopicStats(topic, isCorrect) {
        const key = "knowledgeStats";
        const stats = JSON.parse(localStorage.getItem(key) || "{}");
        const name = topic || "Kiến thức chung";
        if (!stats[name]) {
            stats[name] = { correct: 0, incorrect: 0, lastReviewed: new Date().toISOString() };
        }
        if (isCorrect) stats[name].correct += 1;
        else stats[name].incorrect += 1;
        stats[name].lastReviewed = new Date().toISOString();
        localStorage.setItem(key, JSON.stringify(stats));
    }

    function incrementChatCount() {
        const count = Number(localStorage.getItem("chatInteractionCount") || 0) + 1;
        localStorage.setItem("chatInteractionCount", String(count));
    }

    function syncDocumentSelector() {
        documentSelect.innerHTML = "";

        if (documents.length === 0) {
            const opt = document.createElement("option");
            opt.value = "";
            opt.textContent = "Chưa có tài liệu nào";
            documentSelect.appendChild(opt);
            selectedDocument = null;
        } else {
            documents.forEach(function (doc, idx) {
                const opt = document.createElement("option");
                opt.value = String(idx);
                opt.textContent = doc.originalName;
                if (selectedDocument && selectedDocument.originalName === doc.originalName) {
                    opt.selected = true;
                }
                documentSelect.appendChild(opt);
            });

            if (!selectedDocument) {
                selectedDocument = documents[0];
                localStorage.setItem("selectedDocument", JSON.stringify(selectedDocument));
            }
        }

        updateDocumentCard();
    }

    function updateDocumentCard() {
        if (selectedDocument) {
            selectedDocName.textContent = selectedDocument.originalName;
            const chunkTotal = Array.isArray(selectedDocument.chunks) ? selectedDocument.chunks.length : 0;
            selectedDocMeta.textContent = `${chunkTotal} đoạn • ${(selectedDocument.textLength || 0).toLocaleString("vi-VN")} ký tự`;
        } else {
            selectedDocName.textContent = "Chưa chọn tài liệu";
            selectedDocMeta.textContent = "Chuyển sang Kiến thức mở hoặc tải tài liệu";
        }
        updateModeButtons();
    }

    function updateModeButtons() {
        modeButtons.forEach(function (btn) {
            btn.classList.toggle("active", btn.getAttribute("data-mode") === currentMode);
        });

        depthButtons.forEach(function (btn) {
            btn.classList.toggle("active", btn.getAttribute("data-depth") === currentDepth);
        });

        const levelLabels = {
            beginner: "🌱 Người mới",
            student: "🎓 Sinh viên",
            exam: "⚡ Ôn thi nhanh"
        };

        const depthInfo = DEPTH_CONFIG[currentDepth] || DEPTH_CONFIG.auto;

        chatStatusBadge.textContent =
            (currentMode === "document" ? "📄 Chế độ Tài liệu" : "🌐 Kiến thức mở") +
            " • " +
            (levelLabels[currentLevel] || "🌱 Người mới") +
            " • " +
            depthInfo.badge;
    }

    function renderWelcomeMessage() {
        chatMessages.innerHTML = "";
        const wrap = document.createElement("div");
        wrap.className = "chat-message ai";
        wrap.innerHTML = `
            <div class="message-avatar">AI</div>
            <div class="message-bubble">
                Xin chào! Đặt câu hỏi để nhận <strong>Thẻ Tri thức 5 Khối</strong> chuẩn hóa kèm đối chiếu bằng chứng gốc và bài kiểm tra nhanh 15 giây. Bạn có thể chọn độ sâu <strong>Nhanh (5–10s)</strong>, <strong>Sâu (30–60s)</strong> hoặc <strong>Chuyên ngành (&lt;3p)</strong> ở cột trái.
            </div>
        `;
        chatMessages.appendChild(wrap);
    }

    function appendUserMessage(text) {
        const wrap = document.createElement("div");
        wrap.className = "chat-message user";
        const avatar = document.createElement("div");
        avatar.className = "message-avatar";
        avatar.textContent = "Bạn";

        const bubble = document.createElement("div");
        bubble.className = "message-bubble";
        bubble.textContent = text;

        wrap.appendChild(avatar);
        wrap.appendChild(bubble);
        chatMessages.appendChild(wrap);
        chatMessages.scrollTop = chatMessages.scrollHeight;
    }

    function appendLoadingMessage(depthKey, onStop) {
        const cfg = DEPTH_CONFIG[depthKey] || DEPTH_CONFIG.auto;
        const wrap = document.createElement("div");
        wrap.className = "chat-message ai";

        const hintPart = cfg.maxHintSec ? ` / tối đa ${cfg.maxHintSec}s` : "";

        wrap.innerHTML = `
            <div class="message-avatar">AI</div>
            <div class="message-bubble loading-bubble">
                <div class="loading-bubble-row">
                    <span class="loading-status-text">${escapeHtml(cfg.loadingText)}... (0s${hintPart})</span>
                    <button type="button" class="stop-request-btn">⏹ Dừng</button>
                </div>
            </div>
        `;

        const statusTextEl = wrap.querySelector(".loading-status-text");
        const stopBtn = wrap.querySelector(".stop-request-btn");
        const startedAt = Date.now();

        const intervalId = setInterval(function () {
            const elapsedSec = Math.floor((Date.now() - startedAt) / 1000);
            if (statusTextEl) {
                statusTextEl.textContent = `${cfg.loadingText}... (${elapsedSec}s${hintPart})`;
            }
        }, 1000);

        if (stopBtn) {
            stopBtn.addEventListener("click", function () {
                stopBtn.disabled = true;
                stopBtn.textContent = "Đang dừng...";
                if (typeof onStop === "function") onStop();
            });
        }

        chatMessages.appendChild(wrap);
        chatMessages.scrollTop = chatMessages.scrollHeight;

        return {
            node: wrap,
            cleanup: function () {
                clearInterval(intervalId);
                wrap.remove();
            }
        };
    }

    function abortCurrentRequest(reason) {
        if (activeAbortController) {
            activeAbortReason = reason || "user";
            activeAbortController.abort();
        }
    }

    function getStatusBadgeInfo(status, score) {
        if (status === "SUPPORTED") {
            return { cls: "status-supported", text: `🟢 Đủ căn cứ${score != null ? " • " + score + "%" : ""}` };
        }
        if (status === "PARTIAL") {
            return { cls: "status-partial", text: `🟡 Căn cứ một phần${score != null ? " • " + score + "%" : ""}` };
        }
        if (status === "OPEN_KNOWLEDGE") {
            return { cls: "status-open", text: "🌐 Kiến thức mở" };
        }
        return { cls: "status-unsupported", text: `🔴 Thiếu căn cứ${score != null ? " • " + score + "%" : ""}` };
    }

    function renderEvidencePanel(chunks, highlightChunkId, quoteToHighlight, effectiveMode) {
        currentRetrievedChunks = chunks || [];
        evidenceCount.textContent = String(currentRetrievedChunks.length);
        const isDoc = (effectiveMode || currentMode) === "document";
        evidenceDocLabel.textContent =
            selectedDocument && isDoc
                ? selectedDocument.originalName
                : "Chế độ Kiến thức mở";

        evidencePanelBody.innerHTML = "";

        if (currentRetrievedChunks.length === 0) {
            evidencePanelBody.innerHTML = `<div class="evidence-empty">Không có đoạn tài liệu nguồn cho câu trả lời này.</div>`;
            return;
        }

        let targetEl = null;

        currentRetrievedChunks.forEach(function (chunk) {
            const card = document.createElement("div");
            card.className = "evidence-chunk-card";
            card.setAttribute("data-chunk-id", chunk.chunkId);

            if (highlightChunkId && chunk.chunkId === highlightChunkId) {
                card.classList.add("highlighted");
                targetEl = card;
            }

            let htmlContent = escapeHtml(chunk.content);
            if (highlightChunkId === chunk.chunkId && quoteToHighlight && quoteToHighlight.length >= 6) {
                const safeQuote = escapeHtml(quoteToHighlight.trim());
                const idx = htmlContent.toLowerCase().indexOf(safeQuote.toLowerCase());
                if (idx !== -1) {
                    htmlContent =
                        htmlContent.slice(0, idx) +
                        `<mark class="evidence-mark">${htmlContent.slice(idx, idx + safeQuote.length)}</mark>` +
                        htmlContent.slice(idx + safeQuote.length);
                }
            }

            card.innerHTML = `
                <div class="evidence-chunk-head">
                    <span>Đoạn #${escapeHtml(chunk.chunkId)}</span>
                    <span>Điểm BM25: ${chunk.score != null ? chunk.score : "-"}</span>
                </div>
                <div class="evidence-chunk-text">${htmlContent}</div>
            `;

            evidencePanelBody.appendChild(card);
        });

        if (targetEl) {
            workspace.classList.remove("evidence-collapsed");
            targetEl.scrollIntoView({ behavior: "smooth", block: "center" });
        }
    }

    function appendKnowledgeCard(data) {
        const card = data.card;
        const retrievedChunks = data.retrievedChunks || [];
        const meta = data.meta || null;
        const overall = getStatusBadgeInfo(card.overall_status, card.overall_confidence);
        const levelMap = { beginner: "🌱 Người mới", student: "🎓 Sinh viên", exam: "⚡ Ôn thi" };
        const profileMap = {
            fast: "⚡ Nhanh",
            deep: "🔍 Sâu",
            expert: "🧠 Chuyên ngành"
        };

        const wrap = document.createElement("div");
        wrap.className = "chat-message ai";

        const avatar = document.createElement("div");
        avatar.className = "message-avatar";
        avatar.textContent = "AI";

        const kc = document.createElement("article");
        kc.className = "knowledge-card";

        let speedBadgeHtml = "";
        if (meta) {
            const elapsedSec = meta.elapsedMs != null ? (meta.elapsedMs / 1000).toFixed(1) + "s" : "";
            const pLabel = profileMap[meta.profile] || meta.profileLabel || "AI";
            const debugTitle = [
                meta.modelUsed ? `Model: ${meta.modelUsed}` : "",
                meta.keySlot ? `Key: ${meta.keySlot}` : "",
                meta.timeoutLimitSec ? `Giới hạn: ${meta.timeoutLimitSec}s` : ""
            ]
                .filter(Boolean)
                .join(" | ");
            speedBadgeHtml = `<span class="status-pill kc-meta-pill" title="${escapeHtml(debugTitle)}">${escapeHtml(pLabel)}${elapsedSec ? " • " + elapsedSec : ""}</span>`;
        }

        // HEADER THẺ
        const headerHtml = `
            <div class="kc-header">
                <div class="kc-topic">${escapeHtml(card.topic || "Kết quả tra cứu")}</div>
                <div class="kc-badges">
                    <span class="status-pill ${overall.cls}">${overall.text}</span>
                    <span class="status-pill status-open">${levelMap[data.level] || "🌱 Người mới"}</span>
                    ${speedBadgeHtml}
                </div>
            </div>
        `;

        // KHỐI 1: HIỂU TRONG 10 GIÂY
        const t1 = card.tier1_intuition || {};
        const block1Html = `
            <div class="kc-block kc-intuition">
                <div class="kc-block-title">1. Hiểu nhanh trong 10 giây</div>
                <div class="kc-summary">${escapeHtml(t1.one_sentence_summary || "")}</div>
                <div class="kc-analogy">💡 <strong>Liên tưởng:</strong> ${escapeHtml(t1.real_world_analogy || "")}</div>
            </div>
        `;

        // KHỐI 2: NHẬN ĐỊNH & BẰNG CHỨNG
        const claims = Array.isArray(card.tier2_claims) ? card.tier2_claims : [];
        const claimsHtml = claims
            .map(function (c, i) {
                const st = getStatusBadgeInfo(c.verification_status, c.match_score);
                const citeBtn = c.chunk_id
                    ? `<button type="button" class="cite-btn" data-chunk-id="${escapeHtml(c.chunk_id)}" data-claim-index="${i}">📄 Xem đoạn #${escapeHtml(c.chunk_id)}</button>`
                    : "";
                const quoteHtml = c.exact_quote
                    ? `<span class="kc-claim-quote">“${escapeHtml(c.exact_quote)}”</span>`
                    : "";
                const warnHtml = c.warning
                    ? `<div class="kc-claim-warning">⚠️ ${escapeHtml(c.warning)}</div>`
                    : "";

                return `
                    <div class="kc-claim-item">
                        <div class="kc-claim-head">
                            <strong>${escapeHtml(c.title || "Nhận định " + (i + 1))}</strong>
                            <span class="status-pill ${st.cls}">${st.text}</span>
                        </div>
                        <div class="kc-claim-body">${escapeHtml(c.content || "")}</div>
                        <div class="kc-claim-meta">${citeBtn}${quoteHtml}</div>
                        ${warnHtml}
                    </div>
                `;
            })
            .join("");

        const block2Html = `
            <div class="kc-block">
                <div class="kc-block-title">2. Bản chất cốt lõi &amp; Đối chiếu bằng chứng</div>
                <div class="kc-claims-list">${claimsHtml}</div>
            </div>
        `;

        // Đánh số liên tục để chế độ Nhanh (ẩn khối 3-4) vẫn hiển thị gọn 1 -> 2 -> 3
        let nextBlockNumber = 3;

        // KHỐI 3: TỪ ĐIỂN THUẬT NGỮ
        const glossary = Array.isArray(card.tier3_glossary) ? card.tier3_glossary : [];
        let block3Html = "";
        if (glossary.length > 0) {
            block3Html = `
            <div class="kc-block">
                <div class="kc-block-title">${nextBlockNumber}. Giải mã thuật ngữ</div>
                <div class="kc-glossary-grid">
                    ${glossary
                        .map(function (g) {
                            return `<div class="glossary-chip"><strong>${escapeHtml(g.term)}</strong><span>${escapeHtml(g.definition)}</span></div>`;
                        })
                        .join("")}
                </div>
            </div>`;
            nextBlockNumber += 1;
        }

        // KHỐI 4: SƠ ĐỒ QUY TRÌNH
        const steps = Array.isArray(card.tier4_steps) ? card.tier4_steps : [];
        let block4Html = "";
        if (steps.length > 0) {
            block4Html = `
            <div class="kc-block">
                <div class="kc-block-title">${nextBlockNumber}. Mạch tư duy / Quy trình</div>
                <div class="kc-steps-list">
                    ${steps
                        .map(function (s, idx) {
                            return `
                                <div class="kc-step-row">
                                    <span class="kc-step-num">${s.step || idx + 1}</span>
                                    <div class="kc-step-text">
                                        <strong>${escapeHtml(s.label)}</strong>
                                        <p>${escapeHtml(s.detail)}</p>
                                    </div>
                                </div>
                            `;
                        })
                        .join("")}
                </div>
            </div>`;
            nextBlockNumber += 1;
        }

        // KHỐI CUỐI: MICRO-CHECK 15s & CÂU HỎI TIẾP THEO
        const action = card.tier5_action || {};
        const mc = action.micro_check || null;
        const nextQs = Array.isArray(action.next_questions) ? action.next_questions : [];

        const mcHtml =
            mc && Array.isArray(mc.options) && mc.options.length > 0
                ? `
                <div class="kc-mc-question">${escapeHtml(mc.question)}</div>
                <div class="kc-mc-options">
                    ${mc.options
                        .map(function (opt, idx) {
                            const letter = ["A", "B", "C", "D"][idx] || idx + 1;
                            return `<button type="button" class="kc-mc-btn" data-opt-index="${idx}">${letter}. ${escapeHtml(opt)}</button>`;
                        })
                        .join("")}
                </div>
                <div class="kc-mc-explain"></div>
            `
                : "";

        const nextHtml = nextQs.length
            ? `
                <div class="kc-next-list">
                    ${nextQs
                        .map(function (q) {
                            return `<button type="button" class="kc-next-btn">${escapeHtml(q)}</button>`;
                        })
                        .join("")}
                </div>
            `
            : "";

        const block5Html = `
            <div class="kc-block">
                <div class="kc-block-title">${nextBlockNumber}. Micro-Check 15 giây (+10 🪙) &amp; Định hướng tiếp</div>
                ${mcHtml}
                ${nextHtml}
            </div>
        `;

        kc.innerHTML = headerHtml + block1Html + block2Html + block3Html + block4Html + block5Html;

        // Gắn sự kiện click trích dẫn -> Highlight đoạn gốc bên panel phải
        kc.querySelectorAll(".cite-btn").forEach(function (btn) {
            btn.addEventListener("click", function () {
                const cid = this.getAttribute("data-chunk-id");
                const cIdx = Number(this.getAttribute("data-claim-index"));
                const quote = claims[cIdx] ? claims[cIdx].exact_quote : "";
                renderEvidencePanel(retrievedChunks, cid, quote, data.mode);
            });
        });

        // Gắn sự kiện Micro-Check 15 giây
        if (mc) {
            const mcButtons = kc.querySelectorAll(".kc-mc-btn");
            const mcExplain = kc.querySelector(".kc-mc-explain");
            let answered = false;

            mcButtons.forEach(function (btn) {
                btn.addEventListener("click", function () {
                    if (answered) return;
                    answered = true;

                    const picked = Number(this.getAttribute("data-opt-index"));
                    const correctIdx = Number(mc.correct_index);

                    mcButtons.forEach(function (b, idx) {
                        b.disabled = true;
                        if (idx === correctIdx) b.classList.add("correct");
                    });

                    const isRight = picked === correctIdx;
                    if (!isRight) this.classList.add("wrong");

                    updateKnowledgeTopicStats(card.topic, isRight);

                    if (isRight && window.AILearningStore) {
                        window.AILearningStore.addStudyReward(10, `Micro-Check: ${card.topic || "Tra cứu AI"}`);
                    }

                    if (mcExplain) {
                        mcExplain.textContent =
                            (isRight ? "✅ Chính xác! " : "❌ Chưa đúng. ") + (mc.explanation || "");
                    }
                });
            });
        }

        // Gắn sự kiện câu hỏi định hướng tiếp theo
        kc.querySelectorAll(".kc-next-btn").forEach(function (btn) {
            btn.addEventListener("click", function () {
                sendQuestion(this.textContent.trim());
            });
        });

        wrap.appendChild(avatar);
        wrap.appendChild(kc);
        chatMessages.appendChild(wrap);
        chatMessages.scrollTop = chatMessages.scrollHeight;

        renderEvidencePanel(retrievedChunks, null, null, data.mode);
    }

    async function sendQuestion(rawMessage) {
        const message = String(rawMessage || "").trim();
        if (!message || isSending) return;

        if (currentMode === "document" && !selectedDocument) {
            if (window.AILearningStore) {
                window.AILearningStore.showToast("Chưa có tài liệu, tự động chuyển sang Kiến thức mở.");
            }
            currentMode = "open";
            updateModeButtons();
        }

        const depthCfg = DEPTH_CONFIG[currentDepth] || DEPTH_CONFIG.auto;

        isSending = true;
        sendButton.disabled = true;
        chatInput.value = "";

        appendUserMessage(message);

        activeAbortController = new AbortController();
        activeAbortReason = null;

        const loadingHandle = appendLoadingMessage(currentDepth, function () {
            abortCurrentRequest("user");
        });

        const safetyTimer = setTimeout(function () {
            abortCurrentRequest("timeout");
        }, depthCfg.clientTimeoutMs);

        try {
            const payload = {
                message,
                mode: currentMode,
                level: currentLevel,
                depth: currentDepth,
                documentName: selectedDocument ? selectedDocument.originalName : "",
                documentText: selectedDocument && currentMode === "document" ? selectedDocument.text : "",
                chunks: selectedDocument && currentMode === "document" ? selectedDocument.chunks : []
            };

            const response = await fetch(API_URL, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload),
                signal: activeAbortController.signal
            });

            const rawText = await response.text();
            let data = {};
            try {
                data = rawText ? JSON.parse(rawText) : {};
            } catch (_) {
                data = { error: "Máy chủ trả về dữ liệu không hợp lệ." };
            }

            loadingHandle.cleanup();

            if (!response.ok || !data.card) {
                throw new Error(data.error || data.message || "Không nhận được phản hồi từ AI.");
            }

            incrementChatCount();
            appendKnowledgeCard(data);
        } catch (error) {
            loadingHandle.cleanup();

            let msg = error.message || "Không thể kết nối máy chủ backend.";
            if (error.name === "AbortError") {
                if (activeAbortReason === "user") {
                    msg = "⏹ Đã dừng yêu cầu theo thao tác của bạn.";
                } else if (activeAbortReason === "timeout") {
                    msg = "⏱ Yêu cầu vượt quá giới hạn tối đa (không để treo quá 3 phút). Hãy thử chuyển sang chế độ Nhanh hoặc chia nhỏ câu hỏi.";
                } else {
                    return;
                }
            } else {
                msg = `⚠️ ${msg}`;
            }

            const errNode = document.createElement("div");
            errNode.className = "chat-message ai";
            errNode.innerHTML = `
                <div class="message-avatar">AI</div>
                <div class="message-bubble">${escapeHtml(msg)}</div>
            `;
            chatMessages.appendChild(errNode);
            chatMessages.scrollTop = chatMessages.scrollHeight;
        } finally {
            clearTimeout(safetyTimer);
            activeAbortController = null;
            activeAbortReason = null;
            isSending = false;
            sendButton.disabled = false;
            chatInput.focus();
        }
    }

    // SỰ KIỆN ĐIỀU KHIỂN
    modeButtons.forEach(function (btn) {
        btn.addEventListener("click", function () {
            currentMode = this.getAttribute("data-mode");
            updateModeButtons();
        });
    });

    levelButtons.forEach(function (btn) {
        btn.addEventListener("click", function () {
            currentLevel = this.getAttribute("data-level");
            levelButtons.forEach(function (b) {
                b.classList.toggle("active", b === btn);
            });
            updateModeButtons();
        });
    });

    depthButtons.forEach(function (btn) {
        btn.addEventListener("click", function () {
            currentDepth = this.getAttribute("data-depth") || "auto";
            updateModeButtons();
        });
    });

    documentSelect.addEventListener("change", function () {
        const idx = Number(this.value);
        if (!Number.isNaN(idx) && documents[idx]) {
            selectedDocument = documents[idx];
            localStorage.setItem("selectedDocument", JSON.stringify(selectedDocument));
            currentMode = "document";
            updateDocumentCard();
        }
    });

    chatForm.addEventListener("submit", function (e) {
        e.preventDefault();
        sendQuestion(chatInput.value);
    });

    chatSuggestions.querySelectorAll(".suggestion-button").forEach(function (btn) {
        btn.addEventListener("click", function () {
            sendQuestion(this.textContent.trim());
        });
    });

    newChatButton.addEventListener("click", function () {
        abortCurrentRequest("reset");
        renderWelcomeMessage();
        renderEvidencePanel([], null, null, currentMode);
    });

    goQuizButton.addEventListener("click", function () {
        window.location.href = "quiz.html";
    });

    toggleEvidenceBtn.addEventListener("click", function () {
        workspace.classList.toggle("evidence-collapsed");
    });

    closeEvidenceBtn.addEventListener("click", function () {
        workspace.classList.add("evidence-collapsed");
    });

    syncDocumentSelector();
    renderWelcomeMessage();
});