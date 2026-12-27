import { useEffect, useRef, useState } from "react";
import { AlertTriangle, ChevronLeft, ChevronRight, Search, X } from "lucide-react";
import {
  useGetBankSummary,
  useListQuestions,
  useListSkills,
  useGetQuestion,
  getGetQuestionQueryKey,
  type ListQuestionsParams,
  type ListQuestionsKind,
  type ListQuestionsFormat,
} from "@workspace/api-client-react";
import { PageHeader } from "@/components/shell";
import { Btn, Empty, ErrorRow, NativeSelect, Panel } from "@/components/kit";
import { Skeleton } from "@/components/ui/skeleton";
import { usePlayer } from "@/lib/player";
import { cn } from "@/lib/utils";

export default function BankPage() {
  const summary = useGetBankSummary();
  const skills = useListSkills();
  // The Scientific skills page opens the bank on one skill.
  const [params, setParams] = useState<ListQuestionsParams>(() => ({ page: 1, skill: Number(new URLSearchParams(window.location.search).get("skill")) || undefined }));
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<string | null>(null);

  useEffect(() => {
    const t = window.setTimeout(() => setParams((p) => ({ ...p, search: search.trim() || undefined, page: 1 })), 300);
    return () => clearTimeout(t);
  }, [search]);

  const list = useListQuestions(params);
  const set = (patch: Partial<ListQuestionsParams>) => setParams((p) => ({ ...p, ...patch, page: patch.page ?? 1 }));
  const subjects = summary.data?.subjects ?? [];
  const subject = subjects.find((s) => s.name === params.subject);
  const subtopics = (subject ? [subject] : subjects).flatMap((s) => s.topics.flatMap((t) => t.subtopics.map((x) => x.name)));
  const totalPages = list.data ? Math.max(1, Math.ceil(list.data.total / list.data.pageSize)) : 1;

  return (
    <div className="max-w-7xl mx-auto px-4 py-8">
      <PageHeader
        title="Question Bank"
        meta={summary.data ? `${summary.data.total} questions · ${subjects.length} subjects · ${summary.data.cautionCount} flagged for review` : " "}
      />
      <div className="flex flex-wrap gap-2 mb-4 items-center">
        <div className="relative">
          <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <input
            data-testid="input-search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search text or answer"
            className="h-8 pl-8 pr-2 w-60 bg-card border border-input rounded-sm text-[13px]"
          />
        </div>
        <NativeSelect data-testid="select-subject" value={params.subject ?? ""} onChange={(e) => set({ subject: e.target.value || undefined, subtopic: undefined })}>
          <option value="">All subjects</option>
          {subjects.map((s) => (
            <option key={s.name} value={s.name}>
              {s.name} ({s.count})
            </option>
          ))}
        </NativeSelect>
        <NativeSelect aria-label="Scientific skill" data-testid="select-skill" value={params.skill ?? ""} onChange={(e) => set({ skill: e.target.value ? Number(e.target.value) : undefined })} className="max-w-[240px]">
          <option value="">Any scientific skill</option>
          {(skills.data ?? []).filter((s) => s.found).map((s) => (
            <option key={s.id} value={s.id}>
              {s.name} ({s.found})
            </option>
          ))}
        </NativeSelect>
        <NativeSelect data-testid="select-subtopic" value={params.subtopic ?? ""} onChange={(e) => set({ subtopic: e.target.value || undefined })} className="max-w-[200px]">
          <option value="">All subtopics</option>
          {subtopics.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </NativeSelect>
        <NativeSelect data-testid="select-set" value={params.set ?? ""} onChange={(e) => set({ set: e.target.value ? Number(e.target.value) : undefined })}>
          <option value="">All sets</option>
          {(summary.data?.sets ?? []).map((s) => (
            <option key={s} value={s}>
              Set {s}
            </option>
          ))}
        </NativeSelect>
        <NativeSelect data-testid="select-round" value={params.round ?? ""} onChange={(e) => set({ round: e.target.value ? Number(e.target.value) : undefined })}>
          <option value="">All rounds</option>
          {(summary.data?.rounds ?? []).map((r) => (
            <option key={r} value={r}>
              Round {r}
            </option>
          ))}
        </NativeSelect>
        <NativeSelect data-testid="select-kind" value={params.kind ?? ""} onChange={(e) => set({ kind: (e.target.value || undefined) as ListQuestionsKind | undefined })}>
          <option value="">Toss-up & bonus</option>
          <option value="tossup">Toss-up</option>
          <option value="bonus">Bonus</option>
        </NativeSelect>
        <NativeSelect data-testid="select-format" value={params.format ?? ""} onChange={(e) => set({ format: (e.target.value || undefined) as ListQuestionsFormat | undefined })}>
          <option value="">Any format</option>
          <option value="mc">Multiple choice</option>
          <option value="short">Short answer</option>
        </NativeSelect>
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-6">
        <Panel
          title={list.data ? `${list.data.total} results` : "Results"}
          action={
            <div className="flex items-center gap-1 font-mono text-xs">
              <button
                data-testid="button-prev-page"
                disabled={(params.page ?? 1) <= 1}
                onClick={() => set({ page: (params.page ?? 1) - 1 })}
                className="w-7 h-7 grid place-items-center disabled:opacity-30"
                aria-label="Previous page"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              {params.page ?? 1}/{totalPages}
              <button
                data-testid="button-next-page"
                disabled={(params.page ?? 1) >= totalPages}
                onClick={() => set({ page: (params.page ?? 1) + 1 })}
                className="w-7 h-7 grid place-items-center disabled:opacity-30"
                aria-label="Next page"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          }
        >
          {list.isLoading ? (
            <div className="p-3 space-y-2">
              {Array.from({ length: 8 }).map((_, i) => (
                <Skeleton key={i} className="h-12" />
              ))}
            </div>
          ) : list.isError ? (
            <ErrorRow onRetry={() => list.refetch()} what="questions" />
          ) : !list.data?.items.length ? (
            <Empty title="No questions match these filters.">Clear a filter or broaden the search.</Empty>
          ) : (
            <ul>
              {list.data.items.map((q) => (
                <li key={q.id}>
                  <button
                    data-testid={`row-question-${q.id}`}
                    onClick={() => setSelected(q.id)}
                    className={cn("w-full text-left px-4 py-2.5 border-b hover:bg-muted flex gap-3", selected === q.id && "bg-muted")}
                  >
                    <div className="font-mono text-[11px] text-muted-foreground w-16 shrink-0 pt-0.5">
                      S{q.set} R{q.round}
                      <br />#{q.number}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 text-[11px] font-mono text-muted-foreground">
                        <span>{q.subject}</span>·<span>{q.kind === "tossup" ? "TU" : "B"}</span>·<span>{q.format === "mc" ? "MC" : "SA"}</span>
                        {q.caution && <AlertTriangle className="w-3 h-3 text-signal" aria-label="Flagged" />}
                      </div>
                      <div className="text-sm truncate">{q.preview}</div>
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <div className="lg:sticky lg:top-16 self-start">
          {selected ? (
            <Detail id={selected} onClose={() => setSelected(null)} />
          ) : (
            <div className="border border-dashed p-6 text-sm text-muted-foreground hidden lg:block">Select a question to see the printed original and answer.</div>
          )}
        </div>
      </div>
    </div>
  );
}

function Detail({ id, onClose }: { id: string; onClose: () => void }) {
  const q = useGetQuestion(id, { query: { queryKey: getGetQuestionQueryKey(id), enabled: !!id } });
  const { recordEvent } = usePlayer();
  const skills = useListSkills();
  const [reveal, setReveal] = useState(false);
  const explored = useRef<Set<string>>(new Set());
  const recordRef = useRef(recordEvent);
  recordRef.current = recordEvent;

  useEffect(() => setReveal(false), [id]);
  useEffect(() => {
    const subj = q.data?.subject;
    if (subj && !explored.current.has(subj)) {
      explored.current.add(subj);
      recordRef.current({ type: "bank_explored", value: subj });
    }
  }, [q.data?.subject]);

  return (
    <Panel
      title={q.data ? `Set ${q.data.set} · Round ${q.data.round} · ${q.data.kind === "tossup" ? "Toss-up" : "Bonus"} ${q.data.number}` : "Question"}
      action={
        <button onClick={onClose} aria-label="Close" data-testid="button-close-detail" className="text-muted-foreground hover:text-foreground">
          <X className="w-4 h-4" />
        </button>
      }
    >
      {q.isLoading ? (
        <div className="p-4 space-y-3">
          <Skeleton className="h-48" />
          <Skeleton className="h-6 w-1/2" />
        </div>
      ) : q.isError || !q.data ? (
        <ErrorRow onRetry={() => q.refetch()} what="question" />
      ) : (
        <div className="p-4 space-y-4 text-sm">
          <div className="font-mono text-[11px] text-muted-foreground">
            {q.data.subject} / {q.data.topic} / {q.data.subtopic} · {q.data.format === "mc" ? "Multiple choice" : "Short answer"}
          </div>
          {!!q.data.skills?.length && skills.data && (
            <div className="text-xs text-muted-foreground" data-testid="text-question-skills">
              {q.data.skills.length > 1 ? "Scientific skills" : "Scientific skill"}: {q.data.skills.map((id) => skills.data.find((s) => s.id === id)?.name).filter(Boolean).join("; ")}
            </div>
          )}
          {q.data.caution && (
            <div className="flex gap-2 text-xs border-l-2 border-signal pl-2">
              <AlertTriangle className="w-3.5 h-3.5 text-signal shrink-0" /> Flagged during import ({q.data.status}). Check against the printed original.
            </div>
          )}
          <div className="bg-plate border p-3">
            <img src={q.data.imageUrl} alt="Printed question" className="w-full h-auto" data-testid="img-question-detail" />
          </div>
          <details className="text-xs">
            <summary className="cursor-pointer text-muted-foreground">Extracted text</summary>
            <p className="mt-2 whitespace-pre-wrap font-mono leading-relaxed">{q.data.text}</p>
          </details>
          {reveal ? (
            <div className="border-t pt-3 space-y-2 sb-in">
              <div>
                <span className="label-caps mr-2">Answer</span>
                <span className="font-medium text-base" data-testid="text-answer">
                  {q.data.answer}
                </span>
              </div>
              {q.data.validatedAnswer && q.data.validatedAnswer !== q.data.answer && (
                <div className="text-xs text-muted-foreground">Accepted form: {q.data.validatedAnswer}</div>
              )}
              {q.data.explanation && <p className="text-muted-foreground leading-relaxed">{q.data.explanation}</p>}
              {q.data.note && <p className="text-xs border-l-2 pl-2 text-muted-foreground">{q.data.note}</p>}
            </div>
          ) : (
            <Btn variant="line" data-testid="button-reveal-answer" onClick={() => setReveal(true)}>
              Show answer
            </Btn>
          )}
          <div className="font-mono text-[10.5px] text-muted-foreground border-t pt-2">{q.data.source}</div>
        </div>
      )}
    </Panel>
  );
}
