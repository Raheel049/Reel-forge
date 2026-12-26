import { fal } from "@fal-ai/client";

fal.config({
    credentials: process.env.FAL_KEY
});

export const askAiForVideo = async (prompt) => {
    if (!process.env.FAL_KEY) {
        throw new Error("FAL_KEY is not set");
    }

    try {
        const model = process.env.FAL_VIDEO_MODEL || "bytedance/seedance-2.0/text-to-video";

        const result = await fal.subscribe(model, {
            input: {
                prompt
            }
        });

        return result.data;
    } catch (error) {
        const message =
            error.response?.data?.detail ||
            error.response?.data?.message ||
            error.message ||
            "FAL video generation failed";

        throw new Error(message);
    }
};
