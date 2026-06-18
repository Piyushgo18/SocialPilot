import { Response } from "express";
import { AuthRequest } from "../middlewares/authMiddlewware.js";
import { GoogleGenAI } from "@google/genai";
import { cloudinary } from "../config/cloudinary.js";
import { Generation } from "../models/Generation.js";
import { Post } from "../models/Post.js";
import { Account } from "../models/Account.js";

const allowedPlatforms = [
    "twitter",
    "linkedin",
    "facebook",
    "instagram",
    "facebook_page",
    "linkedin_page",
    "instagram_business",
] as const;

type Platform = typeof allowedPlatforms[number];

const isPlatform = (platform: string): platform is Platform => {
    return (allowedPlatforms as readonly string[]).includes(platform);
}

const getGeminiErrorDetails = (error: any) => {
    const data = error?.response?.data || error?.error || error;
    const rawMessage = data?.error?.message || data?.message || error?.message || "Gemini request failed";

    if(typeof rawMessage === "string"){
        try {
            const parsed = JSON.parse(rawMessage);
            return {
                code: parsed?.error?.code || data?.error?.code || data?.code || error?.status,
                status: parsed?.error?.status || data?.error?.status || data?.status,
                message: parsed?.error?.message || rawMessage,
            }
        } catch (e) {
            return {
                code: data?.error?.code || data?.code || error?.status,
                status: data?.error?.status || data?.status,
                message: rawMessage,
            }
        }
    }

    return {
        code: data?.error?.code || data?.code || error?.status,
        status: data?.error?.status || data?.status,
        message: String(rawMessage),
    }
}

const isGeminiPermissionError = (error: any) => {
    const details = getGeminiErrorDetails(error);
    return details.code === 403 || details.status === "PERMISSION_DENIED";
}

const isGeminiQuotaError = (error: any) => {
    const details = getGeminiErrorDetails(error);
    return details.code === 429 || details.status === "RESOURCE_EXHAUSTED";
}

const getGeminiTextModels = () => {
    const configuredModel = process.env.GEMINI_TEXT_MODEL?.trim();
    return [
        configuredModel,
        "gemini-2.5-flash",
        "gemini-2.0-flash",
    ].filter((model, index, models): model is string => Boolean(model) && models.indexOf(model) === index);
}

const generateGeminiText = async (ai: GoogleGenAI, prompt: string, tone: string) => {
    let lastError: any;

    for(const model of getGeminiTextModels()){
        try {
            return await ai.models.generateContent({
                model,
                contents: `Generate a social media post based on this prompt: "${prompt}". 
                Tone: ${tone}. 
                Include relevant hashtags.
                Format the response as JSON with "content" and "imagePrompt" fields. 
                The "imagePrompt" should be a highly descriptive prompt for an image generator that complements the post.`,
            });
        } catch (error: any) {
            lastError = error;
            console.error(`Gemini text generation failed for ${model}:`, getGeminiErrorDetails(error));
        }
    }

    throw lastError;
}

const generateGeminiImage = async (ai: GoogleGenAI, prompt: string): Promise<string> => {
    const imageResponse = await ai.models.generateContent({
        model: process.env.GEMINI_IMAGE_MODEL || "gemini-2.5-flash-image",
        contents: prompt,
        config: {
            responseModalities: ["TEXT", "IMAGE"],
        },
    });

    const parts = imageResponse.candidates?.[0]?.content?.parts || [];
    const imagePart = parts.find((part: any) => part.inlineData?.data);

    if(!imagePart?.inlineData?.data){
        throw new Error("Gemini did not return an image.");
    }

    const mimeType = imagePart.inlineData.mimeType || "image/png";
    const uploadResult = await cloudinary.uploader.upload(
        `data:${mimeType};base64,${imagePart.inlineData.data}`,
        { folder: "ai-generations" }
    );

    return uploadResult.secure_url;
}

const escapeSvgText = (value: string) => {
    return value
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}

