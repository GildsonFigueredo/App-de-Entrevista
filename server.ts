import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

interface InterviewQuestion {
  question: string;
  tip: string;
}

interface QuestionsPayload {
  questions?: InterviewQuestion[];
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('MISSING_API_KEY');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function isTransientError(err: unknown): boolean {
  const message = err instanceof Error ? err.message : String(err);
  return (
    message.includes('503') ||
    message.includes('UNAVAILABLE') ||
    message.includes('500') ||
    message.includes('INTERNAL')
  );
}

async function withRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err: unknown) {
      lastError = err;
      if (attempt < maxRetries && isTransientError(err)) {
        const delayMs = 800 * Math.pow(2, attempt);
        await new Promise((resolve) => setTimeout(resolve, delayMs));
        continue;
      }
      throw err;
    }
  }
  throw lastError;
}

async function callModel(
  ai: GoogleGenAI,
  model: 'gemini-4-hydrogen' | 'gemini-3.1-flash-lite',
  role: string
) {
  return ai.models.generateContent({
    model,
    contents: `Vaga informada: "${role}". Gere as 5 perguntas mais prováveis para uma entrevista dessa vaga e uma dica de resposta curta de duas frases para cada uma.`,
    config: {
      ...(model === 'gemini-4-hydrogen'
        ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
        : {}),
      systemInstruction: [
        'Você é especialista em entrevistas de emprego no Brasil.',
        'Sua tarefa é gerar exatamente 5 perguntas muito prováveis em uma entrevista para a vaga informada.',
        'Para cada pergunta, escreva uma "Dica de resposta" curta com exatamente duas frases claras e práticas.',
        'Use sempre português do Brasil simples, direto e neutro de gênero.',
        'Evite palavras flexionadas por gênero como "candidato", "candidata", "preparado", "preparada", "desenvolvedor", "desenvolvedora", "vendedor" ou "vendedora". Prefira termos neutros como "você", "a pessoa", "quem se candidata", "sua experiência" e "profissional".',
        'Não numere as perguntas dentro do texto da pergunta; a interface fará a numeração.',
      ].join(' '),
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          questions: {
            type: Type.ARRAY,
            description: 'Lista com exatamente 5 perguntas prováveis de entrevista e suas respectivas dicas de resposta.',
            items: {
              type: Type.OBJECT,
              properties: {
                question: {
                  type: Type.STRING,
                  description: 'Pergunta de entrevista em linguagem simples e neutra de gênero, sem numeração no início.',
                },
                tip: {
                  type: Type.STRING,
                  description: 'Dica de resposta curta com exatamente duas frases em linguagem simples e neutra de gênero.',
                },
              },
              required: ['question', 'tip'],
            },
          },
        },
        required: ['questions'],
      },
    },
  });
}

async function generateInterviewQuestions(role: string): Promise<InterviewQuestion[]> {
  const ai = getGeminiClient();

  let response;
  try {
    response = await withRetry(() => callModel(ai, 'gemini-4-hydrogen', role), 1);
  } catch (err: unknown) {
    if (isTransientError(err)) {
      response = await withRetry(() => callModel(ai, 'gemini-3.1-flash-lite', role), 1);
    } else {
      throw err;
    }
  }

  const rawText = (response.text ?? '').trim();
  if (!rawText) {
    throw new Error('EMPTY_RESPONSE');
  }

  const parsed = JSON.parse(rawText) as QuestionsPayload;
  if (!Array.isArray(parsed.questions) || parsed.questions.length === 0) {
    throw new Error('INVALID_RESPONSE');
  }

  const normalized = parsed.questions
    .filter(
      (item): item is InterviewQuestion =>
        Boolean(item) &&
        typeof item.question === 'string' &&
        item.question.trim().length > 0 &&
        typeof item.tip === 'string' &&
        item.tip.trim().length > 0
    )
    .slice(0, 5)
    .map((item) => ({
      question: item.question.trim().replace(/^\d+[\.\)\-]\s*/, ''),
      tip: item.tip.trim(),
    }));

  if (normalized.length === 0) {
    throw new Error('INVALID_RESPONSE');
  }

  return normalized;
}

async function startServer() {
  const app = express();
  app.use(express.json());

  app.post('/api/questions', async (req: Request, res: Response) => {
    const body = req.body as { role?: unknown } | undefined;
    const role = typeof body?.role === 'string' ? body.role.trim() : '';

    if (!role) {
      res.status(400).json({ error: 'Digite qual é a vaga antes de gerar as perguntas.' });
      return;
    }

    if (role.length > 160) {
      res.status(400).json({ error: 'O nome da vaga está muito longo. Use até 160 caracteres.' });
      return;
    }

    try {
      const questions = await generateInterviewQuestions(role);
      res.json({ role, questions });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);

      if (message === 'MISSING_API_KEY') {
        res.status(500).json({
          error: 'Chave da API Gemini não configurada. Verifique a chave em Settings > Secrets.',
        });
        return;
      }

      if (
        message.includes('API_KEY_INVALID') ||
        message.includes('PERMISSION_DENIED') ||
        message.includes('403')
      ) {
        res.status(403).json({
          error: 'A chave da API Gemini não tem permissão ou é inválida. Confira em Settings > Secrets.',
        });
        return;
      }

      if (message.includes('RESOURCE_EXHAUSTED') || message.includes('429')) {
        res.status(429).json({
          error: 'Limite de uso da API atingido no momento. Aguarde um instante e tente novamente.',
        });
        return;
      }

      if (message.includes('503') || message.includes('UNAVAILABLE')) {
        res.status(503).json({
          error: 'O serviço do Gemini está com alta demanda agora. Tente novamente em alguns segundos.',
        });
        return;
      }

      console.error('Erro ao gerar perguntas com Gemini:', err);
      res.status(502).json({
        error: 'Não foi possível gerar as perguntas agora. Tente novamente em instantes.',
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Servidor Treino de Entrevista rodando na porta ${PORT}`);
  });
}

startServer().catch((error) => {
  console.error('Falha ao iniciar o servidor:', error);
  process.exit(1);
});
