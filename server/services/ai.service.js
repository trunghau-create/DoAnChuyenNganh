const {
    aiClients,
    DEFAULT_MODEL,
    FAST_MODEL,
    DEEP_MODEL,
    EXPERT_MODEL,
    FALLBACK_MODELS,
    hasApiKey
} = require("../config/ai");
const { readJSON } = require("./store.service");

// Bộ nhớ tạm cooldown & danh sách model không hỗ trợ thinkingConfig
const modelCooldowns = new Map();       // modelName -> timestamp hết hạn
const invalidKeyCooldowns = new Map();  // keyIndex -> timestamp hết hạn
const pairCooldowns = new Map();        // `${keyIndex}::${modelName}` -> timestamp hết hạn
const noThinkingModels = new Set();     // modelName không nhận thinkingConfig
let roundRobinCursor = 0;

// Schema đầy đủ 5 khối (dùng cho deep & expert)
const KNOWLEDGE_CARD_SCHEMA = {
    type: "OBJECT",
    properties: {
        topic: { type: "STRING" },
        insufficient_evidence: { type: "BOOLEAN" },
        tier1_intuition: {
            type: "OBJECT",
            properties: {
                one_sentence_summary: { type: "STRING" },
                real_world_analogy: { type: "STRING" }
            },
            required: ["one_sentence_summary", "real_world_analogy"]
        },
        tier2_claims: {
            type: "ARRAY",
            items: {
                type: "OBJECT",
                properties: {
                    title: { type: "STRING" },
                    content: { type: "STRING" },
                    chunk_id: { type: "STRING", nullable: true },
                    exact_quote: { type: "STRING", nullable: true }
                },
                required: ["title", "content"]
            }
        },
        tier3_glossary: {
            type: "ARRAY",
            items: {
                type: "OBJECT",
                properties: {
                    term: { type: "STRING" },
                    definition: { type: "STRING" }
                },
                required: ["term", "definition"]
            }
        },
        tier4_steps: {
            type: "ARRAY",
            items: {
                type: "OBJECT",
                properties: {
                    step: { type: "INTEGER" },
                    label: { type: "STRING" },
                    detail: { type: "STRING" }
                },
                required: ["step", "label", "detail"]
            }
        },
        tier5_action: {
            type: "OBJECT",
            properties: {
                micro_check: {
                    type: "OBJECT",
                    properties: {
                        question: { type: "STRING" },
                        options: { type: "ARRAY", items: { type: "STRING" } },
                        correct_index: { type: "INTEGER" },
                        explanation: { type: "STRING" }
                    },
                    required: ["question", "options", "correct_index", "explanation"]
                },
                next_questions: {
                    type: "ARRAY",
                    items: { type: "STRING" }
                }
            },
            required: ["micro_check", "next_questions"]
        }
    },
    required: [
        "topic",
        "insufficient_evidence",
        "tier1_intuition",
        "tier2_claims",
        "tier3_glossary",
        "tier4_steps",
        "tier5_action"
    ]
};

// Schema rút gọn cho tầng fast (5-10s), vẫn tương thích ngược với giao diện 5 khối
const FAST_KNOWLEDGE_CARD_SCHEMA = {
    type: "OBJECT",
    properties: {
        topic: { type: "STRING" },
        insufficient_evidence: { type: "BOOLEAN" },
        tier1_intuition: {
            type: "OBJECT",
            properties: {
                one_sentence_summary: { type: "STRING" },
                real_world_analogy: { type: "STRING" }
            },
            required: ["one_sentence_summary", "real_world_analogy"]
        },
        tier2_claims: {
            type: "ARRAY",
            items: {
                type: "OBJECT",
                properties: {
                    title: { type: "STRING" },
                    content: { type: "STRING" },
                    chunk_id: { type: "STRING", nullable: true },
                    exact_quote: { type: "STRING", nullable: true }
                },
                required: ["title", "content"]
            }
        },
        tier5_action: {
            type: "OBJECT",
            properties: {
                micro_check: {
                    type: "OBJECT",
                    properties: {
                        question: { type: "STRING" },
                        options: { type: "ARRAY", items: { type: "STRING" } },
                        correct_index: { type: "INTEGER" },
                        explanation: { type: "STRING" }
                    },
                    required: ["question", "options", "correct_index", "explanation"]
                },
                next_questions: {
                    type: "ARRAY",
                    items: { type: "STRING" }
                }
            },
            required: ["micro_check", "next_questions"]
        }
    },
    required: [
        "topic",
        "insufficient_evidence",
        "tier1_intuition",
        "tier2_claims",
        "tier5_action"
    ]
};

