/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, type FormEvent } from 'react';
import { AlertCircle, Check, Copy, Loader2, RotateCcw } from 'lucide-react';

interface InterviewQuestion {
  question: string;
  tip: string;
}

const EXAMPLE_ROLES = [
  'Atendimento ao cliente',
  'Pessoa desenvolvedora júnior',
  'Auxiliar administrativo',
  'Analista de marketing',
];

export default function App() {
  const [role, setRole] = useState('');
  const [submittedRole, setSubmittedRole] = useState('');
  const [questions, setQuestions] = useState<InterviewQuestion[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedIndex, setCopiedIndex] = useState<number | 'all' | null>(null);

  async function fetchQuestions(targetRole: string) {
    const cleanRole = targetRole.trim();
    if (!cleanRole) {
      setError('Digite qual é a vaga antes de gerar as perguntas.');
      return;
    }

    setIsLoading(true);
    setError(null);
    setCopiedIndex(null);

    try {
      const response = await fetch('/api/questions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role: cleanRole }),
      });

      const data = (await response.json()) as {
        questions?: InterviewQuestion[];
        error?: string;
      };

      if (!response.ok) {
        throw new Error(data.error || 'Não foi possível gerar as perguntas agora.');
      }

      if (!Array.isArray(data.questions) || data.questions.length === 0) {
        throw new Error('Nenhuma pergunta foi retornada. Tente novamente.');
      }

      setSubmittedRole(cleanRole);
      setQuestions(data.questions);
    } catch (err: unknown) {
      const message =
        err instanceof Error && err.message
          ? err.message
          : 'Erro de conexão ao gerar perguntas. Tente novamente.';
      setError(message);
    } finally {
      setIsLoading(false);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void fetchQuestions(role);
  }

  function handleExampleClick(exampleRole: string) {
    setRole(exampleRole);
    void fetchQuestions(exampleRole);
  }

  function handleReset() {
    setRole('');
    setSubmittedRole('');
    setQuestions([]);
    setError(null);
    setCopiedIndex(null);
  }

  async function handleCopyItem(index: number, item: InterviewQuestion) {
    const content = `${index + 1}. ${item.question}\nDica de resposta: ${item.tip}`;
    try {
      await navigator.clipboard.writeText(content);
      setCopiedIndex(index);
      window.setTimeout(() => {
        setCopiedIndex((prev) => (prev === index ? null : prev));
      }, 2000);
    } catch {
      // Ignora erro caso a área de transferência não esteja disponível
    }
  }

  async function handleCopyAll() {
    if (questions.length === 0) return;
    const content = [
      `Treino de Entrevista — ${submittedRole}`,
      '',
      ...questions.map(
        (item, index) => `${index + 1}. ${item.question}\nDica de resposta: ${item.tip}`
      ),
    ].join('\n\n');

    try {
      await navigator.clipboard.writeText(content);
      setCopiedIndex('all');
      window.setTimeout(() => {
        setCopiedIndex((prev) => (prev === 'all' ? null : prev));
      }, 2000);
    } catch {
      // Ignora erro caso a área de transferência não esteja disponível
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      <main className="flex-1 w-full max-w-4xl mx-auto px-4 sm:px-8 py-10 sm:py-16">
        <header className="mb-8 sm:mb-10">
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-950 text-balance">
            Treino de Entrevista
          </h1>
          <p className="mt-3 text-base sm:text-lg text-slate-600 max-w-2xl leading-relaxed">
            Informe a vaga desejada para receber as 5 perguntas mais prováveis da entrevista e
            dicas curtas para montar boas respostas.
          </p>
        </header>

        <section aria-label="Formulário da vaga" className="bg-white border border-slate-200 rounded-xl p-5 sm:p-7 shadow-xs">
          <form onSubmit={handleSubmit} noValidate>
            <label
              htmlFor="vaga-input"
              className="block text-sm font-semibold text-slate-800 mb-2"
            >
              Qual é a vaga?
            </label>

            <div className="flex flex-col sm:flex-row gap-3">
              <input
                id="vaga-input"
                type="text"
                value={role}
                onChange={(e) => setRole(e.target.value)}
                placeholder="Ex.: Atendimento ao cliente, Pessoa desenvolvedora, Vendas"
                maxLength={160}
                disabled={isLoading}
                className="flex-1 min-h-11 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-base text-slate-900 placeholder:text-slate-400 transition-colors focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 disabled:bg-slate-50 disabled:text-slate-500"
              />
              <button
                type="submit"
                disabled={isLoading}
                className="inline-flex items-center justify-center gap-2 min-h-11 rounded-lg bg-blue-600 px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>Gerando perguntas...</span>
                  </>
                ) : (
                  <span>Gerar perguntas</span>
                )}
              </button>
            </div>
          </form>

          <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs sm:text-sm text-slate-500">
            <span>Sugestões:</span>
            {EXAMPLE_ROLES.map((example, idx) => (
              <span key={example} className="inline-flex items-center gap-3">
                <button
                  type="button"
                  disabled={isLoading}
                  onClick={() => handleExampleClick(example)}
                  className="text-blue-600 hover:text-blue-800 hover:underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded-sm transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 cursor-pointer"
                >
                  {example}
                </button>
                {idx < EXAMPLE_ROLES.length - 1 && (
                  <span aria-hidden="true" className="text-slate-300">
                    ·
                  </span>
                )}
              </span>
            ))}
          </div>
        </section>

        {error && (
          <div
            role="alert"
            className="mt-6 flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-900"
          >
            <AlertCircle className="h-5 w-5 text-red-600 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="flex-1">
              <p className="font-medium">{error}</p>
            </div>
          </div>
        )}

        {isLoading && (
          <section aria-label="Carregando perguntas" className="mt-10 space-y-4">
            <div className="flex items-center justify-between">
              <div className="h-6 w-64 rounded-md bg-slate-200 animate-pulse" />
            </div>
            {[1, 2, 3, 4, 5].map((item) => (
              <div
                key={item}
                className="rounded-xl border border-slate-200 bg-white p-6 sm:p-7 space-y-4"
              >
                <div className="h-5 w-4/5 rounded-md bg-slate-200 animate-pulse" />
                <div className="border-t border-slate-100 pt-4 space-y-2">
                  <div className="h-4 w-28 rounded-md bg-blue-100 animate-pulse" />
                  <div className="h-4 w-full rounded-md bg-slate-100 animate-pulse" />
                  <div className="h-4 w-5/6 rounded-md bg-slate-100 animate-pulse" />
                </div>
              </div>
            ))}
          </section>
        )}

        {!isLoading && questions.length > 0 && (
          <section aria-label="Perguntas geradas" className="mt-10">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-5">
              <div>
                <h2 className="text-xl sm:text-2xl font-bold text-slate-950">
                  5 perguntas mais prováveis
                </h2>
                <p className="text-sm text-slate-600 mt-0.5">
                  Vaga selecionada: <span className="font-medium text-slate-900">{submittedRole}</span>
                </p>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => void handleCopyAll()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs sm:text-sm font-medium text-slate-700 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {copiedIndex === 'all' ? (
                    <>
                      <Check className="h-4 w-4 text-blue-600" aria-hidden="true" />
                      <span>Tudo copiado</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-4 w-4 text-slate-500" aria-hidden="true" />
                      <span>Copiar tudo</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleReset}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs sm:text-sm font-medium text-slate-700 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <RotateCcw className="h-4 w-4 text-slate-500" aria-hidden="true" />
                  <span>Limpar</span>
                </button>
              </div>
            </div>

            <ol className="space-y-4">
              {questions.map((item, index) => (
                <li
                  key={`${index}-${item.question.slice(0, 24)}`}
                  className="rounded-xl border border-slate-200 bg-white p-5 sm:p-7 transition-colors hover:border-blue-200"
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex items-baseline gap-3">
                      <span className="text-lg sm:text-xl font-bold text-blue-600 tabular-nums shrink-0">
                        {index + 1}.
                      </span>
                      <h3 className="text-base sm:text-lg font-semibold text-slate-950 leading-snug">
                        {item.question}
                      </h3>
                    </div>

                    <button
                      type="button"
                      onClick={() => void handleCopyItem(index, item)}
                      aria-label={`Copiar pergunta ${index + 1}`}
                      className="inline-flex items-center justify-center rounded-md p-2 text-slate-400 hover:bg-blue-50 hover:text-blue-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 transition-colors shrink-0 cursor-pointer"
                    >
                      {copiedIndex === index ? (
                        <Check className="h-4 w-4 text-blue-600" aria-hidden="true" />
                      ) : (
                        <Copy className="h-4 w-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>

                  <div className="mt-4 border-t border-slate-100 pt-4">
                    <p className="text-sm font-semibold text-blue-700 mb-1.5">
                      Dica de resposta
                    </p>
                    <p className="text-sm sm:text-[15px] leading-relaxed text-slate-700">
                      {item.tip}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </section>
        )}

        {!isLoading && questions.length === 0 && !error && (
          <section
            aria-label="Como funciona"
            className="mt-12 border-t border-slate-200 pt-8 grid grid-cols-1 sm:grid-cols-3 gap-6 sm:gap-8"
          >
            <div>
              <p className="text-sm font-bold text-blue-600 tabular-nums">01.</p>
              <h2 className="mt-1 text-base font-semibold text-slate-900">Escolha a vaga</h2>
              <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
                Escreva o cargo ou a área que você vai disputar na entrevista.
              </p>
            </div>
            <div>
              <p className="text-sm font-bold text-blue-600 tabular-nums">02.</p>
              <h2 className="mt-1 text-base font-semibold text-slate-900">Leia as 5 perguntas</h2>
              <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
                Veja as questões com maior chance de aparecer na conversa com a empresa.
              </p>
            </div>
            <div>
              <p className="text-sm font-bold text-blue-600 tabular-nums">03.</p>
              <h2 className="mt-1 text-base font-semibold text-slate-900">Treine com a dica</h2>
              <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
                Use a dica de resposta de duas frases para organizar sua fala em voz alta.
              </p>
            </div>
          </section>
        )}
      </main>

      <footer className="border-t border-slate-200 bg-white/60 py-5 px-4 sm:px-8">
        <div className="max-w-4xl mx-auto text-xs sm:text-sm text-slate-500 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <span>Treino de Entrevista</span>
          <span>Pratique suas respostas em voz alta antes da conversa real.</span>
        </div>
      </footer>
    </div>
  );
}
