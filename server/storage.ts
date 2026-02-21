import { db } from "./db";
import {
  type User, type InsertUser,
  type Project, type InsertProject,
  type TranscriptionSegment, type InsertSegment,
  type LanguageModelConfig, type InsertLanguageModelConfig,
  type ModelEndpoint, type InsertModelEndpoint,
  type Linguist, type InsertLinguist,
  type SegmentReview, type InsertSegmentReview,
  type LinguistMetrics,
  users, projects, transcriptionSegments, languageModelConfigs, modelEndpoints,
  linguists, segmentReviews,
} from "@shared/schema";
import { eq, desc, sql, and, count } from "drizzle-orm";

export interface IStorage {
  getUser(id: string): Promise<User | undefined>;
  getUserByUsername(username: string): Promise<User | undefined>;
  createUser(user: InsertUser): Promise<User>;

  getAllProjects(): Promise<Project[]>;
  getProject(id: number): Promise<Project | undefined>;
  createProject(project: InsertProject): Promise<Project>;
  updateProject(id: number, data: Partial<InsertProject>): Promise<Project | undefined>;
  deleteProject(id: number): Promise<void>;

  getSegmentsByProject(projectId: number): Promise<TranscriptionSegment[]>;
  createSegment(segment: InsertSegment): Promise<TranscriptionSegment>;
  createSegments(segments: InsertSegment[]): Promise<TranscriptionSegment[]>;
  updateSegment(id: number, editedText: string): Promise<TranscriptionSegment | undefined>;
  deleteSegmentsByProject(projectId: number): Promise<void>;

  getAllLanguageConfigs(): Promise<LanguageModelConfig[]>;
  getLanguageConfig(languageCode: string): Promise<LanguageModelConfig | undefined>;
  createLanguageConfig(config: InsertLanguageModelConfig): Promise<LanguageModelConfig>;
  updateLanguageConfig(id: number, data: Partial<InsertLanguageModelConfig>): Promise<LanguageModelConfig | undefined>;
  deleteLanguageConfig(id: number): Promise<void>;

  getAllModelEndpoints(): Promise<ModelEndpoint[]>;
  getModelEndpoint(id: number): Promise<ModelEndpoint | undefined>;
  getModelEndpointByModel(modelId: string): Promise<ModelEndpoint | undefined>;
  createModelEndpoint(endpoint: InsertModelEndpoint): Promise<ModelEndpoint>;
  updateModelEndpoint(id: number, data: Partial<InsertModelEndpoint>): Promise<ModelEndpoint | undefined>;
  deleteModelEndpoint(id: number): Promise<void>;

  getAllLinguists(): Promise<Linguist[]>;
  getLinguist(id: number): Promise<Linguist | undefined>;
  createLinguist(linguist: InsertLinguist): Promise<Linguist>;
  updateLinguist(id: number, data: Partial<InsertLinguist>): Promise<Linguist | undefined>;
  deleteLinguist(id: number): Promise<void>;

  createSegmentReview(review: InsertSegmentReview): Promise<SegmentReview>;
  getReviewsByProject(projectId: number): Promise<SegmentReview[]>;
  getReviewsByLinguist(linguistId: number): Promise<SegmentReview[]>;
  getReviewsBySegment(segmentId: number): Promise<SegmentReview[]>;
  getLinguistMetrics(linguistId?: number): Promise<LinguistMetrics[]>;
  getProjectReviewMetrics(projectId: number): Promise<LinguistMetrics[]>;
}

