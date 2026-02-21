import { sql } from "drizzle-orm";
import { pgTable, text, varchar, serial, integer, timestamp, jsonb, boolean } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

export const users = pgTable("users", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  username: text("username").notNull().unique(),
  password: text("password").notNull(),
});

export const insertUserSchema = createInsertSchema(users).pick({
  username: true,
  password: true,
});

export type InsertUser = z.infer<typeof insertUserSchema>;
export type User = typeof users.$inferSelect;

export const projects = pgTable("projects", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  sourceType: text("source_type").notNull(),
  sourceUrl: text("source_url"),
  detectedLanguage: text("detected_language"),
  targetLanguage: text("target_language"),
  status: text("status").notNull().default("pending"),
  modelUsed: text("model_used"),
  createdAt: timestamp("created_at").default(sql`CURRENT_TIMESTAMP`).notNull(),
});

export const insertProjectSchema = createInsertSchema(projects).omit({
  id: true,
  createdAt: true,
});

export type Project = typeof projects.$inferSelect;
export type InsertProject = z.infer<typeof insertProjectSchema>;

export const transcriptionSegments = pgTable("transcription_segments", {
  id: serial("id").primaryKey(),
  projectId: integer("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
  segmentIndex: integer("segment_index").notNull(),
  startTime: text("start_time"),
  endTime: text("end_time"),
  originalText: text("original_text").notNull(),
  editedText: text("edited_text"),
  speaker: text("speaker"),
  confidence: text("confidence"),
});

export const insertSegmentSchema = createInsertSchema(transcriptionSegments).omit({
  id: true,
});

export type TranscriptionSegment = typeof transcriptionSegments.$inferSelect;
export type InsertSegment = z.infer<typeof insertSegmentSchema>;

export const languageModelConfigs = pgTable("language_model_configs", {
  id: serial("id").primaryKey(),
  languageCode: text("language_code").notNull().unique(),
  languageName: text("language_name").notNull(),
  defaultModel: text("default_model").notNull(),
  isAutoDetect: boolean("is_auto_detect").default(false),
});

export const insertLanguageModelConfigSchema = createInsertSchema(languageModelConfigs).omit({
  id: true,
});

export type LanguageModelConfig = typeof languageModelConfigs.$inferSelect;
export type InsertLanguageModelConfig = z.infer<typeof insertLanguageModelConfigSchema>;

export const MODEL_PROVIDER_TYPES = ["openai", "huggingface", "local", "custom"] as const;
export type ModelProviderType = typeof MODEL_PROVIDER_TYPES[number];

export const modelEndpoints = pgTable("model_endpoints", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  providerType: text("provider_type").notNull(),
  baseUrl: text("base_url").notNull(),
  apiKeyEnvVar: text("api_key_env_var"),
  models: text("models").array().notNull(),
  isEnabled: boolean("is_enabled").default(true),
  createdAt: timestamp("created_at").default(sql`CURRENT_TIMESTAMP`).notNull(),
});

export const insertModelEndpointSchema = createInsertSchema(modelEndpoints).omit({
  id: true,
  createdAt: true,
});

export type ModelEndpoint = typeof modelEndpoints.$inferSelect;
export type InsertModelEndpoint = z.infer<typeof insertModelEndpointSchema>;

export const BUILTIN_OPENAI_MODELS = [
  { id: "gpt-5.2", name: "GPT-5.2", description: "Most capable, best for complex translations" },
  { id: "gpt-5.1", name: "GPT-5.1", description: "High quality, good for most tasks" },
  { id: "gpt-5", name: "GPT-5", description: "Reliable general purpose" },
  { id: "gpt-5-mini", name: "GPT-5 Mini", description: "Cost effective, high volume" },
  { id: "gpt-5-nano", name: "GPT-5 Nano", description: "Fastest, most cost effective" },
  { id: "o4-mini", name: "O4 Mini", description: "Complex reasoning tasks" },
  { id: "gpt-4o-mini-transcribe", name: "Transcription Model", description: "Speech-to-text only" },
] as const;

export const AVAILABLE_MODELS = BUILTIN_OPENAI_MODELS;

export const SUPPORTED_LANGUAGES = [
  { code: "en", name: "English" },
  { code: "es", name: "Spanish" },
  { code: "fr", name: "French" },
  { code: "de", name: "German" },
  { code: "it", name: "Italian" },
  { code: "pt", name: "Portuguese" },
  { code: "ru", name: "Russian" },
  { code: "zh", name: "Chinese" },
  { code: "ja", name: "Japanese" },
  { code: "ko", name: "Korean" },
  { code: "ar", name: "Arabic" },
  { code: "hi", name: "Hindi" },
  { code: "tr", name: "Turkish" },
  { code: "vi", name: "Vietnamese" },
  { code: "th", name: "Thai" },
  { code: "pl", name: "Polish" },
  { code: "nl", name: "Dutch" },
  { code: "sv", name: "Swedish" },
  { code: "uk", name: "Ukrainian" },
  { code: "fa", name: "Persian" },
] as const;

export const linguists = pgTable("linguists", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email"),
  specializations: text("specializations").array(),
  createdAt: timestamp("created_at").default(sql`CURRENT_TIMESTAMP`).notNull(),
});

export const insertLinguistSchema = createInsertSchema(linguists).omit({
  id: true,
  createdAt: true,
});

export type Linguist = typeof linguists.$inferSelect;
export type InsertLinguist = z.infer<typeof insertLinguistSchema>;

export const segmentReviews = pgTable("segment_reviews", {
  id: serial("id").primaryKey(),
  segmentId: integer("segment_id").notNull().references(() => transcriptionSegments.id, { onDelete: "cascade" }),
  projectId: integer("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
  linguistId: integer("linguist_id").notNull().references(() => linguists.id, { onDelete: "cascade" }),
  originalText: text("original_text").notNull(),
  editedText: text("edited_text").notNull(),
  wasModified: boolean("was_modified").default(false),
  durationMs: integer("duration_ms"),
  createdAt: timestamp("created_at").default(sql`CURRENT_TIMESTAMP`).notNull(),
});

export const insertSegmentReviewSchema = createInsertSchema(segmentReviews).omit({
  id: true,
  createdAt: true,
});

export type SegmentReview = typeof segmentReviews.$inferSelect;
export type InsertSegmentReview = z.infer<typeof insertSegmentReviewSchema>;

export interface LinguistMetrics {
  linguistId: number;
  linguistName: string;
  totalReviews: number;
  segmentsEdited: number;
  segmentsApproved: number;
  totalTimeMs: number;
  avgTimePerSegmentMs: number;
  projectsContributed: number;
}

export interface TranscriptionArtifact {
  projectId: number;
  projectName: string;
  sourceType: string;
  detectedLanguage: string;
  targetLanguage: string;
  modelUsed: string;
  createdAt: string;
  exportedAt: string;
  segments: {
    index: number;
    startTime?: string;
    endTime?: string;
    originalText: string;
    editedText: string;
    speaker?: string;
    confidence?: string;
  }[];
  contributors: {
    linguistId: number;
    name: string;
    segmentsReviewed: number;
    segmentsEdited: number;
    totalTimeMs: number;
  }[];
  metadata: {
    totalSegments: number;
    editedSegments: number;
    totalReviews: number;
    version: string;
  };
}
