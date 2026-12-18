const fs = require("fs");
const path = require("path");
const multer = require("multer");

const UPLOAD_DIR = path.join(__dirname, "..", "uploads");
if (!fs.existsSync(UPLOAD_DIR)) {
    fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

function fixVietnameseFileName(fileName) {
    try {
        return Buffer.from(fileName, "latin1").toString("utf8");
    } catch (_) {
        return fileName;
    }
}

const storage = multer.diskStorage({
    destination: function (_req, _file, cb) {
        cb(null, UPLOAD_DIR);
    },
    filename: function (_req, file, cb) {
        const originalName = fixVietnameseFileName(file.originalname);
        const safeName = originalName.replace(/[<>:"/\\|?*]/g, "_");
        cb(null, `${Date.now()}-${safeName}`);
    }
});

const upload = multer({
    storage,
    limits: { fileSize: 10 * 1024 * 1024 }
});

module.exports = {
    upload,
    fixVietnameseFileName
};