import fs from "fs";
import fsp from "fs/promises";
import os from "os";
import path from "path";
import { fileURLToPath } from "url";
import { execFile } from "child_process";
import { promisify } from "util";
import axios from "axios";
import ffmpegStaticPath from "ffmpeg-static";
import { v4 as uuidv4 } from "uuid";

const execFileAsync = promisify(execFile);

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const UPLOADS_DIR = path.resolve(__dirname, "../../uploads/videos");
const PEXELS_API_URL = "https://api.pexels.com/v1/videos/search";
const PIXABAY_API_URL = "https://pixabay.com/api/videos/";

const SEGMENT_SECONDS = 4;
const MAX_CLIPS = 10;
const MIN_DURATION = 4;
const MAX_DURATION = 60;

const FALLBACK_QUERIES = ["cinematic nature", "city life", "abstract background"];

// Words that are common in video prompts but not useful for stock search.
const STOP_WORDS = new Set([
    "the", "and", "for", "with", "that", "this", "from", "into", "about",
    "create", "make", "video", "videos", "reel", "reels", "short", "clip",
    "clips", "showing", "show", "scene", "scenes", "shot", "shots",
    "cinematic", "camera", "movement", "motion", "lighting", "light",
    "mood", "composition", "visual", "quality", "ultra", "detailed",
    "realistic", "high", "resolution", "professional", "style", "aspect",
    "ratio", "second", "seconds", "duration", "prompt", "negative",
    "slow", "close", "view", "angle", "background", "foreground",
    "color", "colour", "bright", "dark", "beautiful", "amazing",
    "stunning", "dynamic", "modern", "aesthetic", "perfect", "great",
    "very", "full", "new", "best", "top", "smooth", "sharp", "clear",
]);

const getFfmpegPath = () => {
    if (process.env.FFMPEG_PATH && fs.existsSync(process.env.FFMPEG_PATH)) {
        return process.env.FFMPEG_PATH;
    }

    if (ffmpegStaticPath && fs.existsSync(ffmpegStaticPath)) {
        return ffmpegStaticPath;
    }

    // Fall back to a system FFmpeg that is on the PATH.
    return "ffmpeg";
};

const getVideoShape = (aspectRatio) => {
    switch (aspectRatio) {
        case "16:9":
            return { orientation: "landscape", width: 1280, height: 720 };
        case "1:1":
            return { orientation: "square", width: 720, height: 720 };
        case "9:16":
        default:
            return { orientation: "portrait", width: 720, height: 1280 };
    }
};

const extractKeywords = (text) => {
    const words = String(text)
        .toLowerCase()
        .replace(/[^a-z0-9\s-]/g, " ")
        .split(/\s+/)
        .filter((word) => word.length >= 3 && !STOP_WORDS.has(word));

    return [...new Set(words)].slice(0, 3);
};

const buildQueries = (keywords, providedKeywords) => {
    const queries = [];

    const addQueries = (list) => {
        const cleaned = (list || [])
            .map((word) => String(word).trim().toLowerCase())
            .filter(Boolean);

        if (!cleaned.length) return;

        queries.push(cleaned.slice(0, 3).join(" "));

        if (cleaned.length > 1) {
            queries.push(cleaned.slice(0, 2).join(" "));
        }

        queries.push(cleaned[0]);
    };

    addQueries(providedKeywords);
    addQueries(keywords);
    queries.push(...FALLBACK_QUERIES);

    return [...new Set(queries)];
};

const searchPexelsVideos = async (query, orientation) => {
    const apiKey = process.env.PEXELS_API_KEY;

    if (!apiKey) {
        throw new Error(
            "PEXELS_API_KEY is not set. Get a free key from https://www.pexels.com/api/"
        );
    }

    try {
        const response = await axios.get(PEXELS_API_URL, {
            params: {
                query,
                orientation,
                size: "small",
                per_page: 15,
            },
            headers: {
                Authorization: apiKey,
            },
            timeout: 30000,
        });

        return response?.data?.videos || [];
    } catch (error) {
        const message =
            error.response?.data?.error ||
            error.response?.data?.message ||
            error.message ||
            "Pexels search failed";

        throw new Error(`Stock video search failed: ${message}`);
    }
};

