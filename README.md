# LinguaFlow

A workbench for linguists. LinguaFlow turns audio, video or text into short
segments that a person can check and correct, then exports the result as JSON.

![The Reviews page, showing three linguists with their review counts and time spent](docs/reviews.png)

_Shown with the sample data that loads on first run. The people are made up._

## What it does

1. **Takes in a source.** Upload audio or video (up to 100 MB), or paste text.
2. **Transcribes it.** Speech becomes text using OpenAI's `gpt-4o-mini-transcribe`.
3. **Detects the language.** If you've set a default model for that language and
   turned on auto-detect, the app switches to it.
4. **Splits it into segments.** An LLM breaks the text into paragraphs, sentences
   or speaker turns, and labels speakers where it can.
5. **Puts a person in charge.** A linguist edits each segment. The original is
   always kept beside the edit.
6. **Exports JSON.** Each segment has its original and edited text, along with who
   reviewed the project. The pairs can be used as fine-tuning data.

The Reviews page shows how many segments each linguist has reviewed and edited,
and how long they spent.

## See the workflow animated

[![Animated walkthrough of the LinguaFlow workflow](docs/preview.png)](https://mmorrisj.github.io/Lingua-Flow/)

**[Open the animated walkthrough](https://mmorrisj.github.io/Lingua-Flow/)**, or open
`docs/index.html` straight from a clone. It follows one piece of content through
the steps above and names the problem each one solves. It needs no server and no
build step. The sample sentences, model names and linguists in it are made up.

To change it, edit `docs/workflow.js`; the stage text and sample content are at the top.
Add `?static` to the URL to see the reduced-motion version.

## Current limits

- **It doesn't translate automatically.** A linguist can type a translation as the
  edited text, as the sample projects do.
- **Transcription always uses OpenAI,** or whichever service
  `AI_INTEGRATIONS_OPENAI_BASE_URL` points to. The model you choose handles
  language detection and segmenting.
- **There's no login.** Anyone who can reach the app can read and change everything,
  so run it locally or on a private network.
- **New transcripts have no timestamps.** The export has fields for them, but only
  the sample data fills them in.

## Run it locally

You need Node.js, PostgreSQL and an OpenAI API key. Anything other than WAV or MP3
also needs [ffmpeg](https://ffmpeg.org).

Install the dependencies:

```bash
npm install
```

Set these in your shell. The app doesn't read a `.env` file.

```bash
export DATABASE_URL="postgresql://USER:PASSWORD@localhost:5432/linguaflow"
export AI_INTEGRATIONS_OPENAI_API_KEY="your-key"
```

Create the tables, then start the app:

```bash
npm run db:push
```

```bash
npm run dev
```

Open <http://localhost:5000>. On first run, it adds three sample projects.

| Variable | Needed | Purpose |
|---|---|---|
| `DATABASE_URL` | Yes | PostgreSQL connection |
| `AI_INTEGRATIONS_OPENAI_API_KEY` | Yes | Key for transcription and the built-in models |
| `AI_INTEGRATIONS_OPENAI_BASE_URL` | No | Use a different OpenAI-compatible service |
| `PORT` | No | Defaults to `5000` |

For production, run `npm run build` and then `npm start`.

## Use your own models

On the Configuration page, add any endpoint that speaks the OpenAI API, such as
Ollama, vLLM or Hugging Face. If it needs a key, enter the **name** of the
environment variable that holds it. The key itself is never stored in the database.

You can also set a default model for each language there.

## How it's built

| Part | Built with |
|---|---|
| Interface | React, Vite, Tailwind CSS, shadcn/ui |
| Server | Express, TypeScript |
| Database | PostgreSQL with Drizzle ORM |
| AI | OpenAI SDK, pointed at any compatible endpoint |

Where to look:

- `server/routes.ts`: the API and the processing steps
- `shared/schema.ts`: database tables and the export format
- `client/src/pages/`: Workspace, Projects, Reviews and Configuration
- `server/replit_integrations/`: starter code from Replit. Only its audio
  conversion is used.

## License

[MIT](LICENSE)
