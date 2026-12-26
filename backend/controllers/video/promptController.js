import { generatePrompt } from "../../services/Ai-Response/promptService.js";
import { generateVideo } from "../../services/Ai-Response/videosService.js";

export const generateVideoController = async (req, res) => {
    try {
        const { topic, videoDuration, aspectRatio, videoStyle, genre } = req.body;

        if (!topic || !videoDuration || !aspectRatio || !videoStyle || !genre) {
            return res.status(400).json({
                message: "Required fields are missing",
                status: false,
                data: null,
            });
        }

        const { videoPrompt, negativePrompt, searchKeywords } =
            await generatePrompt(req.body);

        const videoData = await generateVideo(videoPrompt, {
            duration: videoDuration,
            aspectRatio,
            searchKeywords,
        });

        return res.status(200).json({
            status: true,
            message: "Video generated successfully",
            data: {
                videoPrompt,
                negativePrompt,
                searchKeywords,
                video: videoData,
            },
        });
    } catch (error) {
        return res.status(502).json({
            status: false,
            message: error.message || "Video generation failed",
            data: null,
        });
    }
};
