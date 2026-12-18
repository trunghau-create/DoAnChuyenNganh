const fs = require("fs");
const path = require("path");
const { fixVietnameseFileName } = require("../middleware/upload.middleware");
const { extractTextFromFile } = require("../services/extraction.service");
const { splitIntoChunks } = require("../services/chunk.service");

const DATA_DIR = path.join(__dirname, "..", "data");
const DOCS_FILE = path.join(DATA_DIR, "documents.json");
const UPLOAD_DIR = path.join(__dirname, "..", "uploads");

function ensureDocsStore() {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    if (!fs.existsSync(DOCS_FILE)) fs.writeFileSync(DOCS_FILE, "[]", "utf8");
}

function readDocs() {
    ensureDocsStore();
    try {
        return JSON.parse(fs.readFileSync(DOCS_FILE, "utf8"));
    } catch (_) {
        return [];
    }
}

function writeDocs(docs) {
    ensureDocsStore();
    fs.writeFileSync(DOCS_FILE, JSON.stringify(docs, null, 2), "utf8");
}

// Tự đồng bộ các tệp có sẵn trong server/uploads/ nếu chưa có trong documents.json
async function syncExistingUploads() {
    let docs = readDocs();
    if (!fs.existsSync(UPLOAD_DIR)) return docs;

    const existingNames = new Set(docs.map((d) => d.fileName));
    const diskFiles = fs.readdirSync(UPLOAD_DIR).filter((f) => !f.startsWith("."));
    let changed = false;

    for (const fileName of diskFiles) {
        if (existingNames.has(fileName)) continue;
        const fullPath = path.join(UPLOAD_DIR, fileName);
        let stat;
        try {
            stat = fs.statSync(fullPath);
            if (!stat.isFile()) continue;
        } catch (_) {
            continue;
        }

        const ext = path.extname(fileName).toLowerCase();
        if (![".docx", ".txt", ".pdf"].includes(ext)) continue;

        try {
            const { ext: cleanExt, text } = await extractTextFromFile(fullPath, fileName);
            if (!text) continue;
            const chunks = splitIntoChunks(text);
            docs.push({
                id: "doc-" + stat.mtimeMs + "-" + Math.floor(Math.random() * 1000),
                originalName: fileName.replace(/^\d+-/, ""),
                fileName,
                fileType: cleanExt,
                size: stat.size,
                textLength: text.length,
                chunkCount: chunks.length,
                text,
                chunks,
                status: "Ready",
                uploadedAt: stat.mtime.toLocaleDateString("vi-VN")
            });
            changed = true;
        } catch (_) {
            // Bỏ qua tệp lỗi hoặc PDF khi chưa cài pdf-parse
        }
    }

    // Lọc bỏ bản ghi có tệp vật lý đã bị xóa trong Admin
    const diskSet = new Set(diskFiles);
    const filtered = docs.filter((d) => !d.fileName || diskSet.has(d.fileName));
    if (filtered.length !== docs.length) {
        docs = filtered;
        changed = true;
    }

    if (changed) writeDocs(docs);
    return docs;
}

async function listDocuments(_req, res, next) {
    try {
        const documents = await syncExistingUploads();
        res.json({ success: true, documents });
    } catch (error) {
        next(error);
    }
}

async function uploadDocument(req, res, next) {
    try {
        if (!req.file) {
            return res.status(400).json({
                success: false,
                error: "Chưa có tài liệu được tải lên."
            });
        }

        const originalName = fixVietnameseFileName(req.file.originalname);
        const { ext, text } = await extractTextFromFile(req.file.path, originalName);

        if (!text) {
            return res.status(400).json({
                success: false,
                error: "Không tìm thấy nội dung văn bản trong tài liệu."
            });
        }

        const chunks = splitIntoChunks(text);
        const newDoc = {
            id: "doc-" + Date.now(),
            originalName,
            fileName: req.file.filename,
            fileType: ext,
            size: req.file.size,
            textLength: text.length,
            chunkCount: chunks.length,
            text,
            chunks,
            status: "Ready",
            uploadedAt: new Date().toLocaleDateString("vi-VN")
        };

        const docs = readDocs();
        docs.unshift(newDoc);
        writeDocs(docs);

        res.json({
            success: true,
            message: "Tải và xử lý tài liệu thành công!",
            document: newDoc
        });
    } catch (error) {
        next(error);
    }
}

function deleteDocument(req, res, next) {
    try {
        const targetId = req.params.id;
        const docs = readDocs();
        const found = docs.find((d) => d.id === targetId || d.fileName === targetId);

        const remaining = docs.filter((d) => d.id !== targetId && d.fileName !== targetId);
        writeDocs(remaining);

        if (found && found.fileName) {
            const filePath = path.join(UPLOAD_DIR, path.basename(found.fileName));
            if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
        }

        res.json({ success: true, message: "Đã xóa tài liệu." });
    } catch (error) {
        next(error);
    }
}

module.exports = {
    listDocuments,
    uploadDocument,
    deleteDocument
};