export class DatabaseStorage implements IStorage {
  async getUser(id: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.id, id));
    return user;
  }

  async getUserByUsername(username: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.username, username));
    return user;
  }

  async createUser(insertUser: InsertUser): Promise<User> {
    const [user] = await db.insert(users).values(insertUser).returning();
    return user;
  }

  async getAllProjects(): Promise<Project[]> {
    return db.select().from(projects).orderBy(desc(projects.createdAt));
  }

  async getProject(id: number): Promise<Project | undefined> {
    const [project] = await db.select().from(projects).where(eq(projects.id, id));
    return project;
  }

  async createProject(project: InsertProject): Promise<Project> {
    const [created] = await db.insert(projects).values(project).returning();
    return created;
  }

  async updateProject(id: number, data: Partial<InsertProject>): Promise<Project | undefined> {
    const [updated] = await db.update(projects).set(data).where(eq(projects.id, id)).returning();
    return updated;
  }

  async deleteProject(id: number): Promise<void> {
    await db.delete(transcriptionSegments).where(eq(transcriptionSegments.projectId, id));
    await db.delete(projects).where(eq(projects.id, id));
  }

  async getSegmentsByProject(projectId: number): Promise<TranscriptionSegment[]> {
    return db.select().from(transcriptionSegments)
      .where(eq(transcriptionSegments.projectId, projectId))
      .orderBy(transcriptionSegments.segmentIndex);
  }

  async createSegment(segment: InsertSegment): Promise<TranscriptionSegment> {
    const [created] = await db.insert(transcriptionSegments).values(segment).returning();
    return created;
  }

  async createSegments(segments: InsertSegment[]): Promise<TranscriptionSegment[]> {
    if (segments.length === 0) return [];
    return db.insert(transcriptionSegments).values(segments).returning();
  }

  async updateSegment(id: number, editedText: string): Promise<TranscriptionSegment | undefined> {
    const [updated] = await db.update(transcriptionSegments)
      .set({ editedText })
      .where(eq(transcriptionSegments.id, id))
      .returning();
    return updated;
  }

  async deleteSegmentsByProject(projectId: number): Promise<void> {
    await db.delete(transcriptionSegments).where(eq(transcriptionSegments.projectId, projectId));
  }

  async getAllLanguageConfigs(): Promise<LanguageModelConfig[]> {
    return db.select().from(languageModelConfigs);
  }

  async getLanguageConfig(languageCode: string): Promise<LanguageModelConfig | undefined> {
    const [config] = await db.select().from(languageModelConfigs)
      .where(eq(languageModelConfigs.languageCode, languageCode));
    return config;
  }

  async createLanguageConfig(config: InsertLanguageModelConfig): Promise<LanguageModelConfig> {
    const [created] = await db.insert(languageModelConfigs).values(config).returning();
    return created;
  }

  async updateLanguageConfig(id: number, data: Partial<InsertLanguageModelConfig>): Promise<LanguageModelConfig | undefined> {
    const [updated] = await db.update(languageModelConfigs).set(data)
      .where(eq(languageModelConfigs.id, id)).returning();
    return updated;
  }

  async deleteLanguageConfig(id: number): Promise<void> {
    await db.delete(languageModelConfigs).where(eq(languageModelConfigs.id, id));
  }

  async getAllModelEndpoints(): Promise<ModelEndpoint[]> {
    return db.select().from(modelEndpoints).orderBy(desc(modelEndpoints.createdAt));
  }

  async getModelEndpoint(id: number): Promise<ModelEndpoint | undefined> {
    const [endpoint] = await db.select().from(modelEndpoints).where(eq(modelEndpoints.id, id));
    return endpoint;
  }

  async getModelEndpointByModel(modelId: string): Promise<ModelEndpoint | undefined> {
    const allEndpoints = await db.select().from(modelEndpoints);
    return allEndpoints.find((ep) => ep.isEnabled && ep.models.includes(modelId));
  }

  async createModelEndpoint(endpoint: InsertModelEndpoint): Promise<ModelEndpoint> {
    const [created] = await db.insert(modelEndpoints).values(endpoint).returning();
    return created;
  }

  async updateModelEndpoint(id: number, data: Partial<InsertModelEndpoint>): Promise<ModelEndpoint | undefined> {
    const [updated] = await db.update(modelEndpoints).set(data)
      .where(eq(modelEndpoints.id, id)).returning();
    return updated;
  }

  async deleteModelEndpoint(id: number): Promise<void> {
    await db.delete(modelEndpoints).where(eq(modelEndpoints.id, id));
  }

  async getAllLinguists(): Promise<Linguist[]> {
    return db.select().from(linguists).orderBy(linguists.name);
  }

  async getLinguist(id: number): Promise<Linguist | undefined> {
    const [linguist] = await db.select().from(linguists).where(eq(linguists.id, id));
    return linguist;
  }

  async createLinguist(linguist: InsertLinguist): Promise<Linguist> {
    const [created] = await db.insert(linguists).values(linguist).returning();
    return created;
  }

  async updateLinguist(id: number, data: Partial<InsertLinguist>): Promise<Linguist | undefined> {
    const [updated] = await db.update(linguists).set(data)
      .where(eq(linguists.id, id)).returning();
    return updated;
  }

  async deleteLinguist(id: number): Promise<void> {
    await db.delete(segmentReviews).where(eq(segmentReviews.linguistId, id));
    await db.delete(linguists).where(eq(linguists.id, id));
  }

  async createSegmentReview(review: InsertSegmentReview): Promise<SegmentReview> {
    const [created] = await db.insert(segmentReviews).values(review).returning();
    return created;
  }

  async getReviewsByProject(projectId: number): Promise<SegmentReview[]> {
    return db.select().from(segmentReviews)
      .where(eq(segmentReviews.projectId, projectId))
      .orderBy(desc(segmentReviews.createdAt));
  }

  async getReviewsByLinguist(linguistId: number): Promise<SegmentReview[]> {
    return db.select().from(segmentReviews)
      .where(eq(segmentReviews.linguistId, linguistId))
      .orderBy(desc(segmentReviews.createdAt));
  }

  async getReviewsBySegment(segmentId: number): Promise<SegmentReview[]> {
    return db.select().from(segmentReviews)
      .where(eq(segmentReviews.segmentId, segmentId))
      .orderBy(desc(segmentReviews.createdAt));
  }

  async getLinguistMetrics(linguistId?: number): Promise<LinguistMetrics[]> {
    const allLinguists = linguistId
      ? [await this.getLinguist(linguistId)].filter(Boolean) as Linguist[]
      : await this.getAllLinguists();

    const metrics: LinguistMetrics[] = [];
    for (const ling of allLinguists) {
      const reviews = await db.select().from(segmentReviews)
        .where(eq(segmentReviews.linguistId, ling.id));

      const totalReviews = reviews.length;
      const segmentsEdited = reviews.filter(r => r.wasModified).length;
      const segmentsApproved = reviews.filter(r => !r.wasModified).length;
      const totalTimeMs = reviews.reduce((sum, r) => sum + (r.durationMs || 0), 0);
      const avgTimePerSegmentMs = totalReviews > 0 ? Math.round(totalTimeMs / totalReviews) : 0;
      const projectIds = new Set(reviews.map(r => r.projectId));

      metrics.push({
        linguistId: ling.id,
        linguistName: ling.name,
        totalReviews,
        segmentsEdited,
        segmentsApproved,
        totalTimeMs,
        avgTimePerSegmentMs,
        projectsContributed: projectIds.size,
      });
    }
    return metrics;
  }

  async getProjectReviewMetrics(projectId: number): Promise<LinguistMetrics[]> {
    const reviews = await db.select().from(segmentReviews)
      .where(eq(segmentReviews.projectId, projectId));

    const byLinguist = new Map<number, SegmentReview[]>();
    for (const r of reviews) {
      if (!byLinguist.has(r.linguistId)) byLinguist.set(r.linguistId, []);
      byLinguist.get(r.linguistId)!.push(r);
    }

    const metrics: LinguistMetrics[] = [];
    const entries = Array.from(byLinguist.entries());
    for (const [lingId, lingReviews] of entries) {
      const ling = await this.getLinguist(lingId);
      if (!ling) continue;
      const totalReviews = lingReviews.length;
      const segmentsEdited = lingReviews.filter((r: SegmentReview) => r.wasModified).length;
      const segmentsApproved = lingReviews.filter((r: SegmentReview) => !r.wasModified).length;
      const totalTimeMs = lingReviews.reduce((sum: number, r: SegmentReview) => sum + (r.durationMs || 0), 0);
      metrics.push({
        linguistId: ling.id,
        linguistName: ling.name,
        totalReviews,
        segmentsEdited,
        segmentsApproved,
        totalTimeMs,
        avgTimePerSegmentMs: totalReviews > 0 ? Math.round(totalTimeMs / totalReviews) : 0,
        projectsContributed: 1,
      });
    }
    return metrics;
  }
}

export const storage = new DatabaseStorage();
