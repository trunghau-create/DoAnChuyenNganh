function errorMiddleware(err, _req, res, _next) {
    console.error("[Server Error]:", err.message || err);
    const status = err.status || (err.code === "LIMIT_FILE_SIZE" ? 400 : 500);
    const message =
        err.code === "LIMIT_FILE_SIZE"
            ? "Tệp vượt quá dung lượng tối đa 10 MB."
            : err.message || "Lỗi máy chủ nội bộ.";

    res.status(status).json({
        success: false,
        error: message,
        message
    });
}

module.exports = errorMiddleware;