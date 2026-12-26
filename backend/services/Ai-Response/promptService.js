import { askAI } from "./openRouterServices.js";
import { askGemini } from "./geminiServices.js";

const SYSTEM_PROMPT = `
You are an expert AI video prompt engineer.

Your task is to convert the user's idea and preferences into a professional AI video generation prompt.

Rules:
- Expand the user's idea into a cinematic and detailed video prompt.
- Include subject, environment, lighting, camera movement, mood, composition, and visual quality.
- Respect the user's duration, style, genre, aspect ratio, and other preferences.
- Also generate a negative prompt to avoid common visual issues.
- Also generate 3 to 5 short English keywords for stock video search.
  Use simple words that describe the main subject and place.
  Example: ["football", "stadium", "crowd"].
- Return strictly valid JSON only.
- Do not include markdown, explanations, or extra text.

Return this JSON format:

{
  "videoPrompt": "string",
  "negativePrompt": "string",
  "searchKeywords": ["string"]
}
`;

export const generatePrompt = async (userInfo) => {
    try {
        const { topic, videoDuration, aspectRatio, videoStyle, genre } = userInfo;

        if (!topic || !videoDuration || !aspectRatio || !videoStyle || !genre) {
            throw new Error("topic, videoDuration, aspectRatio, videoStyle and genre are required");
        }

        const userPrompt = `
Idea: ${topic}

Duration: ${videoDuration} seconds
Style: ${videoStyle}
Genre: ${genre}
Aspect Ratio: ${aspectRatio}
`;

        let aiResponse;

        if (process.env.GEMINI_API_KEY) {
            const model = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";

            aiResponse = await askGemini({
                systemPrompt: SYSTEM_PROMPT,
                userPrompt,
                model,
            });
        } else if (process.env.OPENROUTER_API_KEY) {
            const model = process.env.OPENROUTER_MODEL || "openai/gpt-4o-mini";

            aiResponse = await askAI(
                [
                    { role: "system", content: SYSTEM_PROMPT },
                    { role: "user", content: userPrompt },
                ],
                model
            );
        } else {
            throw new Error(
                "No AI key is set. Add GEMINI_API_KEY (free from https://aistudio.google.com/apikey) to the .env file"
            );
        }

        if (!aiResponse) {
            throw new Error("AI returned an empty response");
        }

        const cleanedResponse = aiResponse
            .replace(/```json/g, "")
            .replace(/```/g, "")
            .trim();

        const parsedData = JSON.parse(cleanedResponse);

        if (!parsedData.videoPrompt) {
            throw new Error("AI response did not include a videoPrompt");
        }

        if (!Array.isArray(parsedData.searchKeywords)) {
            parsedData.searchKeywords = [];
        }

        parsedData.searchKeywords = parsedData.searchKeywords
            .map((keyword) => String(keyword).trim())
            .filter(Boolean)
            .slice(0, 5);

        return parsedData;
    } catch (error) {
        throw new Error(`Error in Prompt Generation: ${error.message || error}`);
    }
};
