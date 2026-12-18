const express = require("express");
const { upload } = require("../middleware/upload.middleware");
const {
    listDocuments,
    uploadDocument,
    deleteDocument
} = require("../controllers/document.controller");

const router = express.Router();
router.get("/", listDocuments);
router.post("/upload", upload.single("document"), uploadDocument);
router.delete("/:id", deleteDocument);

module.exports = router;