# LinguaFlow - Translation Workbench

## Overview
A multi-modal translation workbench for linguists that processes audio, video, and text content through AI-powered transcription and language detection pipelines.

## Architecture
- **Frontend**: React + Vite + TailwindCSS + Shadcn UI + Wouter routing + TanStack Query
- **Backend**: Express.js + Drizzle ORM + PostgreSQL
- **AI**: OpenAI via Replit AI Integrations (gpt-4o-mini-transcribe for audio, gpt-5.2 for text processing)

## Key Features
- Multi-modal input: audio, video, text uploads
- Automatic language detection with AI
- AI-powered transcription and text segmentation
- Editable transcription segments for linguist review
- JSON artifact export (for publication and model fine-tuning)
- Model selector with auto-detect based on language config
- Configuration page for language-to-model defaults

## Database Tables
- `projects` - Translation projects with source type, detected language, model used
- `transcription_segments` - Individual text segments with original/edited text, timestamps, speaker labels
- `language_model_configs` - Default model mappings per language with auto-detect toggle

## API Endpoints
- `GET /api/projects` - List all projects
- `GET /api/projects/:id` - Get project details
- `GET /api/projects/:id/segments` - Get transcription segments
- `POST /api/projects/process` - Upload and process media files (multipart)
- `POST /api/projects/process-text` - Process text input
- `PATCH /api/segments/:id` - Edit a segment's text
- `GET /api/projects/:id/export` - Export JSON artifact
- `GET/POST/PATCH/DELETE /api/language-configs` - Language model config CRUD
- `DELETE /api/projects/:id` - Delete a project

## File Structure
- `client/src/pages/workspace.tsx` - Main workspace with upload, transcription editor
- `client/src/pages/projects.tsx` - Project list view
- `client/src/pages/config.tsx` - Language model configuration
- `client/src/components/app-sidebar.tsx` - Navigation sidebar
- `server/routes.ts` - All API routes
- `server/storage.ts` - Database storage layer
- `server/seed.ts` - Seed data with multilingual examples
- `shared/schema.ts` - Drizzle schema and shared types

## Running
- `npm run dev` starts Express + Vite dev server on port 5000
- `npm run db:push` pushes schema changes to database