const QUIZ_SCHEMA = {
    type: "OBJECT",
    properties: {
        title: { type: "STRING" },
        topic: { type: "STRING" },
        questions: {
            type: "ARRAY",
            items: {
                type: "OBJECT",
                properties: {
                    question: { type: "STRING" },
                    options: { type: "ARRAY", items: { type: "STRING" } },
                    correct_index: { type: "INTEGER" },
                    explanation: { type: "STRING" },
                    chunk_id: { type: "STRING", nullable: true },
                    quote: { type: "STRING", nullable: true }
                },
                required: ["question", "options", "correct_index", "explanation"]
            }
        }
    },
    required: ["title", "topic", "questions"]
};

const LEVEL_INSTRUCTIONS = {
    beginner: "Đối tượng: NGƯỜI NGOÀI NGÀNH / MỚI BẮT ĐẦU. Dùng ngôn ngữ đời thường, tránh thuật ngữ khó ở Khối 1, bắt buộc đưa ví dụ liên tưởng gần gũi và giải nghĩa mọi thuật ngữ chuyên môn ở Khối 3.",
    student: "Đối tượng: SINH VIÊN CHUYÊN NGÀNH. Giải thích chuẩn xác theo giáo trình, giữ thuật ngữ chuẩn kèm phân tích cơ chế rõ ràng.",
    exam: "Đối tượng: ÔN THI CẤP TỐC. Siêu ngắn gọn, cô đọng thành từ khóa trọng tâm, dễ học thuộc nhanh."
};

const QUERY_PROFILES = {
    fast: {
        name: "fast",
        label: "Nhanh (5–10s)",
        totalTimeoutMs: 12000,
        primaryTimeoutMs: 8000,
        maxChunks: 3,
        maxOutputTokens: 1000,
        thinkingBudget: 0,
        temperature: 0.15
    },
    deep: {
        name: "deep",
        label: "Chuyên sâu (30–60s)",
        totalTimeoutMs: 60000,
        primaryTimeoutMs: 42000,
        maxChunks: 6,
        maxOutputTokens: 3500,
        thinkingBudget: 1536,
        temperature: 0.2
    },
    expert: {
        name: "expert",
        label: "Chuyên ngành sâu (<3 phút)",
        totalTimeoutMs: 165000,
        primaryTimeoutMs: 130000,
        maxChunks: 8,
        maxOutputTokens: 6500,
        thinkingBudget: 4096,
        temperature: 0.2
    }
};

function detectQueryProfile(message = "", level = "", requestedDepth = "auto") {
    const normalized = String(requestedDepth || "auto").toLowerCase().trim();
    if (QUERY_PROFILES[normalized]) {
        return QUERY_PROFILES[normalized];
    }

    const q = String(message || "").toLowerCase().trim();

    const expertKeywords = [
        "thuật toán", "độ phức tạp", "big-o", "o(n", "chứng minh", "quy hoạch động",
        "chia để trị", "quay lui", "backtracking", "tham lam", "đồ thị", "dijkstra",
        "cây khung", "tối ưu hóa", "tối ưu code", "mã giả", "pseudocode",
        "phân tích chuyên sâu", "kiến trúc hệ thống", "giải chi tiết từng bước",
        "chạy tay", "ma trận", "pca", "fisher", "apriori", "fp-growth", "k-means"
    ];
    if (q.length > 220 || expertKeywords.some((kw) => q.includes(kw))) {
        return QUERY_PROFILES.expert;
    }

    const deepKeywords = [
        "phân tích", "so sánh", "đánh giá", "tóm tắt toàn bộ",
        "giải thích chi tiết", "quy trình", "ưu nhược điểm"
    ];
    const fastKeywords = [
        "là gì", "nghĩa là gì", "liệt kê", "kể tên", "ngắn gọn",
        "tóm tắt nhanh", "định nghĩa", "ví dụ ngắn", "khái niệm"
    ];

    if (level === "exam") {
        return QUERY_PROFILES.fast;
    }
    if (q.length <= 85 && fastKeywords.some((kw) => q.includes(kw)) && !deepKeywords.some((kw) => q.includes(kw))) {
        return QUERY_PROFILES.fast;
    }
    if (q.length <= 45 && !deepKeywords.some((kw) => q.includes(kw))) {
        return QUERY_PROFILES.fast;
    }

    return QUERY_PROFILES.deep;
}

