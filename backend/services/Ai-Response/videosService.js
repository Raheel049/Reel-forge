import { askAiForVideo } from "./openRouterServiceForVideo.js";
import { createStockVideo } from "./stockVideoService.js";

// VIDEO_PROVIDER=stock (default, free) or VIDEO_PROVIDER=fal (paid AI model).
export const generateVideo = async (prompt, options = {}) => {
    try {
        if (!prompt) {
            throw new Error("Prompt is required");
        }

        const provider = (process.env.VIDEO_PROVIDER || "stock").toLowerCase();

        if (provider === "fal") {
            const aiResponse = await askAiForVideo(prompt);

            if (!aiResponse) {
                throw new Error("AI returned an empty video response");
            }

            return aiResponse;
        }

        const stockVideo = await createStockVideo(prompt, options);

        if (!stockVideo?.video?.url) {
            throw new Error("Stock video service did not return a video URL");
        }

        return stockVideo;
    } catch (error) {
        throw new Error(`Error in video generation: ${error.message || error}`);
    }
};
