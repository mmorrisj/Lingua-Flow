import { db } from "./db";
import { languageModelConfigs, projects, transcriptionSegments } from "@shared/schema";
import { eq } from "drizzle-orm";

export async function seedDatabase() {
  try {
    const existingConfigs = await db.select().from(languageModelConfigs);
    if (existingConfigs.length > 0) return;

    await db.insert(languageModelConfigs).values([
      { languageCode: "en", languageName: "English", defaultModel: "gpt-5.2", isAutoDetect: true },
      { languageCode: "es", languageName: "Spanish", defaultModel: "gpt-5.2", isAutoDetect: true },
      { languageCode: "fr", languageName: "French", defaultModel: "gpt-5.1", isAutoDetect: true },
      { languageCode: "de", languageName: "German", defaultModel: "gpt-5.1", isAutoDetect: false },
      { languageCode: "zh", languageName: "Chinese", defaultModel: "gpt-5.2", isAutoDetect: true },
      { languageCode: "ja", languageName: "Japanese", defaultModel: "gpt-5.2", isAutoDetect: true },
      { languageCode: "ar", languageName: "Arabic", defaultModel: "gpt-5.1", isAutoDetect: false },
    ]);

    const existingProjects = await db.select().from(projects);
    if (existingProjects.length > 0) return;

    const [p1] = await db.insert(projects).values({
      name: "UN Speech - Climate Summit",
      sourceType: "audio",
      detectedLanguage: "fr",
      status: "completed",
      modelUsed: "gpt-5.1",
    }).returning();

    await db.insert(transcriptionSegments).values([
      {
        projectId: p1.id,
        segmentIndex: 0,
        startTime: "00:00",
        endTime: "00:15",
        originalText: "Mesdames et messieurs, nous sommes ici aujourd'hui pour discuter de l'avenir de notre planète.",
        editedText: "Ladies and gentlemen, we are here today to discuss the future of our planet.",
        speaker: "Speaker 1",
        confidence: "0.95",
      },
      {
        projectId: p1.id,
        segmentIndex: 1,
        startTime: "00:15",
        endTime: "00:32",
        originalText: "Le changement climatique n'est plus une menace future, c'est une réalité présente qui affecte chaque nation.",
        editedText: "Climate change is no longer a future threat, it is a present reality affecting every nation.",
        speaker: "Speaker 1",
        confidence: "0.92",
      },
      {
        projectId: p1.id,
        segmentIndex: 2,
        startTime: "00:32",
        endTime: "00:48",
        originalText: "Nous devons agir maintenant, avec détermination et solidarité internationale.",
        editedText: "We must act now, with determination and international solidarity.",
        speaker: "Speaker 1",
        confidence: "0.97",
      },
    ]);

    const [p2] = await db.insert(projects).values({
      name: "Tokyo Press Conference",
      sourceType: "video",
      detectedLanguage: "ja",
      status: "completed",
      modelUsed: "gpt-5.2",
    }).returning();

    await db.insert(transcriptionSegments).values([
      {
        projectId: p2.id,
        segmentIndex: 0,
        startTime: "00:00",
        endTime: "00:12",
        originalText: "本日は、新しい技術革新についてお話しさせていただきます。",
        editedText: "Today, I would like to talk about new technological innovations.",
        speaker: "Presenter",
        confidence: "0.91",
      },
      {
        projectId: p2.id,
        segmentIndex: 1,
        startTime: "00:12",
        endTime: "00:25",
        originalText: "人工知能の発展は、私たちの社会に大きな変化をもたらしています。",
        editedText: "The development of artificial intelligence is bringing major changes to our society.",
        speaker: "Presenter",
        confidence: "0.89",
      },
    ]);

    const [p3] = await db.insert(projects).values({
      name: "Madrid Interview Transcript",
      sourceType: "text",
      detectedLanguage: "es",
      status: "completed",
      modelUsed: "gpt-5.2",
    }).returning();

    await db.insert(transcriptionSegments).values([
      {
        projectId: p3.id,
        segmentIndex: 0,
        originalText: "La situación económica actual requiere una respuesta coordinada de todos los sectores de la sociedad.",
        editedText: "The current economic situation requires a coordinated response from all sectors of society.",
        speaker: "Interviewer",
        confidence: "0.94",
      },
      {
        projectId: p3.id,
        segmentIndex: 1,
        originalText: "Estamos trabajando en nuevas políticas que promuevan el crecimiento sostenible y la inclusión social.",
        editedText: "We are working on new policies that promote sustainable growth and social inclusion.",
        speaker: "Minister",
        confidence: "0.93",
      },
    ]);

    console.log("Database seeded successfully");
  } catch (error) {
    console.error("Error seeding database:", error);
  }
}
