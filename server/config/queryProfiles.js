const QUERY_PROFILES = {
    fast: {
        name: "fast",
        timeoutMs: 12000,
        primaryTimeoutMs: 8000,
        topK: 3,
        maxOutputTokens: 700,
        thinkingBudget: 0, // Tắt suy luận dài để trả lời trong 5-10s
        useFiveBlocks: false,
        models: [process.env.GEMINI_FAST_MODEL || "gemini-2.5-flash-lite", "gemini-2.5-flash"]
    },
    deep: {
        name: "deep",
        timeoutMs: 60000,
        primaryTimeoutMs: 42000,
        topK: 6,
        maxOutputTokens: 2500,
        thinkingBudget: 1536,
        useFiveBlocks: true,
        models: [process.env.GEMINI_DEEP_MODEL || "gemini-2.5-flash", "gemini-2.5-flash-lite"]
    },
    expert: {
        name: "expert",
        timeoutMs: 165000, // Chốt trần dưới 3 phút (180s) để kịp trả fallback gọn
        primaryTimeoutMs: 135000,
        topK: 8,
        maxOutputTokens: 4500,
        thinkingBudget: 6144,
        useFiveBlocks: true,
        models: [process.env.GEMINI_EXPERT_MODEL || "gemini-2.5-pro", "gemini-2.5-flash"]
    }
};

function detectProfile(question = "", level = "", requestedDepth = "auto") {
    if (requestedDepth && QUERY_PROFILES[requestedDepth]) {
        return QUERY_PROFILES[requestedDepth];
    }

    const q = question.toLowerCase().trim();

    // Tầng 3: Từ khóa thuật toán / chuyên ngành sâu / chứng minh
    const expertKeywords = [
        "thuật toán", "độ phức tạp", "big-o", "chứng minh", "quy hoạch động",
        "tối ưu hóa", "đồ thị", "cây khung", "backtracking", "viết code hoàn chỉnh",
        "phân tích chuyên sâu", "kiến trúc hệ thống", "giải chi tiết từng bước"
    ];
    if (q.length > 220 || expertKeywords.some((kw) => q.includes(kw))) {
        return QUERY_PROFILES.expert;
    }

    // Tầng 1: Câu ngắn hoặc người dùng đang chọn mức "Ôn thi nhanh"
    const fastKeywords = ["là gì", "liệt kê", "ngắn gọn", "tóm tắt nhanh", "định nghĩa", "ví dụ ngắn"];
    if (level === "quick" || (q.length <= 75 && fastKeywords.some((kw) => q.includes(kw)))) {
        return QUERY_PROFILES.fast;
    }

    // Mặc định Tầng 2 (30-60s)
    return QUERY_PROFILES.deep;
}

module.exports = { QUERY_PROFILES, detectProfile };