function getActiveModel() {
    try {
        const cfg = readJSON("config");
        if (cfg && typeof cfg.aiModel === "string" && cfg.aiModel.trim()) {
            return cfg.aiModel.trim();
        }
    } catch (_) {}
    return DEFAULT_MODEL;
}

function buildModelCandidates(profileName) {
    const activeModel = getActiveModel();
    let raw = [];

    if (profileName === "fast" || profileName === "quiz") {
        raw = [FAST_MODEL, activeModel, ...FALLBACK_MODELS];
    } else if (profileName === "expert") {
        raw = [EXPERT_MODEL, activeModel, ...FALLBACK_MODELS];
    } else {
        raw = [activeModel, DEEP_MODEL, ...FALLBACK_MODELS];
    }

    return raw
        .map((m) => String(m || "").trim())
        .filter((m, idx, arr) => m.length > 0 && arr.indexOf(m) === idx);
}

function getOrderedClients() {
    if (aiClients.length <= 1) return aiClients;
    const start = roundRobinCursor % aiClients.length;
    roundRobinCursor = (roundRobinCursor + 1) % aiClients.length;
    return [...aiClients.slice(start), ...aiClients.slice(0, start)];
}

function isCoolingDown(map, key) {
    const until = map.get(key);
    if (!until) return false;
    if (Date.now() >= until) {
        map.delete(key);
        return false;
    }
    return true;
}

// Chỉ gắn thinkingBudget cho model hỗ trợ chắc chắn (không gắn cho dòng lite hoặc model từng báo 400)
function supportsThinkingBudget(modelName = "") {
    if (!modelName || noThinkingModels.has(modelName)) return false;
    const m = String(modelName).toLowerCase();
    if (m.includes("lite")) return false;
    return m.includes("2.5-flash") || m.includes("2.5-pro");
}

function classifyError(err) {
    const status = Number(err?.status || err?.code || 0);
    const rawMsg = String(err?.message || err || "");
    const lower = rawMsg.toLowerCase();

    const isKeyInvalid =
        lower.includes("api_key_invalid") ||
        lower.includes("api key not valid") ||
        lower.includes("invalid api key") ||
        lower.includes("permission_denied");

    return {
        status,
        shortMsg: rawMsg.replace(/\s+/g, " ").slice(0, 160),
        isAborted: err?.code === "CLIENT_ABORTED",
        isTimeout: err?.code === "AI_TIMEOUT" || status === 504,
        isBadRequest: status === 400 || lower.includes("invalid_argument"),
        isModelNotFound:
            status === 404 ||
            lower.includes("not_found") ||
            lower.includes("no longer available") ||
            lower.includes("is not found"),
        isAuthError: status === 401 || status === 403 || isKeyInvalid,
        isRateLimit:
            status === 429 ||
            lower.includes("resource_exhausted") ||
            lower.includes("quota") ||
            lower.includes("rate limit"),
        isOverloaded:
            status === 503 ||
            status === 500 ||
            lower.includes("unavailable") ||
            lower.includes("overloaded")
    };
}

function createAbortError() {
    const err = new Error("Yêu cầu đã được người dùng hủy.");
    err.status = 499;
    err.code = "CLIENT_ABORTED";
    return err;
}

function withTimeout(promise, ms, label, abortSignal) {
    promise.catch(() => {});

    if (abortSignal?.aborted) {
        return Promise.reject(createAbortError());
    }

    let timer = null;
    let onAbort = null;

    const racePromise = new Promise((_, reject) => {
        timer = setTimeout(() => {
            const err = new Error(`${label} vượt quá giới hạn ${Math.round(ms / 1000)}s`);
            err.status = 504;
            err.code = "AI_TIMEOUT";
            reject(err);
        }, ms);

        if (abortSignal) {
            onAbort = () => reject(createAbortError());
            abortSignal.addEventListener("abort", onAbort, { once: true });
        }
    });

    return Promise.race([promise, racePromise]).finally(() => {
        if (timer) clearTimeout(timer);
        if (abortSignal && onAbort) {
            abortSignal.removeEventListener("abort", onAbort);
        }
    });
}

