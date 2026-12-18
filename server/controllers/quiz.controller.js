const { splitIntoChunks } = require("../services/chunk.service");
const { retrieveTopChunks } = require("../services/retrieval.service");
const { generateQuizFromChunks } = require("../services/ai.service");

async function generateQuiz(req, res, next) {
    try {
        const {
            documentName = "",
            documentText = "",
            chunks: incomingChunks = null,
            topic = "",
            count = 5,
            difficulty = "medium"
        } = req.body || {};

        let allChunks = [];
        if (Array.isArray(incomingChunks) && incomingChunks.length > 0) {
            allChunks = incomingChunks;
        } else if (documentText) {
            allChunks = splitIntoChunks(documentText);
        }

        const selectedChunks =
            allChunks.length > 0
                ? topic
                    ? retrieveTopChunks(topic, allChunks, 6)
                    : allChunks.slice(0, 6)
                : [];

        const quiz = await generateQuizFromChunks({
            documentName,
            retrievedChunks: selectedChunks,
            topic,
            count,
            difficulty
        });

        res.json({
            success: true,
            quiz: {
                ...quiz,
                difficulty,
                documentName: documentName || null
            }
        });
    } catch (error) {
        next(error);
    }
}

module.exports = { generateQuiz };