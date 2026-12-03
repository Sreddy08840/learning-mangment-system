"use client";

import React, { useEffect, useState } from "react";
import { CheckCircle2, HelpCircle } from "lucide-react";
import { toast } from "sonner";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { STUDENT_NAV_ITEMS } from "@/components/dashboards/student-nav";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState, Skeleton } from "@/components/ui/states";
import { apiFetch } from "@/lib/api";

export default function StudentQuizzesPage() {
  const [quizzes, setQuizzes] = useState<any[]>([]);
  const [activeQuiz, setActiveQuiz] = useState<any>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [result, setResult] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  async function loadQuizzes() {
    setLoading(true);
    try {
      const res = await apiFetch<any[]>("/quizzes");
      setQuizzes(res.data || []);
    } catch {
      toast.error("Failed to load quizzes");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadQuizzes();
  }, []);

  async function startQuiz(quizId: string) {
    setResult(null);
    setAnswers({});
    try {
      const res = await apiFetch<any>(`/quizzes/${quizId}`);
      setActiveQuiz(res.data);
    } catch (err: any) {
      toast.error(err.message || "Could not load quiz");
    }
  }

  async function submitAttempt(e: React.FormEvent) {
    e.preventDefault();
    if (!activeQuiz) return;
    try {
      const res = await apiFetch<any>(`/quizzes/${activeQuiz.id}/attempts`, {
        method: "POST",
        body: JSON.stringify({ answers }),
      });
      setResult(res.data);
      toast.success(res.data.passed ? "Quiz passed!" : "Quiz submitted");
      loadQuizzes();
    } catch (err: any) {
      toast.error(err.message || "Quiz submission failed");
    }
  }

  return (
    <DashboardShell roleRequired="STUDENT" navItems={STUDENT_NAV_ITEMS} title="Quizzes">
      {loading ? (
        <Skeleton className="h-64" />
      ) : activeQuiz ? (
        <Card className="max-w-3xl">
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>{activeQuiz.title}</CardTitle>
              <p className="mt-1 text-xs text-muted-foreground">
                Pass mark: {activeQuiz.passingPercentage}% &middot; Duration:{" "}
                {activeQuiz.durationMinutes} min
              </p>
            </div>
            <Button variant="outline" size="sm" onClick={() => setActiveQuiz(null)}>
              Back to Quizzes
            </Button>
          </CardHeader>
          <CardContent>
            {result ? (
              <div className="space-y-4">
                <div className="flex items-center justify-between rounded-2xl border border-border bg-muted/40 p-4">
                  <div>
                    <p className="text-lg font-bold">Score: {result.scorePercentage}%</p>
                    <p className="text-xs text-muted-foreground">
                      {result.correctCount} / {result.totalQuestions} correct
                    </p>
                  </div>
                  <Badge variant={result.passed ? "success" : "destructive"}>
                    {result.passed ? "PASSED" : "NOT PASSED"}
                  </Badge>
                </div>
                {result.breakdown?.map((b: any, idx: number) => (
                  <div key={b.questionId} className="rounded-xl border border-border p-3 text-xs">
                    <p className="font-semibold">
                      Q{idx + 1}: {b.prompt}
                    </p>
                    <p className={b.isCorrect ? "text-emerald-600" : "text-red-600"}>
                      {b.isCorrect ? "Correct" : `Incorrect (Correct option: ${b.correctOptionId})`}
                    </p>
                    {b.explanation ? (
                      <p className="mt-1 text-muted-foreground">{b.explanation}</p>
                    ) : null}
                  </div>
                ))}
              </div>
            ) : (
              <form onSubmit={submitAttempt} className="space-y-6">
                {activeQuiz.questions.map((q: any, idx: number) => (
                  <div key={q.id} className="space-y-2 rounded-xl border border-border p-4">
                    <p className="text-sm font-bold">
                      {idx + 1}. {q.prompt}
                    </p>
                    <div className="space-y-2">
                      {(q.options as { id: string; text: string }[]).map((opt) => (
                        <label
                          key={opt.id}
                          className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-border p-2.5 text-sm hover:bg-muted/50"
                        >
                          <input
                            type="radio"
                            name={q.id}
                            value={opt.id}
                            checked={answers[q.id] === opt.id}
                            onChange={() => setAnswers({ ...answers, [q.id]: opt.id })}
                            required
                          />
                          <span>{opt.text}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                ))}
                <Button type="submit">
                  <CheckCircle2 className="h-4 w-4" /> Submit Quiz Answers
                </Button>
              </form>
            )}
          </CardContent>
        </Card>
      ) : quizzes.length === 0 ? (
        <EmptyState
          icon={HelpCircle}
          title="No quizzes available"
          description="Quizzes published in your enrolled courses will appear here."
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {quizzes.map((q) => {
            const latest = q.attempts?.[0];
            return (
              <Card key={q.id}>
                <CardContent className="flex flex-col justify-between gap-4 p-5">
                  <div>
                    <div className="flex items-center justify-between">
                      <h3 className="font-bold text-foreground">{q.title}</h3>
                      {latest ? (
                        <Badge variant={latest.passed ? "success" : "warning"}>
                          Last: {latest.scorePercentage}%
                        </Badge>
                      ) : null}
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {q.course?.title} &middot; {q._count?.questions} questions &middot; Pass{" "}
                      {q.passingPercentage}%
                    </p>
                  </div>
                  <Button size="sm" onClick={() => startQuiz(q.id)}>
                    {latest ? "Retake Quiz" : "Attempt Quiz"}
                  </Button>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </DashboardShell>
  );
}
