const STOP_WORDS = new Set([
    "la", "gi", "cua", "va", "cac", "nhung", "mot", "cho", "ve", "trong",
    "nay", "do", "khi", "thi", "duoc", "khong", "hay", "co", "de", "nhu",
    "the", "nao", "sao", "toi", "ban", "minh", "giup", "giai", "thich", "hoi"
]);

function normalizeForSearch(str) {
    return String(str || "")
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/đ/g, "d")
        .replace(/[^a-z0-9\s]/g, " ")
        .replace(/\s+/g, " ")
        .trim();
}

function tokenize(str) {
    return normalizeForSearch(str)
        .split(" ")
        .filter((w) => w.length > 1 && !STOP_WORDS.has(w));
}

function retrieveTopChunks(query, chunks, topK = 5) {
    if (!Array.isArray(chunks) || chunks.length === 0) return [];
    if (chunks.length <= topK) {
        return chunks.map((c) => ({ ...c, score: 1 }));
    }

    const queryTokens = tokenize(query);
    if (queryTokens.length === 0) {
        return chunks.slice(0, topK).map((c) => ({ ...c, score: 0.5 }));
    }

    const docsTokens = chunks.map((c) => tokenize(c.content));
    const totalDocs = chunks.length;
    const avgDocLen =
        docsTokens.reduce((sum, t) => sum + t.length, 0) / Math.max(totalDocs, 1);

    const docFreq = new Map();
    docsTokens.forEach((tokens) => {
        const unique = new Set(tokens);
        unique.forEach((t) => docFreq.set(t, (docFreq.get(t) || 0) + 1));
    });

    const k1 = 1.5;
    const b = 0.75;

    const scored = chunks.map((chunk, idx) => {
        const tokens = docsTokens[idx];
        const docLen = tokens.length || 1;
        const tfMap = new Map();
        tokens.forEach((t) => tfMap.set(t, (tfMap.get(t) || 0) + 1));

        let score = 0;
        queryTokens.forEach((term) => {
            const tf = tfMap.get(term) || 0;
            if (tf === 0) return;
            const df = docFreq.get(term) || 0;
            const idf = Math.log((totalDocs - df + 0.5) / (df + 0.5) + 1);
            const num = tf * (k1 + 1);
            const den = tf + k1 * (1 - b + b * (docLen / Math.max(avgDocLen, 1)));
            score += idf * (num / den);
        });

        // Thưởng điểm nếu cụm từ câu hỏi khớp liền mạch
        const normChunk = normalizeForSearch(chunk.content);
        const normQuery = normalizeForSearch(query);
        if (normQuery.length >= 6 && normChunk.includes(normQuery)) {
            score += 3.0;
        }

        return { ...chunk, score: Number(score.toFixed(4)) };
    });

    scored.sort((a, b) => b.score - a.score);

    // Nếu câu hỏi mang tính tổng quát (tóm tắt toàn bài) và điểm thấp, trả về các đoạn đầu + đại diện
    if (scored[0].score === 0) {
        return chunks.slice(0, topK).map((c) => ({ ...c, score: 0.1 }));
    }

    return scored.slice(0, topK);
}

module.exports = {
    normalizeForSearch,
    tokenize,
    retrieveTopChunks
};