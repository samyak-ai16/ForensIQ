import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { AlertCircle, Bot, RefreshCw, Send, Sparkles } from 'lucide-react';
import { Link } from 'react-router-dom';
import { askCaseApi, summarizeCaseApi } from '@/api/ai';
import { extractApiError } from '@/api/client';
import type { SourceCitationOut } from '@/types/api';

interface ChatTurn {
  id: number;
  role: 'user' | 'assistant';
  text: string;
  sources?: SourceCitationOut[];
}

interface AiAssistantTabProps {
  caseId: string;
  onJumpToNotes: () => void;
}

export function AiAssistantTab({ caseId, onJumpToNotes }: AiAssistantTabProps) {
  const [question, setQuestion] = useState('');
  const [lastFailedQuestion, setLastFailedQuestion] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatTurn[]>([]);
  const [summaryText, setSummaryText] = useState<string | null>(null);

  const askMutation = useMutation({
    mutationFn: (q: string) => askCaseApi(caseId, { question: q }),
    onSuccess: (res) => {
      setErrorMessage(null);
      setLastFailedQuestion(null);
      setMessages((prev) => [
        ...prev,
        {
          id: Date.now(),
          role: 'assistant',
          text: res.answer,
          sources: res.sources,
        },
      ]);
    },
    onError: (err, variables) => {
      setErrorMessage(extractApiError(err, 'AI query failed'));
      setLastFailedQuestion(variables);
    },
  });

  const summaryMutation = useMutation({
    mutationFn: () => summarizeCaseApi(caseId),
    onSuccess: (res) => {
      setErrorMessage(null);
      setSummaryText(res.summary);
    },
    onError: (err) => {
      setErrorMessage(extractApiError(err, 'Case summarization failed'));
    },
  });

  const submitQuestion = (q: string) => {
    const trimmed = q.trim();
    if (!trimmed) return;
    setMessages((prev) => [...prev, { id: Date.now(), role: 'user', text: trimmed }]);
    setQuestion('');
    setErrorMessage(null);
    askMutation.mutate(trimmed);
  };

  return (
    <div className="space-y-6">
      {/* Header & Disclaimer */}
      <div className="bg-surface-container border border-ai/40 rounded-lg p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-lg bg-ai-container border border-ai/40 flex items-center justify-center text-ai shrink-0">
            <Sparkles className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-title-md text-on-surface">ForensIQ Case RAG Assistant</h2>
            <p className="text-body-sm text-on-surface-muted mt-0.5">
              Case-isolated retrieval across uploaded evidence text and investigator notes.{' '}
              <span className="text-on-ai-container font-medium">
                AI assists; hashes decide authenticity.
              </span>
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => summaryMutation.mutate()}
          disabled={summaryMutation.isPending}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-md bg-ai-button text-on-ai-button text-label-lg hover:opacity-90 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ai"
        >
          <Bot className="w-4 h-4" />
          <span>{summaryMutation.isPending ? 'Summarizing...' : 'Summarize Case'}</span>
        </button>
      </div>

      {summaryText && (
        <section className="bg-surface-container border border-ai/30 rounded-lg p-5 space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-label-lg text-on-ai-container uppercase">AI Case Summary</h3>
            <span className="font-mono text-mono-sm text-on-surface-muted">
              AI assists; hashes decide authenticity.
            </span>
          </div>
          <p className="text-body-md text-on-surface whitespace-pre-wrap">{summaryText}</p>
        </section>
      )}

      {/* Chat Transcript */}
      <div className="bg-surface-container border border-outline-variant rounded-lg p-5 space-y-4 min-h-[300px] flex flex-col justify-between">
        <div className="space-y-4">
          {messages.length === 0 ? (
            <p className="text-body-sm text-on-surface-muted text-center py-10">
              Ask a forensic question about this case (for example: &ldquo;Which IP addresses or
              usernames appear in the uploaded logs?&rdquo;).
            </p>
          ) : (
            messages.map((msg) => (
              <div
                key={msg.id}
                className={`p-4 rounded-lg border ${
                  msg.role === 'user'
                    ? 'bg-surface-container-high border-outline ml-8'
                    : 'bg-surface-container-low border-ai/30 mr-8'
                }`}
              >
                <div className="text-label-sm uppercase text-on-surface-muted mb-1">
                  {msg.role === 'user' ? 'Investigator' : 'ForensIQ AI'}
                </div>
                <p className="text-body-md text-on-surface whitespace-pre-wrap">{msg.text}</p>

                {msg.sources && msg.sources.length > 0 && (
                  <div className="mt-3 pt-3 border-t border-outline-variant space-y-2">
                    <div className="text-label-sm uppercase text-on-ai-container">
                      Grounded Sources ({msg.sources.length})
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {msg.sources.map((src, idx) =>
                        src.source_type === 'evidence' ? (
                          <Link
                            key={`${src.source_id}-${idx}`}
                            to={`/evidence/${src.source_id}`}
                            title={src.snippet}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-ai-container border border-ai/40 text-label-sm text-on-ai-container hover:border-ai"
                          >
                            <span className="font-mono">
                              evidence:{src.source_id.slice(0, 8)}
                            </span>
                          </Link>
                        ) : (
                          <button
                            key={`${src.source_id}-${idx}`}
                            type="button"
                            onClick={onJumpToNotes}
                            title={src.snippet}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-ai-container border border-ai/40 text-label-sm text-on-ai-container hover:border-ai"
                          >
                            <span className="font-mono">note:{src.source_id.slice(0, 8)}</span>
                          </button>
                        ),
                      )}
                    </div>
                  </div>
                )}
              </div>
            ))
          )}

          {askMutation.isPending && (
            <div className="p-4 rounded-lg bg-surface-container-low border border-ai/30 mr-8 animate-pulse">
              <p className="text-body-sm text-on-ai-container">
                Retrieving case-scoped chunks and synthesizing grounded response...
              </p>
            </div>
          )}

          {errorMessage && (
            <div
              role="alert"
              className="p-3.5 rounded-md bg-danger-container border border-danger/40 text-on-danger-container flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-2 text-body-sm">
                <AlertCircle className="w-4 h-4 text-danger shrink-0" />
                <span>{errorMessage}</span>
              </div>
              {lastFailedQuestion && (
                <button
                  type="button"
                  onClick={() => askMutation.mutate(lastFailedQuestion)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-surface-container text-label-sm text-on-surface border border-outline hover:border-primary"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Retry</span>
                </button>
              )}
            </div>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            submitQuestion(question);
          }}
          className="flex items-center gap-2 pt-3 border-t border-outline-variant"
        >
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            aria-label="Ask AI about this case"
            placeholder="Ask a question grounded in this case's evidence and notes..."
            className="flex-1 px-3 py-2 rounded-md bg-surface-container-low border border-outline text-body-md text-on-surface placeholder:text-on-surface-subtle focus:outline-none focus:ring-2 focus:ring-ai"
          />
          <button
            type="submit"
            disabled={askMutation.isPending || !question.trim()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-ai-button text-on-ai-button text-label-lg hover:opacity-90 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ai"
          >
            <Send className="w-4 h-4" />
            <span>Ask</span>
          </button>
        </form>
      </div>
    </div>
  );
}
