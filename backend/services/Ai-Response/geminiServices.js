import axios from "axios";

// Free text generation with the Google Gemini API (key from Google AI Studio).
// Docs: https://ai.google.dev/api/generate-content
export const askGemini = async ({ systemPrompt, userPrompt, model }) => {
    const apiKey = process.env.GEMINI_API_KEY;

    if (!apiKey) {
        throw new Error(
            "GEMINI_API_KEY is not set. Get a free key from https://aistudio.google.com/apikey"
        );
    }

    const selectedModel = model || process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${selectedModel}:generateContent`;

    const body = {
        contents: [
            {
                role: "user",
                parts: [{ text: userPrompt }],
            },
        ],
        generationConfig: {
            responseMimeType: "application/json",
            temperature: 0.8,
        },
    };

    if (systemPrompt) {
        body.systemInstruction = {
            parts: [{ text: systemPrompt }],
        };
    }

    try {
        const response = await axios.post(url, body, {
            headers: {
                "x-goog-api-key": apiKey,
                "Content-Type": "application/json",
            },
            timeout: 60000,
        });

        const parts = response?.data?.candidates?.[0]?.content?.parts || [];
        const text = parts
            .map((part) => part?.text || "")
            .join("")
            .trim();

        if (!text) {
            throw new Error("Gemini returned an empty response");
        }

        return text;
    } catch (error) {
        if (error.response?.data?.error?.message) {
            throw new Error(error.response.data.error.message);
        }

        throw new Error(error.message || "Gemini request failed");
    }
};