function safeParseJSON(rawText) {
    const cleaned = String(rawText || "")
        .replace(/^```json\s*/i, "")
        .replace(/^```\s*/i, "")
        .replace(/```$/i, "")
        .trim();

    if (!cleaned) {
        const err = new Error("Mô hình trả về dữ liệu rỗng.");
        err.status = 502;
        throw err;
    }

    try {
        return JSON.parse(cleaned);
    } catch (parseErr) {
        const err = new Error("Phản hồi AI không đúng định dạng JSON (có thể bị cắt do quá dài).");
        err.status = 502;
        err.cause = parseErr;
        throw err;
    }
}

async function generateWithFallback(contents, baseConfig, profile = QUERY_PROFILES.deep, abortSignal = null) {
    if (!hasApiKey || aiClients.length === 0) {
        const err = new Error("Chưa cấu hình GEMINI_API_KEY trong server/.env.");
        err.status = 500;
        throw err;
    }

    const startedAt = Date.now();
    const deadline = startedAt + (profile.totalTimeoutMs || 60000);
    const candidates = buildModelCandidates(profile.name);
    const orderedClients = getOrderedClients();

    let lastError = null;
    let lastInfo = null;

    for (let mIdx = 0; mIdx < candidates.length; mIdx++) {
        if (abortSignal?.aborted) throw createAbortError();

        const modelName = candidates[mIdx];
        if (isCoolingDown(modelCooldowns, modelName)) {
            console.warn(`[AI Skip] model="${modelName}" đang tạm nghỉ do lỗi trước đó.`);
            continue;
        }

        const totalRemaining = deadline - Date.now();
        if (totalRemaining <= 1500) break;

        const isLastModel = mIdx === candidates.length - 1;
        const modelBudget = isLastModel
            ? totalRemaining
            : Math.min(profile.primaryTimeoutMs || totalRemaining, totalRemaining);
        const modelDeadline = Date.now() + modelBudget;

        for (let kIdx = 0; kIdx < orderedClients.length; kIdx++) {
            if (abortSignal?.aborted) throw createAbortError();

            const entry = orderedClients[kIdx];
            if (isCoolingDown(invalidKeyCooldowns, entry.index)) continue;

            const pairKey = `${entry.index}::${modelName}`;
            if (isCoolingDown(pairCooldowns, pairKey)) continue;

            const remainingForCall = Math.min(modelDeadline - Date.now(), deadline - Date.now());
            if (remainingForCall <= 1500) break;

            const requestConfig = {
                ...baseConfig,
                maxOutputTokens: baseConfig.maxOutputTokens || profile.maxOutputTokens
            };
            if (typeof profile.thinkingBudget === "number" && supportsThinkingBudget(modelName)) {
                requestConfig.thinkingConfig = { thinkingBudget: profile.thinkingBudget };
            }

            try {
                const response = await withTimeout(
                    entry.client.models.generateContent({
                        model: modelName,
                        contents,
                        config: requestConfig
                    }),
                    remainingForCall,
                    `${modelName} (${entry.id})`,
                    abortSignal
                );

                const elapsedMs = Date.now() - startedAt;
                console.log(
                    `[AI OK] profile=${profile.name} | model=${modelName} | ${entry.id} | ${(elapsedMs / 1000).toFixed(1)}s`
                );

                return {
                    response,
                    meta: {
                        profile: profile.name,
                        profileLabel: profile.label,
                        modelUsed: modelName,
                        keySlot: entry.id,
                        elapsedMs,
                        timeoutLimitSec: Math.round((profile.totalTimeoutMs || 60000) / 1000)
                    }
                };
            } catch (err) {
                lastError = err;
                let info = classifyError(err);
                lastInfo = info;

                if (info.isAborted) throw err;

                // Nếu lỗi 400 (INVALID_ARGUMENT) không phải do key, thử lại bỏ thinkingConfig & maxOutputTokens
                if (info.isBadRequest && !info.isAuthError && (requestConfig.thinkingConfig || requestConfig.maxOutputTokens)) {
                    if (requestConfig.thinkingConfig) {
                        noThinkingModels.add(modelName);
                    }
                    const retryRemaining = Math.min(modelDeadline - Date.now(), deadline - Date.now());
                    if (retryRemaining > 2000) {
                        try {
                            console.warn(
                                `[AI Retry 400] model="${modelName}" | ${entry.id} -> thử lại cấu hình chuẩn (bỏ thinkingConfig)`
                            );
                            const cleanConfig = { ...baseConfig };
                            delete cleanConfig.thinkingConfig;
                            const retryResp = await withTimeout(
                                entry.client.models.generateContent({
                                    model: modelName,
                                    contents,
                                    config: cleanConfig
                                }),
                                retryRemaining,
                                `${modelName} (${entry.id})`,
                                abortSignal
                            );

                            const elapsedMs = Date.now() - startedAt;
                            console.log(
                                `[AI OK] profile=${profile.name} | model=${modelName} (clean) | ${entry.id} | ${(elapsedMs / 1000).toFixed(1)}s`
                            );
                            return {
                                response: retryResp,
                                meta: {
                                    profile: profile.name,
                                    profileLabel: profile.label,
                                    modelUsed: modelName,
                                    keySlot: entry.id,
                                    elapsedMs,
                                    timeoutLimitSec: Math.round((profile.totalTimeoutMs || 60000) / 1000)
                                }
                            };
                        } catch (retryErr) {
                            lastError = retryErr;
                            info = classifyError(retryErr);
                            lastInfo = info;
                            if (info.isAborted) throw retryErr;
                        }
                    }
                }

                // 401/403 hoặc lỗi API key không hợp lệ -> khóa tạm key, đổi sang key tiếp theo
                if (info.isAuthError) {
                    invalidKeyCooldowns.set(entry.index, Date.now() + 10 * 60 * 1000);
                    console.warn(
                        `[AI Key Fallback] model="${modelName}" | ${entry.id} | status=${info.status} | ${info.shortMsg} -> thử key khác`
                    );
                    continue;
                }

                // 404: lỗi do model không tồn tại -> khóa tạm model 10 phút, chuyển model tiếp theo
                if (info.isModelNotFound) {
                    modelCooldowns.set(modelName, Date.now() + 10 * 60 * 1000);
                    console.warn(
                        `[AI Fallback] model="${modelName}" | ${entry.id} | status=404 | ${info.shortMsg} -> bỏ qua model`
                    );
                    break;
                }

                // 429: hết quota cặp (key, model) -> tạm nghỉ 60s, thử key tiếp theo
                if (info.isRateLimit) {
                    pairCooldowns.set(pairKey, Date.now() + 60 * 1000);
                    console.warn(
                        `[AI Key Fallback] model="${modelName}" | ${entry.id} | status=429 | ${info.shortMsg} -> thử key/model khác`
                    );
                    continue;
                }

                // 400 vẫn lỗi sau khi làm sạch config -> bỏ qua model này, thử model dự phòng tiếp theo
                if (info.isBadRequest) {
                    console.warn(
                        `[AI Fallback] model="${modelName}" | ${entry.id} | status=400 | ${info.shortMsg} -> thử model dự phòng`
                    );
                    break;
                }

                // 503/500 hoặc Timeout -> chuyển model dự phòng ngay
                if (info.isOverloaded || info.isTimeout) {
                    console.warn(
                        `[AI Fallback] model="${modelName}" | ${entry.id} | status=${info.status} | ${info.shortMsg} -> chuyển model dự phòng`
                    );
                    break;
                }

                throw lastError;
            }
        }
    }

    const totalSec = Math.round((profile.totalTimeoutMs || 60000) / 1000);

    if (lastInfo?.isTimeout) {
        const err = new Error(
            `Yêu cầu ở chế độ "${profile.label}" vượt quá giới hạn ${totalSec} giây. Bạn hãy rút gọn câu hỏi hoặc chuyển sang chế độ Nhanh.`
        );
        err.status = 504;
        throw err;
    }

    if (lastInfo?.isRateLimit) {
        const err = new Error(
            "Tất cả API key hiện đã chạm giới hạn lượt gọi (429). Vui lòng đợi khoảng 1 phút rồi thử lại."
        );
        err.status = 429;
        throw err;
    }

    if (lastInfo?.isAuthError) {
        const err = new Error(
            "API key trong server/.env không hợp lệ hoặc bị từ chối quyền. Hãy kiểm tra lại GEMINI_API_KEY."
        );
        err.status = 401;
        throw err;
    }

    if (lastInfo?.isModelNotFound) {
        const err = new Error(
            "Không tìm thấy mô hình Gemini khả dụng cho API key hiện tại. Hãy kiểm tra GEMINI_MODEL trong server/.env."
        );
        err.status = 502;
        throw err;
    }

    throw lastError || new Error("Không thể kết nối tới mô hình Gemini.");
}

async function generateStandardizedAnswer({
    message,
    mode,
    level,
    depth = "auto",
    documentName,
    retrievedChunks,
    abortSignal = null
}) {
    const profile = detectQueryProfile(message, level, depth);
    const levelGuide = LEVEL_INSTRUCTIONS[level] || LEVEL_INSTRUCTIONS.beginner;

    const limitedChunks = Array.isArray(retrievedChunks)
        ? retrievedChunks.slice(0, profile.maxChunks)
        : [];
    const isDocMode = mode === "document" && limitedChunks.length > 0;

    let contextBlock = "";
    if (isDocMode) {
        contextBlock = `
TÊN TÀI LIỆU: ${documentName || "Tài liệu học tập"}
CÁC ĐOẠN VĂN BẢN ĐƯỢC TRUY XUẤT (CHỈ DÙNG NGUỒN NÀY ĐỂ TRẢ LỜI):
${limitedChunks.map((c) => `[${c.chunkId}]\n${c.content}`).join("\n\n")}

QUY TẮC NGHIÊM NGẶT (CHẾ ĐỘ TÀI LIỆU):
- Chỉ kết luận dựa trên các đoạn [${limitedChunks.map((c) => c.chunkId).join(", ")}].
- Với mỗi nhận định trong tier2_claims, BẮT BUỘC điền đúng chunk_id (ví dụ "C1") và trích NGUYÊN VĂN 1 câu ngắn từ đoạn đó vào exact_quote. KHÔNG tự bịa câu trích dẫn.
- Nếu tài liệu không có thông tin để trả lời câu hỏi, đặt insufficient_evidence = true và nói rõ trong one_sentence_summary rằng tài liệu chưa đề cập.
`;
    } else {
        contextBlock = `
CHẾ ĐỘ KIẾN THỨC MỞ:
- Trả lời chuẩn xác kiến thức phổ thông, đặt chunk_id = null và exact_quote = "".
`;
    }

    let prompt = "";
    let schema = KNOWLEDGE_CARD_SCHEMA;

    if (profile.name === "fast") {
        schema = FAST_KNOWLEDGE_CARD_SCHEMA;
        prompt = `
Bạn là AI Learning Assistant ở CHẾ ĐỘ TRẢ LỜI NHANH (cô đọng, súc tích, đọc xong trong 15 giây).
Luôn trả lời bằng tiếng Việt và tuân thủ đúng JSON schema được yêu cầu.

${levelGuide}
${contextBlock}

YÊU CẦU ĐẦU RA NGẮN GỌN:
1. tier1_intuition:
  - one_sentence_summary: Đúng 1 câu chốt bản chất (<= 25 từ).
  - real_world_analogy: Đúng 1 câu ví dụ ngắn gọn.
2. tier2_claims: Từ 2 đến 3 ý cốt lõi ngắn gọn (mỗi ý 1–2 câu), có title, content, chunk_id, exact_quote.
3. tier5_action:
  - micro_check: 1 câu trắc nghiệm ngắn 4 lựa chọn (options gồm đúng 4 phần tử, correct_index từ 0 đến 3) + giải thích 1 câu.
  - next_questions: Đúng 2 câu hỏi gợi ý ngắn tiếp theo.

CÂU HỎI CỦA NGƯỜI DÙNG:
"${message}"
`;
    } else {
        const expertExtra = profile.name === "expert"
            ? `
YÊU CẦU CHUYÊN NGÀNH SÂU (THUẬT TOÁN / KỸ THUẬT):
- Phân tích rõ bản chất toán học/thuật toán, trường hợp biên, độ phức tạp thời gian/không gian (Big-O) nếu liên quan.
- Ở tier4_steps, trình bày rõ từng bước thực thi hoặc mạch chứng minh tuần tự (có thể kèm ví dụ nhỏ chạy tay).
- Tập trung vào độ chính xác học thuật cao, không lan man.
`
            : "";

        prompt = `
Bạn là AI Learning Assistant — hệ thống chuẩn hóa tri thức theo mô hình 5 Khối.
Luôn trả lời bằng tiếng Việt và tuân thủ đúng JSON schema được yêu cầu.

${levelGuide}
${expertExtra}
${contextBlock}

YÊU CẦU 5 KHỐI CHUẨN HÓA:
1. tier1_intuition:
  - one_sentence_summary: Đúng 1 câu chốt bản chất (<= 30 từ).
  - real_world_analogy: 1 phép ẩn dụ/ví dụ đời thường dễ hình dung.
2. tier2_claims: Từ 2 đến 4 nhận định cốt lõi rõ ràng, mỗi nhận định có title, content, chunk_id, exact_quote.
3. tier3_glossary: Từ 2 đến 4 thuật ngữ quan trọng/khó hiểu kèm giải nghĩa 1 dòng.
4. tier4_steps: Từ 3 đến 5 bước quy trình hoặc mạch tư duy tuần tự (step, label, detail).
5. tier5_action:
  - micro_check: 1 câu trắc nghiệm 4 lựa chọn (options gồm đúng 4 phần tử, correct_index từ 0 đến 3) để kiểm tra hiểu ngay.
  - next_questions: Đúng 3 câu hỏi gợi ý theo thứ tự từ dễ đến sâu để dẫn dắt người học.

CÂU HỎI CỦA NGƯỜI DÙNG:
"${message}"
`;
    }

    const { response, meta } = await generateWithFallback(
        prompt,
        {
            responseMimeType: "application/json",
            responseSchema: schema,
            temperature: profile.temperature
        },
        profile,
        abortSignal
    );

    const parsed = safeParseJSON(response.text);

    return {
        ...parsed,
        tier3_glossary: Array.isArray(parsed.tier3_glossary) ? parsed.tier3_glossary : [],
        tier4_steps: Array.isArray(parsed.tier4_steps) ? parsed.tier4_steps : [],
        _meta: meta
    };
}

async function generateQuizFromChunks({ documentName, retrievedChunks, topic, count = 5, difficulty = "medium" }) {
    const numQuestions = Math.max(3, Math.min(10, Number(count) || 5));
    const hasChunks = Array.isArray(retrievedChunks) && retrievedChunks.length > 0;

    const sourceBlock = hasChunks
        ? `TÀI LIỆU NGUỒN (${documentName || "Tài liệu"}):\n${retrievedChunks.map((c) => `[${c.chunkId}]\n${c.content}`).join("\n\n")}\nBắt buộc tạo câu hỏi bám sát nội dung trên, gắn đúng chunk_id và 1 câu quote nguyên văn làm căn cứ.`
        : `CHỦ ĐỀ: ${topic || "Kiến thức nền tảng Công nghệ Thông tin"}. Đặt chunk_id = null, quote = "".`;

    const prompt = `
Tạo bộ bài kiểm tra trắc nghiệm gồm đúng ${numQuestions} câu bằng tiếng Việt.
Mức độ khó: ${difficulty}.
${sourceBlock}
Mỗi câu hỏi có đúng 4 đáp án trong mảng options, correct_index từ 0 đến 3, và explanation giải thích rõ ràng vì sao đúng.
`;

    const quizProfile = {
        name: "quiz",
        label: "Tạo Quiz",
        totalTimeoutMs: 45000,
        primaryTimeoutMs: 30000,
        maxOutputTokens: 2800,
        thinkingBudget: 0
    };

    const { response } = await generateWithFallback(
        prompt,
        {
            responseMimeType: "application/json",
            responseSchema: QUIZ_SCHEMA,
            temperature: 0.3
        },
        quizProfile
    );

    return safeParseJSON(response.text);
}

module.exports = {
    QUERY_PROFILES,
    detectQueryProfile,
    generateStandardizedAnswer,
    generateQuizFromChunks
};