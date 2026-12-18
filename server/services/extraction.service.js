const fs = require("fs");
const path = require("path");
const mammoth = require("mammoth");
const { normalizeText } = require("./chunk.service");

let pdfParse = null;
try {
    pdfParse = require("pdf-parse");
} catch (_) {
    pdfParse = null;
}

async function extractTextFromFile(filePath, originalName) {
    const ext = path.extname(originalName).toLowerCase();

    if (ext === ".docx") {
        const result = await mammoth.extractRawText({ path: filePath });
        return { ext: "docx", text: normalizeText(result.value) };
    }

    if (ext === ".txt") {
        const raw = fs.readFileSync(filePath, "utf8");
        return { ext: "txt", text: normalizeText(raw) };
    }

    if (ext === ".pdf") {
        if (!pdfParse) {
            const err = new Error("Cần cài đặt gói pdf-parse trong thư mục server (npm install pdf-parse) để đọc tệp PDF.");
            err.status = 400;
            throw err;
        }
        const buffer = fs.readFileSync(filePath);
        const parsed = await pdfParse(buffer);
        return { ext: "pdf", text: normalizeText(parsed.text) };
    }

    const err = new Error("Định dạng không hỗ trợ. Chỉ chấp nhận PDF, DOCX, TXT.");
    err.status = 400;
    throw err;
}

module.exports = { extractTextFromFile };