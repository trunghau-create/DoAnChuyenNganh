const { GoogleGenAI } = require("@google/genai");

function loadApiKeys() {
    const rawKeys = [];

    if (process.env.GEMINI_API_KEY) {
        rawKeys.push(process.env.GEMINI_API_KEY);
    }

    // Quét GEMINI_API_KEY_1, GEMINI_API_KEY_2, ... theo thứ tự số
    const numberedEnvKeys = Object.keys(process.env)
        .filter((k) => /^GEMINI_API_KEY_\d+$/.test(k))
        .sort((a, b) => Number(a.split("_").pop()) - Number(b.split("_").pop()));

    numberedEnvKeys.forEach((k) => {
        if (process.env[k]) rawKeys.push(process.env[k]);
    });

    // Hỗ trợ khai báo gộp GEMINI_API_KEYS=key1,key2,key3
    if (process.env.GEMINI_API_KEYS) {
        process.env.GEMINI_API_KEYS.split(",").forEach((k) => rawKeys.push(k));
    }

    return rawKeys
        .map((k) => String(k || "").trim())
        .filter((k) => k.length > 0 && !k.startsWith("YOUR_"))
        .filter((k, idx, arr) => arr.indexOf(k) === idx);
}

function parseModelList(envValue, fallbackList) {
    const list = envValue
        ? String(envValue).split(",")
        : fallbackList;

    return list
        .map((m) => String(m || "").trim())
        .filter((m, idx, arr) => m.length > 0 && arr.indexOf(m) === idx);
}

const API_KEYS = loadApiKeys();
const aiClients = API_KEYS.map((apiKey, index) => ({
    id: `key#${index + 1}`,
    index,
    client: new GoogleGenAI({ apiKey })
}));

const DEFAULT_MODEL = (process.env.GEMINI_MODEL || "gemini-3.5-flash-lite").trim();
const FAST_MODEL = (process.env.GEMINI_FAST_MODEL || "gemini-3.5-flash-lite").trim();
const DEEP_MODEL = (process.env.GEMINI_DEEP_MODEL || DEFAULT_MODEL).trim();
const EXPERT_MODEL = (process.env.GEMINI_EXPERT_MODEL || "gemini-3.8-flash").trim();

const FALLBACK_MODELS = parseModelList(
    process.env.GEMINI_FALLBACK_MODELS,
    ["gemini-3.5-flash-lite", "gemini-3.8-flash"]
);

module.exports = {
    aiClient: aiClients[0] ? aiClients[0].client : null,
    aiClients,
    apiKeysCount: aiClients.length,
    DEFAULT_MODEL,
    FAST_MODEL,
    DEEP_MODEL,
    EXPERT_MODEL,
    FALLBACK_MODELS,
    hasApiKey: aiClients.length > 0
};