const searchPixabayVideos = async (query, orientation) => {
    const apiKey = process.env.PIXABAY_API_KEY;

    if (!apiKey) {
        throw new Error(
            "PIXABAY_API_KEY is not set. Get a free key from https://pixabay.com/api/docs/"
        );
    }

    try {
        const response = await axios.get(PIXABAY_API_URL, {
            params: {
                key: apiKey,
                q: query,
                per_page: 15,
                safesearch: "true",
            },
            timeout: 30000,
        });

        const hits = response?.data?.hits || [];

        const videos = hits.map((hit) => {
            const sizes = hit.videos || {};
            const videoFiles = ["large", "medium", "small", "tiny"]
                .map((name) => sizes[name])
                .filter((file) => file?.url)
                .map((file) => ({
                    link: file.url,
                    width: file.width,
                    height: file.height,
                    file_type: "video/mp4",
                }));

            return {
                id: `pixabay-${hit.id}`,
                duration: hit.duration,
                tags: String(hit.tags || ""),
                video_files: videoFiles,
            };
        });

        // Rank results: videos whose tags contain more query words come first.
        const queryWords = String(query)
            .toLowerCase()
            .split(/\s+/)
            .filter((word) => word.length >= 3);

        const score = (video) => {
            const tags = video.tags.toLowerCase();
            return queryWords.filter((word) => tags.includes(word)).length;
        };

        videos.sort((a, b) => score(b) - score(a));

        // Pixabay has no orientation filter for videos, so filter by shape here.
        const matchesShape = (video) => {
            const file = video.video_files[0];
            if (!file?.width || !file?.height) return true;

            if (orientation === "portrait") return file.height > file.width;
            if (orientation === "landscape") return file.width > file.height;
            return Math.abs(file.width - file.height) / file.width < 0.2;
        };

        const shaped = videos.filter(matchesShape);
        return shaped.length ? shaped : videos;
    } catch (error) {
        const message =
            error.response?.data?.error ||
            error.response?.data?.message ||
            error.message ||
            "Pixabay search failed";

        throw new Error(`Stock video search failed: ${message}`);
    }
};

// Use whichever stock provider has a key. Pixabay first, then Pexels.
const getStockProviders = () => {
    const providers = [];

    if (process.env.PIXABAY_API_KEY) {
        providers.push({ name: "pixabay", search: searchPixabayVideos });
    }

    if (process.env.PEXELS_API_KEY) {
        providers.push({ name: "pexels", search: searchPexelsVideos });
    }

    return providers;
};

const pickVideoFile = (video, targetHeight) => {
    const files = (video?.video_files || []).filter(
        (file) => file?.link && (!file.file_type || file.file_type === "video/mp4")
    );

    if (!files.length) return null;

    const sorted = [...files].sort((a, b) => (a.height || 0) - (b.height || 0));

    return (
        sorted.find(
            (file) =>
                (file.height || 0) >= targetHeight &&
                (file.height || 0) <= targetHeight * 2
        ) || sorted[sorted.length - 1]
    );
};

const buildClipList = (videos, targetDuration, targetHeight) => {
    const clips = [];
    const usedIds = new Set();
    let total = 0;

    const addClips = () => {
        for (const video of videos) {
            if (total >= targetDuration || clips.length >= MAX_CLIPS) return;

            if (!video?.id || usedIds.has(video.id)) continue;
            usedIds.add(video.id);

            const file = pickVideoFile(video, targetHeight);
            if (!file) continue;

            const sourceDuration = Number(video.duration) || SEGMENT_SECONDS;
            const segment = Math.min(
                SEGMENT_SECONDS,
                Math.max(sourceDuration, 2)
            );

            if (segment < 2) continue;

            clips.push({
                url: file.link,
                segment: Number(segment.toFixed(2)),
            });
            total += segment;
        }
    };

    addClips();

    // Not enough footage in the search results: reuse the same clips.
    const initialCount = clips.length;
    if (initialCount > 0) {
        while (total < targetDuration && clips.length < MAX_CLIPS) {
            const clip = clips[clips.length % initialCount];
            clips.push({ ...clip });
            total += clip.segment;
        }
    }

    return clips;
};

const downloadClip = async (url, filePath) => {
    try {
        const response = await axios.get(url, {
            responseType: "arraybuffer",
            timeout: 180000,
            maxContentLength: 200 * 1024 * 1024,
            maxBodyLength: 200 * 1024 * 1024,
        });

        await fsp.writeFile(filePath, Buffer.from(response.data));
    } catch (error) {
        throw new Error(`Could not download stock clip: ${error.message}`);
    }
};

