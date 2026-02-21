import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import multer from "multer";
import { tmpdir } from "os";
import { join } from "path";
import { readFile, unlink } from "fs/promises";
import OpenAI, { toFile } from "openai";
import { ensureCompatibleFormat } from "./replit_integrations/audio/client";
import type { TranscriptionArtifact, InsertSegment } from "@shared/schema";
import { BUILTIN_OPENAI_MODELS, MODEL_PROVIDER_TYPES } from "@shared/schema";
import { z } from "zod";

const endpointBodySchema = z.object({
  name: z.string().min(1),
  providerType: z.enum(MODEL_PROVIDER_TYPES),
  baseUrl: z.string().url(),
  apiKeyEnvVar: z.string().nullable().optional(),
  models: z.array(z.string().min(1)).min(1),
  isEnabled: z.boolean().optional().default(true),
});

const upload = multer({
  dest: join(tmpdir(), "linguaflow-uploads"),
  limits: { fileSize: 100 * 1024 * 1024 },
});

const builtinOpenai = new OpenAI({
  apiKey: process.env.AI_INTEGRATIONS_OPENAI_API_KEY,
  baseURL: process.env.AI_INTEGRATIONS_OPENAI_BASE_URL,
});

async function getClientForModel(modelId: string): Promise<{ client: OpenAI; resolvedModel: string }> {
  const builtinModel = BUILTIN_OPENAI_MODELS.find((m) => m.id === modelId);
  if (builtinModel) {
    return { client: builtinOpenai, resolvedModel: modelId };
  }

  const endpoint = await storage.getModelEndpointByModel(modelId);
  if (!endpoint) {
    return { client: builtinOpenai, resolvedModel: modelId };
  }

  const apiKey = endpoint.apiKeyEnvVar ? process.env[endpoint.apiKeyEnvVar] || "" : "";

  const client = new OpenAI({
    apiKey: apiKey || "not-needed",
    baseURL: endpoint.baseUrl,
  });

  return { client, resolvedModel: modelId };
}

async function detectLanguage(text: string, model: string): Promise<{ languageCode: string; languageName: string; confidence: string }> {
  const { client, resolvedModel } = await getClientForModel(model);
  const response = await client.chat.completions.create({
    model: resolvedModel,
    messages: [
      {
        role: "system",
        content: `You are a language detection expert. Analyze the given text and identify the language. Respond ONLY with a JSON object containing these exact fields:
- "languageCode": ISO 639-1 two-letter code (e.g., "en", "es", "fr", "zh", "ja")
- "languageName": Full English name of the language (e.g., "English", "Spanish")
- "confidence": A decimal between 0 and 1 indicating your confidence`
      },
      { role: "user", content: text.substring(0, 2000) }
    ],
    max_completion_tokens: 200,
  });

  const content = response.choices[0]?.message?.content || "";
  try {
    const jsonMatch = content.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      return JSON.parse(jsonMatch[0]);
    }
  } catch {}
  return { languageCode: "en", languageName: "English", confidence: "0.5" };
}

