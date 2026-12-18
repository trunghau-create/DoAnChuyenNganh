function normalizeText(rawText) {
    return String(rawText || "")
        .replace(/\r\n/g, "\n")
        .replace(/[ \t]+/g, " ")
        .replace(/\n{3,}/g, "\n\n")
        .trim();
}

function splitIntoChunks(rawText, maxChars = 700, overlap = 100) {
    const clean = normalizeText(rawText);
    if (!clean) return [];

    const chunks = [];
    let start = 0;
    let index = 1;

    while (start < clean.length) {
        let end = Math.min(start + maxChars, clean.length);

        if (end < clean.length) {
            const breakPoint = Math.max(
                clean.lastIndexOf("\n\n", end),
                clean.lastIndexOf(". ", end),
                clean.lastIndexOf("! ", end),
                clean.lastIndexOf("? ", end)
            );
            if (breakPoint > start + Math.floor(maxChars * 0.5)) {
                end = breakPoint + 1;
            }
        }

        const content = clean.slice(start, end).trim();
        if (content) {
            chunks.push({
                chunkId: `C${index}`,
                index,
                content,
                charCount: content.length
            });
            index++;
        }

        if (end >= clean.length) break;
        start = Math.max(end - overlap, start + 1);
    }

    return chunks;
}

module.exports = {
    normalizeText,
    splitIntoChunks
};