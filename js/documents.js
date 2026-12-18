document.addEventListener("DOMContentLoaded", function () {
    const API_BASE = window.location.port === "3000" ? "" : "http://localhost:3000";
    const MAX_FILE_SIZE = 10 * 1024 * 1024;
    const ALLOWED_EXTENSIONS = ["docx", "pdf", "txt"];

    const documentFile = document.getElementById("documentFile");
    const uploadButton = document.getElementById("uploadButton");
    const uploadArea = document.getElementById("uploadArea");
    const uploadProgress = document.getElementById("uploadProgress");
    const uploadProgressFill = document.getElementById("uploadProgressFill");
    const uploadProgressText = document.getElementById("uploadProgressText");
    const documentsList = document.getElementById("documentsList");
    const documentCount = document.querySelector(".document-count");
    const documentSearch = document.getElementById("documentSearch");

    const chunkModal = document.getElementById("chunkModal");
    const chunkModalBackdrop = document.getElementById("chunkModalBackdrop");
    const chunkModalClose = document.getElementById("chunkModalClose");
    const chunkModalTitle = document.getElementById("chunkModalTitle");
    const chunkModalMeta = document.getElementById("chunkModalMeta");
    const chunkModalBody = document.getElementById("chunkModalBody");

    // Tạo vùng hiển thị trạng thái / lỗi ngay trong khung upload
    let statusBanner = document.getElementById("uploadStatusBanner");
    if (!statusBanner && uploadArea) {
        statusBanner = document.createElement("p");
        statusBanner.id = "uploadStatusBanner";
        statusBanner.style.marginTop = "14px";
        statusBanner.style.fontSize = "13.5px";
        statusBanner.style.fontWeight = "600";
        uploadArea.appendChild(statusBanner);
    }

    let documents = [];

    function showStatus(msg, isError) {
        if (statusBanner) {
            statusBanner.textContent = msg || "";
            statusBanner.style.color = isError ? "var(--danger, #ef4444)" : "var(--success-text, #047857)";
        }
        if (msg && window.AILearningStore && window.AILearningStore.showToast) {
            window.AILearningStore.showToast(msg);
        }
    }

    function getExtension(name) {
        const parts = String(name || "").split(".");
        return parts.length > 1 ? parts.pop().toLowerCase() : "doc";
    }

    function formatSize(bytes) {
        const n = Number(bytes || 0);
        if (n < 1024) return n + " B";
        if (n < 1024 * 1024) return (n / 1024).toFixed(1) + " KB";
        return (n / 1024 / 1024).toFixed(2) + " MB";
    }

    function splitIntoChunks(rawText, maxChars, overlap) {
        maxChars = maxChars || 700;
        overlap = overlap || 100;
        const clean = String(rawText || "")
            .replace(/\r\n/g, "\n")
            .replace(/[ \t]+/g, " ")
            .replace(/\n{3,}/g, "\n\n")
            .trim();
        if (!clean) return [];

        const chunks = [];
        let start = 0;
        let index = 1;

        while (start < clean.length) {
            let end = Math.min(start + maxChars, clean.length);
            if (end < clean.length) {
                const bp = Math.max(
                    clean.lastIndexOf("\n\n", end),
                    clean.lastIndexOf(". ", end),
                    clean.lastIndexOf("! ", end),
                    clean.lastIndexOf("? ", end)
                );
                if (bp > start + Math.floor(maxChars * 0.5)) end = bp + 1;
            }
            const content = clean.slice(start, end).trim();
            if (content) {
                chunks.push({ chunkId: "C" + index, index, content, charCount: content.length });
                index++;
            }
            if (end >= clean.length) break;
            start = Math.max(end - overlap, start + 1);
        }
        return chunks;
    }

    function normalizeDoc(doc, idx) {
        const text = doc.text || "";
        const chunks = Array.isArray(doc.chunks) && doc.chunks.length > 0
            ? doc.chunks
            : splitIntoChunks(text);
        return {
            id: doc.id || "doc-" + idx + "-" + (doc.fileName || doc.originalName),
            originalName: doc.originalName || "Tài liệu không tên",
            fileName: doc.fileName || doc.originalName || "",
            fileType: doc.fileType || getExtension(doc.originalName),
            size: Number(doc.size || 0),
            textLength: Number(doc.textLength || text.length),
            text,
            chunks,
            status: doc.status || "Ready",
            uploadedAt: doc.uploadedAt || new Date().toLocaleDateString("vi-VN")
        };
    }

    function saveLocalCache(list) {
        try {
            localStorage.setItem("uploadedDocuments", JSON.stringify(list));
        } catch (_) {
            // Nếu vượt giới hạn 5MB của trình duyệt, lược bỏ bản sao text thô và giữ nguyên chunks
            try {
                const compact = list.map(function (d) {
                    return Object.assign({}, d, { text: "" });
                });
                localStorage.setItem("uploadedDocuments", JSON.stringify(compact));
            } catch (__) {}
        }
    }

    function saveSelectedDoc(doc) {
        try {
            localStorage.setItem("selectedDocument", JSON.stringify(doc));
        } catch (_) {
            try {
                localStorage.setItem("selectedDocument", JSON.stringify(Object.assign({}, doc, { text: "" })));
            } catch (__) {}
        }
    }

    async function loadDocumentsFromServer() {
        try {
            const res = await fetch(API_BASE + "/api/documents");
            const data = await res.json();
            if (res.ok && Array.isArray(data.documents)) {
                documents = data.documents.map(normalizeDoc);
                saveLocalCache(documents);
                renderDocuments();
                return;
            }
        } catch (err) {
            console.warn("Không tải được danh sách từ server, dùng bộ nhớ tạm:", err.message);
        }

        try {
            const raw = JSON.parse(localStorage.getItem("uploadedDocuments") || "[]");
            documents = raw.map(normalizeDoc);
        } catch (_) {
            documents = [];
        }
        renderDocuments();
    }

    function setProgress(visible, percent, text) {
        if (!uploadProgress) return;
        uploadProgress.hidden = !visible;
        if (uploadProgressFill) uploadProgressFill.style.width = percent + "%";
        if (uploadProgressText && text) uploadProgressText.textContent = text;
    }

    async function handleFileUpload(file) {
        if (!file) return;

        const ext = getExtension(file.name);
        if (!ALLOWED_EXTENSIONS.includes(ext)) {
            showStatus("Chỉ hỗ trợ tệp PDF, DOCX hoặc TXT (không hỗ trợ .doc cũ).", true);
            documentFile.value = "";
            return;
        }

        if (file.size > MAX_FILE_SIZE) {
            showStatus("Tệp vượt quá giới hạn 10 MB.", true);
            documentFile.value = "";
            return;
        }

        uploadButton.disabled = true;
        uploadButton.textContent = "Đang xử lý...";
        showStatus(`Đang tải "${file.name}" lên máy chủ...`, false);
        setProgress(true, 35, "Đang gửi tệp & trích xuất văn bản...");

        try {
            const formData = new FormData();
            formData.append("document", file);

            const response = await fetch(API_BASE + "/api/documents/upload", {
                method: "POST",
                body: formData
            });

            const rawText = await response.text();
            let data = {};
            try {
                data = JSON.parse(rawText);
            } catch (_) {
                throw new Error("Máy chủ phản hồi sai định dạng. Hãy kiểm tra node server.js.");
            }

            if (!response.ok) {
                throw new Error(data.error || data.message || "Không thể xử lý tài liệu.");
            }

            const newDoc = normalizeDoc(data.document, 0);
            documents.unshift(newDoc);
            saveLocalCache(documents);
            saveSelectedDoc(newDoc);

            setProgress(true, 100, `Hoàn tất • ${newDoc.chunks.length} đoạn`);
            renderDocuments();
            showStatus(`✅ Đã tải thành công "${newDoc.originalName}" (${newDoc.chunks.length} đoạn).`, false);
        } catch (error) {
            console.error("Upload error:", error);
            const msg =
                error instanceof TypeError || String(error.message).includes("Failed to fetch")
                    ? "Không kết nối được server (http://localhost:3000). Hãy kiểm tra cửa sổ PowerShell chạy server."
                    : error.message;
            showStatus("❌ " + msg, true);
        } finally {
            uploadButton.disabled = false;
            uploadButton.textContent = "+ Tải tài liệu";
            documentFile.value = "";
            setTimeout(function () {
                setProgress(false, 0, "");
            }, 900);
        }
    }

    function openChunkModal(doc) {
        if (!chunkModal) return;
        chunkModalTitle.textContent = doc.originalName;
        chunkModalMeta.textContent = `${doc.chunks.length} đoạn • ${doc.textLength.toLocaleString("vi-VN")} ký tự • ${doc.fileType.toUpperCase()}`;
        chunkModalBody.innerHTML = "";

        doc.chunks.forEach(function (chunk) {
            const box = document.createElement("div");
            box.className = "chunk-item";

            const head = document.createElement("div");
            head.className = "chunk-item-head";
            head.innerHTML = `<span>Đoạn #${chunk.chunkId}</span><span>${chunk.charCount || chunk.content.length} ký tự</span>`;

            const body = document.createElement("div");
            body.className = "chunk-item-text";
            body.textContent = chunk.content;

            box.appendChild(head);
            box.appendChild(body);
            chunkModalBody.appendChild(box);
        });

        chunkModal.hidden = false;
    }

    function closeChunkModal() {
        if (chunkModal) chunkModal.hidden = true;
    }

    function renderDocuments(list) {
        const items = list || documents;
        const selectedDoc = JSON.parse(localStorage.getItem("selectedDocument") || "null");

        documentsList.innerHTML = "";
        if (documentCount) documentCount.textContent = documents.length + " tài liệu";

        if (items.length === 0) {
            const emptyCard = document.createElement("article");
            emptyCard.className = "document-card";
            emptyCard.innerHTML = `
                <div class="document-icon">DOC</div>
                <div class="document-info">
                    <h3>Chưa có tài liệu</h3>
                    <div class="document-meta"><span>Tải lên PDF, DOCX hoặc TXT để bắt đầu</span></div>
                </div>
            `;
            documentsList.appendChild(emptyCard);
            return;
        }

        items.forEach(function (doc) {
            const card = document.createElement("article");
            card.className = "document-card";
            if (selectedDoc && (selectedDoc.id === doc.id || selectedDoc.fileName === doc.fileName)) {
                card.classList.add("active-doc");
            }

            const icon = document.createElement("div");
            icon.className = "document-icon";
            icon.textContent = (doc.fileType || "doc").toUpperCase();

            const info = document.createElement("div");
            info.className = "document-info";

            const title = document.createElement("h3");
            title.textContent = doc.originalName;
            title.title = doc.originalName;

            const meta = document.createElement("div");
            meta.className = "document-meta";
            meta.innerHTML = `
                <span>${formatSize(doc.size)}</span>
                <span>•</span>
                <span>${doc.chunks.length} đoạn</span>
                <span>•</span>
                <span>${doc.textLength.toLocaleString("vi-VN")} ký tự</span>
                <span class="document-status">Sẵn sàng</span>
            `;

            info.appendChild(title);
            info.appendChild(meta);

            const actions = document.createElement("div");
            actions.className = "document-actions";

            const chunksBtn = document.createElement("button");
            chunksBtn.type = "button";
            chunksBtn.className = "btn-icon-action";
            chunksBtn.textContent = `🔍 ${doc.chunks.length} đoạn`;
            chunksBtn.addEventListener("click", function () {
                openChunkModal(doc);
            });

            const quizBtn = document.createElement("button");
            quizBtn.type = "button";
            quizBtn.className = "btn-icon-action";
            quizBtn.textContent = "📝 Quiz";
            quizBtn.addEventListener("click", function () {
                saveSelectedDoc(doc);
                window.location.href = "quiz.html";
            });

            const askBtn = document.createElement("button");
            askBtn.type = "button";
            askBtn.className = "btn btn-primary btn-sm";
            askBtn.textContent = "🤖 Hỏi AI";
            askBtn.addEventListener("click", function () {
                saveSelectedDoc(doc);
                window.location.href = "chatbot.html";
            });

            const deleteBtn = document.createElement("button");
            deleteBtn.type = "button";
            deleteBtn.className = "btn-icon-action btn-delete-doc";
            deleteBtn.textContent = "🗑️";
            deleteBtn.title = "Xóa tài liệu";
            deleteBtn.addEventListener("click", async function () {
                try {
                    await fetch(API_BASE + "/api/documents/" + encodeURIComponent(doc.id), {
                        method: "DELETE"
                    });
                } catch (_) {}

                documents = documents.filter(function (item) {
                    return item.id !== doc.id;
                });
                saveLocalCache(documents);
                if (selectedDoc && selectedDoc.id === doc.id) {
                    localStorage.removeItem("selectedDocument");
                }
                renderDocuments();
                showStatus("Đã xóa tài liệu.", false);
            });

            actions.appendChild(chunksBtn);
            actions.appendChild(quizBtn);
            actions.appendChild(askBtn);
            actions.appendChild(deleteBtn);

            card.appendChild(icon);
            card.appendChild(info);
            card.appendChild(actions);
            documentsList.appendChild(card);
        });
    }

    if (uploadButton) {
        uploadButton.addEventListener("click", function () {
            documentFile.click();
        });
    }

    if (documentFile) {
        documentFile.addEventListener("change", function () {
            handleFileUpload(documentFile.files[0]);
        });
    }

    if (uploadArea) {
        ["dragenter", "dragover"].forEach(function (ev) {
            uploadArea.addEventListener(ev, function (e) {
                e.preventDefault();
                uploadArea.classList.add("drag-over");
            });
        });

        ["dragleave", "drop"].forEach(function (ev) {
            uploadArea.addEventListener(ev, function (e) {
                e.preventDefault();
                uploadArea.classList.remove("drag-over");
            });
        });

        uploadArea.addEventListener("drop", function (e) {
            e.preventDefault();
            const file = e.dataTransfer && e.dataTransfer.files[0];
            handleFileUpload(file);
        });
    }

    if (documentSearch) {
        documentSearch.addEventListener("input", function () {
            const keyword = documentSearch.value.trim().toLowerCase();
            const filtered = documents.filter(function (item) {
                return item.originalName.toLowerCase().includes(keyword);
            });
            renderDocuments(filtered);
        });
    }

    if (chunkModalBackdrop) chunkModalBackdrop.addEventListener("click", closeChunkModal);
    if (chunkModalClose) chunkModalClose.addEventListener("click", closeChunkModal);
    document.addEventListener("keydown", function (e) {
        if (e.key === "Escape") closeChunkModal();
    });

    loadDocumentsFromServer();
});