async function processTextWithAI(text: string, model: string): Promise<{ segments: { text: string; speaker?: string }[] }> {
  const { client, resolvedModel } = await getClientForModel(model);
  const response = await client.chat.completions.create({
    model: resolvedModel,
    messages: [
      {
        role: "system",
        content: `You are a text processing assistant for a linguistic translation workbench. Analyze the given text and break it into logical segments (paragraphs, sentences, or speaker turns). Respond ONLY with a JSON object containing:
- "segments": An array of objects, each with:
  - "text": The segment text
  - "speaker": (optional) If you can detect different speakers, label them`
      },
      { role: "user", content: text }
    ],
    max_completion_tokens: 8192,
  });

  const content = response.choices[0]?.message?.content || "";
  try {
    const jsonMatch = content.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      return JSON.parse(jsonMatch[0]);
    }
  } catch {}
  return { segments: [{ text }] };
}

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {

  // Projects CRUD
  app.get("/api/projects", async (_req, res) => {
    try {
      const allProjects = await storage.getAllProjects();
      res.json(allProjects);
    } catch (error) {
      console.error("Error fetching projects:", error);
      res.status(500).json({ error: "Failed to fetch projects" });
    }
  });

  app.get("/api/projects/:id", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const project = await storage.getProject(id);
      if (!project) return res.status(404).json({ error: "Project not found" });
      res.json(project);
    } catch (error) {
      console.error("Error fetching project:", error);
      res.status(500).json({ error: "Failed to fetch project" });
    }
  });

  app.get("/api/projects/:id/segments", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const segments = await storage.getSegmentsByProject(id);
      res.json(segments);
    } catch (error) {
      console.error("Error fetching segments:", error);
      res.status(500).json({ error: "Failed to fetch segments" });
    }
  });

  app.delete("/api/projects/:id", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      await storage.deleteProject(id);
      res.status(204).send();
    } catch (error) {
      console.error("Error deleting project:", error);
      res.status(500).json({ error: "Failed to delete project" });
    }
  });

  // Process media (audio/video) upload
  app.post("/api/projects/process", upload.single("file"), async (req, res) => {
    try {
      const file = req.file;
      const model = (req.body.model as string) || "gpt-5.2";

      if (!file) {
        return res.status(400).json({ error: "No file uploaded" });
      }

      const sourceType = file.mimetype.startsWith("video/") ? "video" : "audio";

      // Create project
      const project = await storage.createProject({
        name: file.originalname.replace(/\.[^/.]+$/, ""),
        sourceType,
        status: "processing",
        modelUsed: model,
      });

      try {
        // Read and convert file
        const fileBuffer = await readFile(file.path);
        const { buffer: compatibleBuffer, format: inputFormat } = await ensureCompatibleFormat(fileBuffer);

        // Transcribe using OpenAI
        const audioFile = await toFile(compatibleBuffer, `audio.${inputFormat}`);
        const transcription = await builtinOpenai.audio.transcriptions.create({
          file: audioFile,
          model: "gpt-4o-mini-transcribe",
          response_format: "json",
        });

        const transcribedText = transcription.text || "";

        // Detect language
        const langResult = await detectLanguage(transcribedText, model);

        // Auto-select model based on language config if available
        let processingModel = model;
        const langConfig = await storage.getLanguageConfig(langResult.languageCode);
        if (langConfig && langConfig.isAutoDetect) {
          processingModel = langConfig.defaultModel;
        }

        // Process text into segments
        const processed = await processTextWithAI(transcribedText, processingModel);

        // Save segments
        const segmentsToInsert: InsertSegment[] = processed.segments.map((seg, index) => ({
          projectId: project.id,
          segmentIndex: index,
          originalText: seg.text,
          editedText: seg.text,
          speaker: seg.speaker || null,
          confidence: langResult.confidence,
        }));

        await storage.createSegments(segmentsToInsert);

        // Update project with auto-detected model
        await storage.updateProject(project.id, {
          status: "completed",
          detectedLanguage: langResult.languageCode,
          modelUsed: processingModel,
        });

        res.json({ projectId: project.id, language: langResult, modelUsed: processingModel });
      } catch (processError) {
        console.error("Processing error:", processError);
        await storage.updateProject(project.id, { status: "failed" });
        throw processError;
      } finally {
        // Cleanup uploaded file
        await unlink(file.path).catch(() => {});
      }
    } catch (error) {
      console.error("Error processing media:", error);
      res.status(500).json({ error: "Failed to process media" });
    }
  });

  // Process text input
  app.post("/api/projects/process-text", async (req, res) => {
    try {
      const { text, model = "gpt-5.2" } = req.body;

      if (!text || typeof text !== "string") {
        return res.status(400).json({ error: "Text is required" });
      }

      // Create project
      const project = await storage.createProject({
        name: `Text - ${text.substring(0, 40)}...`,
        sourceType: "text",
        status: "processing",
        modelUsed: model,
      });

      try {
        // Detect language
        const langResult = await detectLanguage(text, model);

        // Auto-select model based on language config if available
        let processingModel = model;
        const langConfig = await storage.getLanguageConfig(langResult.languageCode);
        if (langConfig && langConfig.isAutoDetect) {
          processingModel = langConfig.defaultModel;
        }

        // Process text into segments
        const processed = await processTextWithAI(text, processingModel);

        // Save segments
        const segmentsToInsert: InsertSegment[] = processed.segments.map((seg, index) => ({
          projectId: project.id,
          segmentIndex: index,
          originalText: seg.text,
          editedText: seg.text,
          speaker: seg.speaker || null,
          confidence: langResult.confidence,
        }));

        await storage.createSegments(segmentsToInsert);

        // Update project with auto-detected model
        await storage.updateProject(project.id, {
          status: "completed",
          detectedLanguage: langResult.languageCode,
          modelUsed: processingModel,
        });

        res.json({ projectId: project.id, language: langResult, modelUsed: processingModel });
      } catch (processError) {
        console.error("Processing error:", processError);
        await storage.updateProject(project.id, { status: "failed" });
        throw processError;
      }
    } catch (error) {
      console.error("Error processing text:", error);
      res.status(500).json({ error: "Failed to process text" });
    }
  });

  // Update segment
  app.patch("/api/segments/:id", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const { editedText } = req.body;

      if (typeof editedText !== "string") {
        return res.status(400).json({ error: "editedText is required" });
      }

      const segment = await storage.updateSegment(id, editedText);
      if (!segment) return res.status(404).json({ error: "Segment not found" });
      res.json(segment);
    } catch (error) {
      console.error("Error updating segment:", error);
      res.status(500).json({ error: "Failed to update segment" });
    }
  });

  // Export project as JSON artifact
  app.get("/api/projects/:id/export", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const project = await storage.getProject(id);
      if (!project) return res.status(404).json({ error: "Project not found" });

      const segments = await storage.getSegmentsByProject(id);

      const reviewMetrics = await storage.getProjectReviewMetrics(id);

      const artifact: TranscriptionArtifact = {
        projectId: project.id,
        projectName: project.name,
        sourceType: project.sourceType,
        detectedLanguage: project.detectedLanguage || "unknown",
        targetLanguage: project.targetLanguage || "",
        modelUsed: project.modelUsed || "unknown",
        createdAt: project.createdAt.toISOString(),
        exportedAt: new Date().toISOString(),
        segments: segments.map((s) => ({
          index: s.segmentIndex,
          startTime: s.startTime || undefined,
          endTime: s.endTime || undefined,
          originalText: s.originalText,
          editedText: s.editedText || s.originalText,
          speaker: s.speaker || undefined,
          confidence: s.confidence || undefined,
        })),
        contributors: reviewMetrics.map((m) => ({
          linguistId: m.linguistId,
          name: m.linguistName,
          segmentsReviewed: m.totalReviews,
          segmentsEdited: m.segmentsEdited,
          totalTimeMs: m.totalTimeMs,
        })),
        metadata: {
          totalSegments: segments.length,
          editedSegments: segments.filter((s) => s.editedText && s.editedText !== s.originalText).length,
          totalReviews: reviewMetrics.reduce((sum, m) => sum + m.totalReviews, 0),
          version: "1.1.0",
        },
      };

      res.json(artifact);
    } catch (error) {
      console.error("Error exporting project:", error);
      res.status(500).json({ error: "Failed to export project" });
    }
  });

  // Language Model Configs
  app.get("/api/language-configs", async (_req, res) => {
    try {
      const configs = await storage.getAllLanguageConfigs();
      res.json(configs);
    } catch (error) {
      console.error("Error fetching configs:", error);
      res.status(500).json({ error: "Failed to fetch configs" });
    }
  });

  app.post("/api/language-configs", async (req, res) => {
    try {
      const { languageCode, languageName, defaultModel, isAutoDetect } = req.body;
      const config = await storage.createLanguageConfig({
        languageCode,
        languageName,
        defaultModel,
        isAutoDetect: isAutoDetect || false,
      });
      res.status(201).json(config);
    } catch (error) {
      console.error("Error creating config:", error);
      res.status(500).json({ error: "Failed to create config" });
    }
  });

  app.patch("/api/language-configs/:id", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const config = await storage.updateLanguageConfig(id, req.body);
      if (!config) return res.status(404).json({ error: "Config not found" });
      res.json(config);
    } catch (error) {
      console.error("Error updating config:", error);
      res.status(500).json({ error: "Failed to update config" });
    }
  });

  app.delete("/api/language-configs/:id", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      await storage.deleteLanguageConfig(id);
      res.status(204).send();
    } catch (error) {
      console.error("Error deleting config:", error);
      res.status(500).json({ error: "Failed to delete config" });
    }
  });

  // Model Endpoints CRUD
  app.get("/api/model-endpoints", async (_req, res) => {
    try {
      const endpoints = await storage.getAllModelEndpoints();
      res.json(endpoints);
    } catch (error) {
      console.error("Error fetching endpoints:", error);
      res.status(500).json({ error: "Failed to fetch model endpoints" });
    }
  });

  app.post("/api/model-endpoints", async (req, res) => {
    try {
      const parsed = endpointBodySchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: "Invalid endpoint data", details: parsed.error.flatten() });
      }
      const endpoint = await storage.createModelEndpoint({
        ...parsed.data,
        apiKeyEnvVar: parsed.data.apiKeyEnvVar || null,
      });
      res.status(201).json(endpoint);
    } catch (error) {
      console.error("Error creating endpoint:", error);
      res.status(500).json({ error: "Failed to create model endpoint" });
    }
  });

  app.patch("/api/model-endpoints/:id", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const parsed = endpointBodySchema.partial().safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: "Invalid endpoint data", details: parsed.error.flatten() });
      }
      const endpoint = await storage.updateModelEndpoint(id, parsed.data);
      if (!endpoint) return res.status(404).json({ error: "Endpoint not found" });
      res.json(endpoint);
    } catch (error) {
      console.error("Error updating endpoint:", error);
      res.status(500).json({ error: "Failed to update model endpoint" });
    }
  });

  app.delete("/api/model-endpoints/:id", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      await storage.deleteModelEndpoint(id);
      res.status(204).send();
    } catch (error) {
      console.error("Error deleting endpoint:", error);
      res.status(500).json({ error: "Failed to delete model endpoint" });
    }
  });

  // Aggregated models list (builtin + custom endpoints)
  app.get("/api/available-models", async (_req, res) => {
    try {
      const endpoints = await storage.getAllModelEndpoints();
      const builtinModels = BUILTIN_OPENAI_MODELS.filter((m) => m.id !== "gpt-4o-mini-transcribe").map((m) => ({
        id: m.id,
        name: m.name,
        description: m.description,
        provider: "openai" as const,
        providerName: "OpenAI (Built-in)",
      }));

      const customModels = endpoints
        .filter((ep) => ep.isEnabled)
        .flatMap((ep) =>
          ep.models.map((modelId) => ({
            id: modelId,
            name: modelId,
            description: `via ${ep.name}`,
            provider: ep.providerType,
            providerName: ep.name,
          }))
        );

      res.json([...builtinModels, ...customModels]);
    } catch (error) {
      console.error("Error fetching available models:", error);
      res.status(500).json({ error: "Failed to fetch available models" });
    }
  });

  // Linguist CRUD
  const linguistBodySchema = z.object({
    name: z.string().min(1),
    email: z.string().email().nullable().optional(),
    specializations: z.array(z.string()).nullable().optional(),
  });

  app.get("/api/linguists", async (_req, res) => {
    try {
      const allLinguists = await storage.getAllLinguists();
      res.json(allLinguists);
    } catch (error) {
      console.error("Error fetching linguists:", error);
      res.status(500).json({ error: "Failed to fetch linguists" });
    }
  });

  app.post("/api/linguists", async (req, res) => {
    try {
      const parsed = linguistBodySchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: "Invalid linguist data", details: parsed.error.flatten() });
      }
      const linguist = await storage.createLinguist({
        name: parsed.data.name,
        email: parsed.data.email || null,
        specializations: parsed.data.specializations || null,
      });
      res.status(201).json(linguist);
    } catch (error) {
      console.error("Error creating linguist:", error);
      res.status(500).json({ error: "Failed to create linguist" });
    }
  });

  app.patch("/api/linguists/:id", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const parsed = linguistBodySchema.partial().safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: "Invalid linguist data", details: parsed.error.flatten() });
      }
      const linguist = await storage.updateLinguist(id, parsed.data);
      if (!linguist) return res.status(404).json({ error: "Linguist not found" });
      res.json(linguist);
    } catch (error) {
      console.error("Error updating linguist:", error);
      res.status(500).json({ error: "Failed to update linguist" });
    }
  });

  app.delete("/api/linguists/:id", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      await storage.deleteLinguist(id);
      res.status(204).send();
    } catch (error) {
      console.error("Error deleting linguist:", error);
      res.status(500).json({ error: "Failed to delete linguist" });
    }
  });

  // Segment Reviews
  const reviewBodySchema = z.object({
    segmentId: z.number().int().positive(),
    projectId: z.number().int().positive(),
    linguistId: z.number().int().positive(),
    originalText: z.string(),
    editedText: z.string(),
    wasModified: z.boolean().optional().default(false),
    durationMs: z.number().int().nullable().optional(),
  });

  app.post("/api/reviews", async (req, res) => {
    try {
      const parsed = reviewBodySchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: "Invalid review data", details: parsed.error.flatten() });
      }
      const review = await storage.createSegmentReview({
        ...parsed.data,
        durationMs: parsed.data.durationMs ?? null,
        wasModified: parsed.data.wasModified ?? false,
      });
      res.status(201).json(review);
    } catch (error) {
      console.error("Error creating review:", error);
      res.status(500).json({ error: "Failed to create review" });
    }
  });

  app.get("/api/projects/:id/reviews", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const reviews = await storage.getReviewsByProject(id);
      res.json(reviews);
    } catch (error) {
      console.error("Error fetching project reviews:", error);
      res.status(500).json({ error: "Failed to fetch project reviews" });
    }
  });

  app.get("/api/segments/:id/reviews", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const reviews = await storage.getReviewsBySegment(id);
      res.json(reviews);
    } catch (error) {
      console.error("Error fetching segment reviews:", error);
      res.status(500).json({ error: "Failed to fetch segment reviews" });
    }
  });

  // Metrics & Contributions
  app.get("/api/review-metrics", async (req, res) => {
    try {
      const linguistId = req.query.linguistId ? parseInt(req.query.linguistId as string) : undefined;
      const metrics = await storage.getLinguistMetrics(linguistId);
      res.json(metrics);
    } catch (error) {
      console.error("Error fetching metrics:", error);
      res.status(500).json({ error: "Failed to fetch review metrics" });
    }
  });

  app.get("/api/projects/:id/review-metrics", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const metrics = await storage.getProjectReviewMetrics(id);
      res.json(metrics);
    } catch (error) {
      console.error("Error fetching project review metrics:", error);
      res.status(500).json({ error: "Failed to fetch project review metrics" });
    }
  });

  app.get("/api/linguists/:id/contributions", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const linguist = await storage.getLinguist(id);
      if (!linguist) return res.status(404).json({ error: "Linguist not found" });

      const reviews = await storage.getReviewsByLinguist(id);
      const metrics = await storage.getLinguistMetrics(id);

      const projectIds = Array.from(new Set(reviews.map(r => r.projectId)));
      const projectDetails = await Promise.all(projectIds.map(pid => storage.getProject(pid)));

      res.json({
        linguist,
        metrics: metrics[0] || null,
        recentReviews: reviews.slice(0, 50),
        projects: projectDetails.filter(Boolean),
      });
    } catch (error) {
      console.error("Error fetching contributions:", error);
      res.status(500).json({ error: "Failed to fetch contributions" });
    }
  });

  return httpServer;
}
