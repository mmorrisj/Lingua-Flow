# LinguaFlow

A translation workbench for linguists. Audio, video and text go in; AI transcribes,
detects the language and segments the content; linguists review every segment; the
result is exported as a JSON artifact that credits the people who corrected it.

## See how it works

[![Animated walkthrough of the LinguaFlow workflow](docs/preview.png)](https://mmorrisj.github.io/Lingua-Flow/)

**[Open the animated walkthrough](https://mmorrisj.github.io/Lingua-Flow/)** (needs GitHub
Pages enabled for the `docs/` folder), or open `docs/index.html` straight from a clone.
It needs no server and no build step.

The walkthrough follows one piece of content through the five stages:

| Stage | Problem | What LinguaFlow does |
| --- | --- | --- |
| 1. Input | Source material arrives as audio, video and text | One workbench accepts all three |
| 2. Transcribe & detect | Nobody should have to label the language first | Speech is transcribed and the language identified with a confidence score |
| 3. Route | No single model is best at every language | Each language routes to its configured default: OpenAI, Hugging Face, a local model or any OpenAI-compatible endpoint |
| 4. Segment & review | Machine output can't be trusted as-is | Text is split into segments and speaker turns; linguists approve or correct each one, with time and edits recorded |
| 5. Export | Corrections usually vanish into a final document | A JSON artifact with contributor credit, ready for publication or model fine-tuning |

The sample sentences, model names and linguists in the animation are illustrative.

## Running the app

Requires Node, a PostgreSQL database (`DATABASE_URL`) and an OpenAI-compatible API key.

```bash
npm install
```

```bash
npm run db:push
```

```bash
npm run dev
```

The app serves on port 5000. See [`replit.md`](replit.md) for the architecture, database
tables and API endpoints.

## Editing the walkthrough

- `docs/index.html`: page shell, captions and controls
- `docs/workflow.js`: the scene and timeline; stage text and sample content are at the top
- `docs/vendor/three.min.js`: three.js r159 (MIT), vendored so the page works offline

Add `?static` to the URL to see the reduced-motion version, or `?lang=es&t=22&paused` to
freeze on a particular moment.
