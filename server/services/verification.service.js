const { normalizeForSearch } = require("./retrieval.service");

function extractWords(text) {
    return normalizeForSearch(text)
        .split(" ")
        .filter((w) => w.length > 1);
}

function computeContainmentScore(quote, chunkContent) {
    const normQuote = normalizeForSearch(quote);
    const normChunk = normalizeForSearch(chunkContent);

    if (!normQuote || !normChunk) return 0;
    if (normChunk.includes(normQuote)) return 100;

    const quoteWords = extractWords(normQuote);
    if (quoteWords.length === 0) return 0;

    const chunkWordSet = new Set(extractWords(normChunk));
    let matched = 0;
    quoteWords.forEach((w) => {
        if (chunkWordSet.has(w)) matched++;
    });

    const unigramRatio = matched / quoteWords.length;

    let bigramScore = unigramRatio;
    if (quoteWords.length >= 3) {
        let bigramHit = 0;
        const totalBigrams = quoteWords.length - 1;
        for (let i = 0; i < totalBigrams; i++) {
            const pair = `${quoteWords[i]} ${quoteWords[i + 1]}`;
            if (normChunk.includes(pair)) bigramHit++;
        }
        bigramScore = bigramHit / totalBigrams;
    }

    return Math.round((unigramRatio * 0.55 + bigramScore * 0.45) * 100);
}

function verifyKnowledgeCard(card, retrievedChunks, mode, options = {}) {
    const supportedThreshold = Number.isFinite(Number(options.supportedThreshold))
        ? Number(options.supportedThreshold)
        : 70;
    const partialThreshold = Number.isFinite(Number(options.partialThreshold))
        ? Number(options.partialThreshold)
        : 40;

    const chunkMap = new Map();
    (retrievedChunks || []).forEach((c) => chunkMap.set(c.chunkId, c));

    const claims = Array.isArray(card.tier2_claims) ? card.tier2_claims : [];

    if (mode !== "document" || chunkMap.size === 0) {
        const openClaims = claims.map((claim) => ({
            ...claim,
            chunk_id: null,
            exact_quote: claim.exact_quote || "",
            verification_status: "OPEN_KNOWLEDGE",
            match_score: null,
            verified_by_backend: false,
            warning: "Kiến thức phổ thông do AI tổng hợp (chưa đối chiếu tài liệu cá nhân)."
        }));

        return {
            ...card,
            overall_status: "OPEN_KNOWLEDGE",
            overall_confidence: null,
            tier2_claims: openClaims
        };
    }

    let supportedCount = 0;
    let partialCount = 0;
    let scoreSum = 0;

    const verifiedClaims = claims.map((claim) => {
        const citedId = claim.chunk_id ? String(claim.chunk_id).trim().toUpperCase() : null;
        let targetChunk = citedId ? chunkMap.get(citedId) : null;
        let matchScore = 0;
        let warning = null;

        const referenceText = claim.exact_quote || claim.content || "";

        if (targetChunk) {
            matchScore = computeContainmentScore(referenceText, targetChunk.content);
        } else if (referenceText) {
            let bestChunk = null;
            let bestScore = 0;
            chunkMap.forEach((chunk) => {
                const s = computeContainmentScore(referenceText, chunk.content);
                if (s > bestScore) {
                    bestScore = s;
                    bestChunk = chunk;
                }
            });
            if (bestChunk && bestScore >= partialThreshold) {
                targetChunk = bestChunk;
                matchScore = bestScore;
            }
        }

        let finalStatus = "UNSUPPORTED";
        if (matchScore >= supportedThreshold) {
            finalStatus = "SUPPORTED";
            supportedCount++;
        } else if (matchScore >= partialThreshold) {
            finalStatus = "PARTIAL";
            partialCount++;
            warning = "Trích dẫn khớp một phần với đoạn gốc, cần đối chiếu thêm.";
        } else {
            finalStatus = "UNSUPPORTED";
            warning = "Không tìm thấy đoạn văn bản khớp trực tiếp trong tài liệu đã tải.";
        }

        scoreSum += matchScore;

        return {
            title: claim.title || "Nhận định chính",
            content: claim.content || "",
            chunk_id: targetChunk ? targetChunk.chunkId : null,
            exact_quote: claim.exact_quote || "",
            source_excerpt: targetChunk ? targetChunk.content : null,
            verification_status: finalStatus,
            match_score: matchScore,
            verified_by_backend: true,
            warning
        };
    });

    const total = verifiedClaims.length || 1;
    const avgScore = Math.round(scoreSum / total);

    let overallStatus = "UNSUPPORTED";
    if (supportedCount === total && total > 0) {
        overallStatus = "SUPPORTED";
    } else if (supportedCount > 0 || partialCount > 0) {
        overallStatus = "PARTIAL";
    }

    return {
        ...card,
        overall_status: overallStatus,
        overall_confidence: avgScore,
        tier2_claims: verifiedClaims
    };
}

module.exports = { verifyKnowledgeCard };