import 'dotenv/config';
import express, { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

type AllowedPillar = 'discipline' | 'health' | 'focus' | 'learning' | 'finance';

interface JournalPromptPayload {
  lang?: string;
  mood?: string;
  note?: string;
  stats?: {
    todayCompletionPct?: number;
    checkInsDone?: number;
    checkInsTotal?: number;
    tasksDone?: number;
    tasksTotal?: number;
    workoutMinutesToday?: number;
    workoutMinutesTotal?: number;
    streakDays?: number;
    waterMlToday?: number;
    waterGoalMl?: number;
    topPillar?: string;
    lowestPillar?: string;
    recentMoodNotes?: string[];
  };
}

interface JournalPromptResponse {
  insight: string;
  prompts: Array<{
    pillar: AllowedPillar;
    title: string;
    question: string;
  }>;
}

const VALID_PILLARS: ReadonlySet<AllowedPillar> = new Set([
  'discipline',
  'health',
  'focus',
  'learning',
  'finance',
]);

function clampInt(val: unknown, min: number, max: number, fallback = 0): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, Math.round(num)));
}

function cleanText(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.replace(/[\u0000-\u001F\u007F]/g, ' ').trim().slice(0, maxLen);
}

const PROMPT_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    insight: {
      type: 'string',
      description: 'A warm, concise 1-2 sentence reflection insight tailored to the user mood and recent productivity.',
    },
    prompts: {
      type: 'array',
      description: 'Exactly 3 thoughtful, open-ended daily journal reflection prompts.',
      items: {
        type: 'object',
        properties: {
          pillar: {
            type: 'string',
            enum: ['discipline', 'health', 'focus', 'learning', 'finance'],
          },
          title: {
            type: 'string',
            description: 'Short prompt title (3-6 words).',
          },
          question: {
            type: 'string',
            description: 'One thoughtful, personal reflection question (1-2 sentences).',
          },
        },
        required: ['pillar', 'title', 'question'],
      },
    },
  },
  required: ['insight', 'prompts'],
};

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '64kb' }));

  app.post('/api/journal-prompts', async (req: Request, res: Response) => {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
      res.status(503).json({
        error: 'GEMINI_API_KEY is not configured on the server.',
        code: 'MISSING_API_KEY',
      });
      return;
    }

    const body = (req.body ?? {}) as JournalPromptPayload;
    const lang = body.lang === 'bn' ? 'bn' : 'en';
    const mood = cleanText(body.mood, 40) || 'calm';
    const note = cleanText(body.note, 280);
    const stats = body.stats ?? {};

    const todayCompletionPct = clampInt(stats.todayCompletionPct, 0, 100);
    const checkInsDone = clampInt(stats.checkInsDone, 0, 4);
    const checkInsTotal = clampInt(stats.checkInsTotal, 1, 4, 4);
    const tasksDone = clampInt(stats.tasksDone, 0, 200);
    const tasksTotal = clampInt(stats.tasksTotal, 0, 200);
    const workoutMinutesToday = clampInt(stats.workoutMinutesToday, 0, 600);
    const workoutMinutesTotal = clampInt(stats.workoutMinutesTotal, 0, 10000);
    const streakDays = clampInt(stats.streakDays, 0, 3650);
    const waterMlToday = clampInt(stats.waterMlToday, 0, 20000);
    const waterGoalMl = clampInt(stats.waterGoalMl, 0, 20000);
    const topPillar = cleanText(stats.topPillar, 30);
    const lowestPillar = cleanText(stats.lowestPillar, 30);
    const recentMoodNotes = Array.isArray(stats.recentMoodNotes)
      ? stats.recentMoodNotes.slice(0, 4).map((n) => cleanText(n, 140)).filter(Boolean)
      : [];

    const languageInstruction =
      lang === 'bn'
        ? 'Respond strictly in natural, warm, encouraging Bangla (বাংলা).'
        : 'Respond strictly in natural, warm, encouraging English.';

    const systemInstruction = [
      'You are a compassionate journaling coach inside a personal daily-habit app called My Day.',
      languageInstruction,
      'Return valid JSON matching the requested schema with one brief insight and exactly 3 thoughtful reflection prompts.',
      'Ground every prompt gently in the user mood and actual productivity snapshot without shaming or lecturing.',
      'Never mention numbers robotically; weave context naturally.',
      'If the user has little activity yet (zero tasks or zero streak), warmly invite a calm fresh start instead of criticizing.',
      'Avoid medical, diagnostic, or financial advice.',
    ].join(' ');

    const userContext = [
      `Selected mood: ${mood}`,
      note ? `User context note: ${note}` : null,
      `Today completion rate: ${todayCompletionPct}%`,
      `Check-ins completed today: ${checkInsDone}/${checkInsTotal}`,
      `Tasks completed today: ${tasksDone}/${tasksTotal}`,
      `Workout minutes today: ${workoutMinutesToday} (total logged: ${workoutMinutesTotal})`,
      `Current habit streak: ${streakDays} days`,
      waterGoalMl > 0 ? `Water intake today: ${waterMlToday} ml / ${waterGoalMl} ml goal` : null,
      topPillar ? `Strongest growth pillar: ${topPillar}` : null,
      lowestPillar ? `Lowest/neglected growth pillar: ${lowestPillar}` : null,
      recentMoodNotes.length > 0 ? `Recent check-in notes: ${recentMoodNotes.join(' | ')}` : null,
      'Generate 1 short insight and 3 distinct prompts covering varied relevant pillars (discipline, health, focus, learning, or finance).',
    ]
      .filter(Boolean)
      .join('\n');

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: userContext,
        system_instruction: systemInstruction,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: PROMPT_RESPONSE_SCHEMA,
        },
      });

      const rawText = interaction.output_text;
      if (!rawText) {
        res.status(502).json({ error: 'The AI service returned an empty response.' });
        return;
      }

      const parsed = JSON.parse(rawText) as Partial<JournalPromptResponse>;
      const insight = cleanText(parsed.insight, 420);
      const prompts = Array.isArray(parsed.prompts)
        ? parsed.prompts
            .slice(0, 4)
            .map((p) => {
              const pillar = VALID_PILLARS.has(p?.pillar as AllowedPillar)
                ? (p.pillar as AllowedPillar)
                : 'discipline';
              return {
                pillar,
                title: cleanText(p?.title, 100),
                question: cleanText(p?.question, 360),
              };
            })
            .filter((p) => p.title && p.question)
        : [];

      if (!insight || prompts.length === 0) {
        res.status(502).json({ error: 'Received an unexpected format from the AI service.' });
        return;
      }

      res.json({ insight, prompts });
    } catch (err: unknown) {
      const statusCandidate =
        typeof err === 'object' && err !== null && 'status' in err
          ? Number((err as { status?: unknown }).status)
          : 0;
      const safeStatus =
        statusCandidate === 400 ||
        statusCandidate === 401 ||
        statusCandidate === 403 ||
        statusCandidate === 404 ||
        statusCandidate === 429
          ? statusCandidate
          : 500;
      const message =
        safeStatus === 429
          ? 'Too many requests right now. Please wait a moment and try again.'
          : safeStatus === 401 || safeStatus === 403
            ? 'The AI service rejected the server API credentials.'
            : 'Failed to generate reflection prompts. Please try again.';
      console.error('[/api/journal-prompts] error:', err instanceof Error ? err.message : String(err));
      res.status(safeStatus).json({ error: message });
    }
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.use((req: Request, res: Response, next) => {
        if (req.path.startsWith('/api/')) {
          next();
          return;
        }
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`My Day server running at http://0.0.0.0:${PORT}`);
  });
}

void startServer();
