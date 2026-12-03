"use client";

import React, { useEffect, useState } from "react";
import { HelpCircle, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { MENTOR_NAV_ITEMS } from "@/components/dashboards/mentor-nav";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input, Select } from "@/components/ui/input";
import { EmptyState, Skeleton } from "@/components/ui/states";
import { apiFetch } from "@/lib/api";

interface QuizItem {
  id: string;
  title: string;
  durationMinutes: number;
  passingPercentage: number;
  course: { title: string };
  _count: { questions: number; attempts: number };
}

interface QuestionDraft {
  prompt: string;
  optionA: string;
  optionB: string;
  optionC: string;
  optionD: string;
  correctOptionId: "a" | "b" | "c" | "d";
}

export default function MentorQuizzesPage() {
  const [quizzes, setQuizzes] = useState<QuizItem[]>([]);
  const [courses, setCourses] = useState<{ id: string; title: string }[]>([]);
  const [results, setResults] = useState<any[]>([]);
  const [selectedQuizId, setSelectedQuizId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const [courseId, setCourseId] = useState("");
  const [title, setTitle] = useState("");
  const [durationMinutes, setDurationMinutes] = useState("20");
  const [passingPercentage, setPassingPercentage] = useState("60");
  const [questions, setQuestions] = useState<QuestionDraft[]>([
    {
      prompt: "",
      optionA: "",
      optionB: "",
      optionC: "",
      optionD: "",
      correctOptionId: "a",
    },
  ]);

  async function loadAll() {
    setLoading(true);
    try {
      const [qRes, cRes] = await Promise.all([
        apiFetch<QuizItem[]>("/quizzes"),
        apiFetch<{ id: string; title: string }[]>("/mentors/dashboard/courses"),
      ]);
      setQuizzes(qRes.data || []);
      const cList = cRes.data || [];
      setCourses(cList);
      if (cList.length > 0 && !courseId) setCourseId(cList[0].id);
    } catch {
      toast.error("Failed to load quizzes");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleCreateQuiz(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiFetch("/quizzes", {
        method: "POST",
        body: JSON.stringify({
          courseId,
          title,
          durationMinutes: Number(durationMinutes) || 20,
          passingPercentage: Number(passingPercentage) || 60,
          isPublished: true,
          questions: questions.map((q) => ({
            prompt: q.prompt,
            options: [
              { id: "a", text: q.optionA },
              { id: "b", text: q.optionB },
              { id: "c", text: q.optionC },
              { id: "d", text: q.optionD },
            ],
            correctOptionId: q.correctOptionId,
            points: 1,
          })),
        }),
      });
      toast.success("Quiz published");
      setTitle("");
      setQuestions([
        { prompt: "", optionA: "", optionB: "", optionC: "", optionD: "", correctOptionId: "a" },
      ]);
      loadAll();
    } catch (err: any) {
      toast.error(err.message || "Could not create quiz");
    }
  }

  async function loadResults(quizId: string) {
    setSelectedQuizId(quizId);
    try {
      const res = await apiFetch<any[]>(`/quizzes/${quizId}/results`);
      setResults(res.data || []);
    } catch {
      toast.error("Could not load results");
    }
  }

  return (
    <DashboardShell roleRequired="MENTOR" navItems={MENTOR_NAV_ITEMS} title="Quizzes & Assessments">
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-6">
          <CardHeader>
            <CardTitle>Create Multiple-Choice Quiz</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreateQuiz} className="space-y-4 text-sm">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold">Course</label>
                  <Select required value={courseId} onChange={(e) => setCourseId(e.target.value)}>
                    {courses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.title}
                      </option>
                    ))}
                  </Select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">Quiz Title</label>
                  <Input
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Module 1 Knowledge Check"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold">Duration (min)</label>
                  <Input
                    type="number"
                    min={1}
                    value={durationMinutes}
                    onChange={(e) => setDurationMinutes(e.target.value)}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">Passing %</label>
                  <Input
                    type="number"
                    min={1}
                    max={100}
                    value={passingPercentage}
                    onChange={(e) => setPassingPercentage(e.target.value)}
                  />
                </div>
              </div>

              <div className="space-y-4">
                {questions.map((q, idx) => (
                  <div key={idx} className="space-y-2 rounded-xl border border-border p-3.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-brand-blue">Question {idx + 1}</span>
                      {questions.length > 1 ? (
                        <button
                          type="button"
                          onClick={() => setQuestions(questions.filter((_, i) => i !== idx))}
                          className="text-destructive"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      ) : null}
                    </div>
                    <Input
                      required
                      value={q.prompt}
                      onChange={(e) => {
                        const copy = [...questions];
                        copy[idx].prompt = e.target.value;
                        setQuestions(copy);
                      }}
                      placeholder="Question prompt..."
                    />
                    <div className="grid grid-cols-2 gap-2">
                      {(["A", "B", "C", "D"] as const).map((letter) => {
                        const field = `option${letter}` as keyof QuestionDraft;
                        return (
                          <Input
                            key={letter}
                            required
                            value={q[field]}
                            onChange={(e) => {
                              const copy = [...questions];
                              (copy[idx] as any)[field] = e.target.value;
                              setQuestions(copy);
                            }}
                            placeholder={`Option ${letter}`}
                          />
                        );
                      })}
                    </div>
                    <Select
                      value={q.correctOptionId}
                      onChange={(e) => {
                        const copy = [...questions];
                        copy[idx].correctOptionId = e.target.value as any;
                        setQuestions(copy);
                      }}
                    >
                      <option value="a">Correct Answer: Option A</option>
                      <option value="b">Correct Answer: Option B</option>
                      <option value="c">Correct Answer: Option C</option>
                      <option value="d">Correct Answer: Option D</option>
                    </Select>
                  </div>
                ))}
              </div>

              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() =>
                    setQuestions([
                      ...questions,
                      {
                        prompt: "",
                        optionA: "",
                        optionB: "",
                        optionC: "",
                        optionD: "",
                        correctOptionId: "a",
                      },
                    ])
                  }
                >
                  <Plus className="h-4 w-4" /> Add Question
                </Button>
                <Button type="submit" disabled={courses.length === 0}>
                  Publish Quiz
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        <div className="space-y-4 lg:col-span-6">
          {loading ? (
            <Skeleton className="h-64" />
          ) : quizzes.length === 0 ? (
            <EmptyState
              icon={HelpCircle}
              title="No quizzes published yet"
              description="Build multiple-choice quizzes to verify student mastery."
            />
          ) : (
            quizzes.map((quiz) => (
              <Card key={quiz.id}>
                <CardContent className="p-5">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h3 className="font-bold text-foreground">{quiz.title}</h3>
                      <p className="text-xs text-muted-foreground">
                        {quiz.course.title} &middot; {quiz._count.questions} questions &middot; Pass{" "}
                        {quiz.passingPercentage}%
                      </p>
                    </div>
                    <Button size="sm" variant="outline" onClick={() => loadResults(quiz.id)}>
                      Results ({quiz._count.attempts})
                    </Button>
                  </div>

                  {selectedQuizId === quiz.id ? (
                    <div className="mt-4 space-y-2 border-t border-border pt-3 text-xs">
                      {results.length === 0 ? (
                        <p className="text-muted-foreground">No student attempts yet.</p>
                      ) : (
                        results.map((r) => (
                          <div
                            key={r.id}
                            className="flex items-center justify-between rounded-lg bg-muted/40 p-2.5"
                          >
                            <span className="font-medium">{r.student?.fullName}</span>
                            <div className="flex items-center gap-2">
                              <span className="font-bold">{r.scorePercentage}%</span>
                              <Badge variant={r.passed ? "success" : "destructive"}>
                                {r.passed ? "PASS" : "FAIL"}
                              </Badge>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  ) : null}
                </CardContent>
              </Card>
            ))
          )}
        </div>
      </div>
    </DashboardShell>
  );
}
