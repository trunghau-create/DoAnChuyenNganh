const { splitIntoChunks } = require("../services/chunk.service");
const { retrieveTopChunks } = require("../services/retrieval.service");
const { detectQueryProfile, generateStandardizedAnswer } = require("../services/ai.service");
const { verifyKnowledgeCard } = require("../services/verification.service");
const { readJSON } = require("../services/store.service");

function loadRuntimeConfig() {
    try {
        const cfg = readJSON("config");
        if (cfg && typeof cfg === "object") return cfg;
    } catch (_) {}
    return {};
}

async function handleChat(req, res, next) {
    const abortController = new AbortController();
    const onClose = () => {
        if (!res.writableEnded) {
            abortController.abort();
        }
    };
    res.on("close", onClose);

    const startedAt = Date.now();

    try {
        const cfg = loadRuntimeConfig();

        if (cfg.maintenanceMode === true) {
            return res.status(503).json({
                success: false,
                error: "Hệ thống đang tạm bảo trì. Vui lòng thử lại sau."
            });
        }

        const {
            message,
            mode = "document",
            level = "beginner",
            depth = "auto",
            documentName = "",
            documentText = "",
            chunks: incomingChunks = null
        } = req.body || {};

        const trimmedMessage = String(message || "").trim();
        if (!trimmedMessage) {
            return res.status(400).json({
                success: false,
                error: "Vui lòng nhập câu hỏi."
            });
        }

        let allChunks = [];
        if (Array.isArray(incomingChunks) && incomingChunks.length > 0) {
            allChunks = incomingChunks;
        } else if (documentText) {
            allChunks = splitIntoChunks(documentText);
        }

        const effectiveMode = mode === "document" && allChunks.length > 0 ? "document" : "open";
        if (effectiveMode === "open" && cfg.openKnowledgeEnabled === false) {
            return res.status(403).json({
                success: false,
                error: "Chế độ Kiến thức mở hiện đang tạm tắt trong cấu hình quản trị. Vui lòng chọn tài liệu để tra cứu."
            });
        }

        const profile = detectQueryProfile(trimmedMessage, level, depth);
        const retrievedChunks = effectiveMode === "document"
            ? retrieveTopChunks(trimmedMessage, allChunks, profile.maxChunks)
            : [];

        const rawCard = await generateStandardizedAnswer({
            message: trimmedMessage,
            mode: effectiveMode,
            level,
            depth: profile.name,
            documentName,
            retrievedChunks,
            abortSignal: abortController.signal
        });

        const { _meta, ...cardPayload } = rawCard;

        const supportedThreshold = Number.isFinite(Number(cfg.supportedThreshold))
            ? Number(cfg.supportedThreshold)
            : 70;
        const partialThreshold = Number.isFinite(Number(cfg.partialThreshold))
            ? Number(cfg.partialThreshold)
            : 40;

        const verifiedCard = verifyKnowledgeCard(cardPayload, retrievedChunks, effectiveMode, {
            supportedThreshold,
            partialThreshold
        });

        if (res.headersSent || res.writableEnded) return;

        res.json({
            success: true,
            mode: effectiveMode,
            level,
            depth: profile.name,
            meta: _meta || {
                profile: profile.name,
                profileLabel: profile.label,
                elapsedMs: Date.now() - startedAt,
                timeoutLimitSec: Math.round(profile.totalTimeoutMs / 1000)
            },
            retrievedChunks: retrievedChunks.map((c) => ({
                chunkId: c.chunkId,
                score: c.score,
                content: c.content
            })),
            card: verifiedCard,
            answer: verifiedCard.tier1_intuition?.one_sentence_summary || ""
        });
    } catch (error) {
        if (error?.code === "CLIENT_ABORTED" || res.headersSent || res.writableEnded) {
            return;
        }
        next(error);
    } finally {
        res.off("close", onClose);
    }
}

module.exports = { handleChat };