const wrapText = (value: string, maxLineLength: number, maxLines: number) => {
    const words = value.replace(/\s+/g, " ").trim().split(" ");
    const lines: string[] = [];
    let currentLine = "";

    for(const word of words){
        const nextLine = currentLine ? `${currentLine} ${word}` : word;
        if(nextLine.length > maxLineLength && currentLine){
            lines.push(currentLine);
            currentLine = word;
        } else {
            currentLine = nextLine;
        }

        if(lines.length === maxLines){
            break;
        }
    }

    if(currentLine && lines.length < maxLines){
        lines.push(currentLine);
    }

    if(words.join(" ").length > lines.join(" ").length && lines.length > 0){
        lines[lines.length - 1] = `${lines[lines.length - 1].replace(/[.,;:!?]$/, "")}...`;
    }

    return lines;
}

const generateFallbackSocialCard = async (content: string, prompt: string, tone: string): Promise<string> => {
    const title = prompt || "Social post";
    const titleLines = wrapText(title, 28, 2);
    const contentLines = wrapText(content, 42, 7);

    const titleSvg = titleLines
        .map((line, index) => `<tspan x="96" y="${176 + index * 54}">${escapeSvgText(line)}</tspan>`)
        .join("");

    const contentSvg = contentLines
        .map((line, index) => `<tspan x="96" y="${352 + index * 42}">${escapeSvgText(line)}</tspan>`)
        .join("");

    const svg = `
        <svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1080" viewBox="0 0 1080 1080">
            <rect width="1080" height="1080" fill="#f8fafc"/>
            <rect x="64" y="64" width="952" height="952" rx="56" fill="#ffffff" stroke="#e2e8f0" stroke-width="4"/>
            <circle cx="890" cy="190" r="92" fill="#f97316" opacity="0.16"/>
            <circle cx="814" cy="260" r="54" fill="#22c55e" opacity="0.18"/>
            <rect x="96" y="96" width="222" height="52" rx="26" fill="#ecfdf5"/>
            <text x="128" y="131" font-family="Arial, Helvetica, sans-serif" font-size="22" font-weight="700" fill="#047857">${escapeSvgText(tone || "Generated")}</text>
            <text font-family="Arial, Helvetica, sans-serif" font-size="48" font-weight="800" fill="#111827">${titleSvg}</text>
            <line x1="96" y1="292" x2="984" y2="292" stroke="#e5e7eb" stroke-width="3"/>
            <text font-family="Arial, Helvetica, sans-serif" font-size="30" font-weight="500" fill="#334155">${contentSvg}</text>
            <text x="96" y="944" font-family="Arial, Helvetica, sans-serif" font-size="24" font-weight="700" fill="#ef4444">Social Scheduler</text>
        </svg>
    `;

    const svgDataUri = `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
    const uploadResult = await cloudinary.uploader.upload(svgDataUri, {
        folder: "ai-generations",
        resource_type: "image",
        format: "png",
    });

    return uploadResult.secure_url;
}

// Generate post
// POST /api/posts/generate
export const generatePost = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const { prompt, tone, generateImage } = req.body;

        const apiKey = process.env.GEMINI_API_KEY;
        if(!apiKey){
            res.status(400).json({message: "Gemini API Key is missing. Please add it to your server/.env file." });
            return;
        }

        const ai = new GoogleGenAI({apiKey});

        // Generate Text
        let textResponse;
        try {
            textResponse = await generateGeminiText(ai, prompt, tone);
        } catch (error: any) {
            const details = getGeminiErrorDetails(error);

            res.status(isGeminiPermissionError(error) ? 403 : isGeminiQuotaError(error) ? 429 : 502).json({
                message: isGeminiPermissionError(error)
                    ? "Gemini API access was denied for generation on this Google project. Check the project in Google AI Studio, or create a new AI Studio project/key."
                    : isGeminiQuotaError(error)
                        ? "Gemini generation quota is not available for this project. Check AI Studio rate limits or enable billing for the project."
                        : "Gemini text generation failed.",
                details: details.message,
            });
            return;
        }

        let content = "";
        let imagePrompt = prompt;

        try {
            const rawText = textResponse.text || "";
            const jsonMatch = rawText.match(/\{[\s\S]*\}/);
            const data = jsonMatch ? JSON.parse(jsonMatch[0]) : {content: rawText, imagePrompt: prompt};
            content = data.content;
            imagePrompt = data.imagePrompt;
        } catch (e) {
            content = textResponse.text || ""
        }

        let mediaUrl = "";
        let imageError = "";
        if(generateImage){
           try {
                mediaUrl = await generateGeminiImage(ai, imagePrompt);
           } catch (err: any) {
                const details = getGeminiErrorDetails(err);
                imageError = details.message;
                console.error("Gemini image generation failed:", details);

                try {
                    mediaUrl = await generateFallbackSocialCard(content, prompt, tone);
                    imageError = "Gemini image quota was unavailable, so a fallback social card was generated instead.";
                } catch (fallbackError: any) {
                    console.error("Fallback social card generation failed:", fallbackError?.message || fallbackError);
                }
           } 
        }

         // Save generation to DB
          const generation = await Generation.create({
            user: req.user._id,
            prompt,
            content,
            mediaUrl,
            mediaType: mediaUrl ? "image" : undefined,
            tone
          })

          res.json({
            ...generation.toObject(),
            ...(imageError ? { imageError } : {}),
          })
        
    } catch (error: any) {
        res.status(500).json({ message: error?.message || "Server error" });
    }
}


// Get generations
// GET /api/posts/generations
export const getGenerations = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const generations = await Generation.find({user: req.user._id}).sort({createdAt: -1})
        res.json(generations)
    } catch (error: any) {
        res.status(500).json({ message: error?.message || "Server error" });
    }
}


// Get posts
// GET /api/posts
export const getPosts = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const posts = await Post.find({user: req.user._id})
        res.json(posts)
    } catch (error: any) {
        res.status(500).json({ message: error?.message || "Server error" });
    }
}


// Schedule post
// POST /api/posts
export const schedulePost = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const { content, platforms, scheduledFor, status } = req.body;

        // Parse platforms if it comes as a stringified array from FormData
        let parsedPlatforms = platforms;
        if(typeof platforms === "string"){
            try {
                parsedPlatforms = JSON.parse(platforms)
            } catch (e) {
                parsedPlatforms = platforms.split(",");
            }
        }

        const platformList = Array.isArray(parsedPlatforms)
            ? parsedPlatforms.map((platform) => String(platform).trim()).filter(Boolean)
            : [String(parsedPlatforms).trim()].filter(Boolean);

        if(platformList.length === 0){
            res.status(400).json({message: "Select at least one platform"});
            return;
        }

        const invalidPlatforms = platformList.filter((platform) => !isPlatform(platform));
        if(invalidPlatforms.length > 0){
            res.status(400).json({message: `Unsupported platform: ${invalidPlatforms.join(", ")}`});
            return;
        }

        const validPlatforms = [...new Set(platformList)] as Platform[];

        const connectedAccounts = await Account.find({
            user: req.user._id,
            platform: {$in: validPlatforms},
            status: "connected",
            zernioAccountId: {$exists: true, $nin: [null, ""]},
        });

        const connectedPlatforms = new Set(connectedAccounts.map((account) => account.platform));
        const missingPlatforms = validPlatforms.filter((platform) => !connectedPlatforms.has(platform));

        if(missingPlatforms.length > 0){
            res.status(400).json({
                message: `Connect ${missingPlatforms.join(", ")} before scheduling this post.`,
            });
            return;
        }

        let mediaUrl: string | undefined = req.body.mediaUrl;
        let mediaType: "image" | "video" | undefined = req.body.mediaType;

        if(req.file){
            const result = await new Promise<any>((resolve, reject)=>{
                const stream = cloudinary.uploader.upload_stream({resource_type: "auto", folder: "social-scheduler"}, (error, result)=>{
                    if(error) reject(error);
                    else resolve(result)
                });
                stream.end(req.file!.buffer);
            });
            mediaUrl = result.secure_url;
            mediaType = result.resource_type === "video" ? "video" : "image";
        }

        const post = await Post.create({
            user: req.user._id,
            content,
            platforms: validPlatforms,
            mediaUrl,
            mediaType,
            scheduledFor,
            status,
        })
        res.status(201).json(post)

    } catch (error: any) {
        res.status(500).json({ message: error?.message || "Server error" });
    }
}