const renderVideo = async (clips, shape, outputPath) => {
    const { width, height } = shape;
    const args = ["-y"];

    clips.forEach((clip) => {
        args.push("-i", clip.filePath);
    });

    const filterParts = clips.map((clip, index) => {
        const duration = clip.segment.toFixed(2);

        // Scale and crop to the target size, keep a fixed frame rate,
        // hold the last frame if the clip is short, then trim to exact length.
        return (
            `[${index}:v]` +
            `scale=${width}:${height}:force_original_aspect_ratio=increase,` +
            `crop=${width}:${height},fps=30,setsar=1,` +
            `tpad=stop_mode=clone:stop_duration=${duration},` +
            `trim=start=0:duration=${duration},setpts=PTS-STARTPTS,` +
            `format=yuv420p[v${index}]`
        );
    });

    const concatInputs = clips.map((_, index) => `[v${index}]`).join("");
    const filter = `${filterParts.join(";")};${concatInputs}concat=n=${clips.length}:v=1:a=0[out]`;

    args.push(
        "-filter_complex", filter,
        "-map", "[out]",
        "-an",
        "-c:v", "libx264",
        "-preset", "veryfast",
        "-crf", "26",
        "-movflags", "+faststart",
        outputPath
    );

    try {
        await execFileAsync(getFfmpegPath(), args, {
            maxBuffer: 20 * 1024 * 1024,
            timeout: 300000,
        });
    } catch (error) {
        const detail = String(error.stderr || error.message || "")
            .trim()
            .split("\n")
            .slice(-3)
            .join(" ");

        throw new Error(`FFmpeg failed${detail ? `: ${detail}` : ""}`);
    }
};

export const createStockVideo = async (prompt, options = {}) => {
    if (!prompt || !String(prompt).trim()) {
        throw new Error("Prompt is required");
    }

    const requestedDuration = Number(options.duration) || 15;
    const targetDuration = Math.min(
        Math.max(requestedDuration, MIN_DURATION),
        MAX_DURATION
    );

    const shape = getVideoShape(options.aspectRatio);
    const queries = buildQueries(extractKeywords(prompt), options.searchKeywords);

    const providers = getStockProviders();

    if (!providers.length) {
        throw new Error(
            "No stock video key is set. Add PIXABAY_API_KEY (https://pixabay.com/api/docs/) or PEXELS_API_KEY to the backend .env file"
        );
    }

    let videos = [];
    let usedProvider = "";

    for (const provider of providers) {
        for (const query of queries) {
            try {
                videos = await provider.search(query, shape.orientation);
            } catch (error) {
                // Do not stop on one provider failing if another key is available.
                console.error(error.message);
                videos = [];
                break;
            }

            if (videos.length) break;
        }

        if (videos.length) {
            usedProvider = provider.name;
            break;
        }
    }

    if (!videos.length) {
        throw new Error("No stock clips found for this prompt");
    }

    const clips = buildClipList(videos, targetDuration, shape.height);

    if (!clips.length) {
        throw new Error("No usable stock clips found for this prompt");
    }

    const tempDir = await fsp.mkdtemp(path.join(os.tmpdir(), "reelforge-"));
    const fileName = `${uuidv4()}.mp4`;

    try {
        await fsp.mkdir(UPLOADS_DIR, { recursive: true });

        for (let index = 0; index < clips.length; index += 1) {
            clips[index].filePath = path.join(tempDir, `clip-${index}.mp4`);
            await downloadClip(clips[index].url, clips[index].filePath);
        }

        const outputPath = path.join(UPLOADS_DIR, fileName);
        await renderVideo(clips, shape, outputPath);

        const totalDuration = Math.round(
            clips.reduce((sum, clip) => sum + clip.segment, 0)
        );
        const baseUrl = (
            process.env.BACKEND_URL ||
            `http://localhost:${process.env.APP_PORT || 5000}`
        ).replace(/\/+$/, "");

        return {
            video: {
                url: `${baseUrl}/uploads/videos/${fileName}`,
                file_name: fileName,
            },
            duration: totalDuration,
            source: usedProvider,
            clips: clips.length,
        };
    } finally {
        await fsp.rm(tempDir, { recursive: true, force: true }).catch(() => {});
    }
};
