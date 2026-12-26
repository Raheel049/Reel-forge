import projectModel from "../../models/project/projectModel.js";
import creditsModel from "../../models/subscription/credits.js";
import userSubscription from "../../models/subscription/userSubscription.js";
import { generateVideo as generateVideoFromAI } from "../../services/Ai-Response/videosService.js";
import { generatePrompt } from "../../services/Ai-Response/promptService.js";

const VIDEO_CREDITS = 10;

export const generateVideo = async (req, res) => {
  const { id } = req.params;
  const userId = req.user.id;

  let creditsReserved = false;
  let project = null;

  try {
    // ======================
    // Find Project
    // ======================

    project = await projectModel.findOne({
      _id: id,
      owner: userId,
    });

    if (!project) {
      return res.status(404).json({
        status: false,
        message: "Project not found",
      });
    }

    // ======================
    // Already Processing
    // ======================

    if (project.status === "processing") {
      return res.status(400).json({
        status: false,
        message: "Video generation already in progress",
      });
    }

    // ======================
    // Already Completed
    // ======================

    if (project.status === "completed") {
      return res.status(400).json({
        status: false,
        message: "Video already generated",
      });
    }

    // ======================
    // Subscription
    // ======================

    const subscription = await userSubscription.findOne({
      userId: userId,
      status: "active",
    });

    if (!subscription) {
      return res.status(403).json({
        status: false,
        message: "No active subscription",
      });
    }

    // ======================
    // Reserve Credits (atomic)
    // ======================

    const credits = await creditsModel.findOneAndUpdate(
      { userId: userId, remainingCredits: { $gte: VIDEO_CREDITS } },
      {
        $inc: {
          remainingCredits: -VIDEO_CREDITS,
          usedCredits: VIDEO_CREDITS,
        },
      },
      { new: true }
    );

    if (!credits) {
      return res.status(400).json({
        status: false,
        message: "Not enough credits",
      });
    }

    creditsReserved = true;

    project.status = "processing";
    await project.save();

    // ======================
    // Video Generation
    // (free path: stock clips + FFmpeg; set VIDEO_PROVIDER=fal to use fal.ai)
    // ======================

    const duration = project.duration || 15;
    const aspectRatio = process.env.VIDEO_ASPECT_RATIO || "9:16";

    // Ask Gemini for a clean prompt and stock search keywords.
    // If Gemini fails, fall back to the raw project idea.
    let videoPrompt = project.prompt;
    let searchKeywords = [];

    try {
      const idea = project.title && project.title !== project.prompt
        ? `${project.title}. ${project.prompt}`
        : project.prompt;

      const promptData = await generatePrompt({
        topic: idea,
        videoDuration: duration,
        aspectRatio,
        videoStyle: "cinematic",
        genre: "general",
      });

      if (promptData?.videoPrompt) {
        videoPrompt = promptData.videoPrompt;
      }
      if (Array.isArray(promptData?.searchKeywords)) {
        searchKeywords = promptData.searchKeywords;
      }
    } catch (promptError) {
      console.log("Prompt generation failed, using project text:", promptError.message);
    }

    const aiData = await generateVideoFromAI(videoPrompt, {
        duration,
        aspectRatio,
        searchKeywords,
    });

    const videoUrl = aiData?.video?.url || aiData?.video_url || aiData?.url;

    if (!videoUrl) {
      throw new Error("AI did not return a video URL");
    }

    project.video = {
      url: videoUrl,
      publicId: aiData?.video?.file_name || "",
    };

    if (aiData?.duration) {
      project.duration = aiData.duration;
    }

    project.status = "completed";
    project.creditsUsed = VIDEO_CREDITS;

    await project.save();

    return res.status(200).json({
      status: true,
      message: "Video generated successfully",
      data: project,
    });
  } catch (error) {
    // Refund credits and mark the project failed
    if (creditsReserved) {
      try {
        await creditsModel.updateOne(
          { userId },
          {
            $inc: {
              remainingCredits: VIDEO_CREDITS,
              usedCredits: -VIDEO_CREDITS,
            },
          }
        );
      } catch (refundError) {
        console.log("Credit refund failed:", refundError.message);
      }
    }

    if (project && project.status === "processing") {
      try {
        project.status = "failed";
        await project.save();
      } catch (saveError) {
        console.log("Project status update failed:", saveError.message);
      }
    }

    return res.status(502).json({
      status: false,
      message: error.message || "Video generation failed",
      data: null,
    });
  }
};
