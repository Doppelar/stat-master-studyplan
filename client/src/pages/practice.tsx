import { useState, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Link, useRoute } from "wouter";
import type { Subject, QuestionWithChoices, Choice, ChoiceLabelStyle, AnswerMode } from "@shared/schema";
import { CHOICE_LABEL_STYLES, DIFFICULTY_LEVELS } from "@shared/schema";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { useToast } from "@/hooks/use-toast";
import {
  ArrowLeft,
  CheckCircle2,
  XCircle,
  ExternalLink,
  ArrowRight,
  RotateCcw,
  Home,
  Layers,
  Send,
  BookmarkCheck,
  Square,
  Play,
} from "lucide-react";
import { MathText } from "@/components/math-text";
import { ImageLightbox } from "@/components/image-lightbox";

type CategoryInfo = { category: string; count: number };

type AnswerState = {
  selectedChoiceIds: string[];
  isAnswered: boolean;
  isCorrect: boolean | null;
};

type SavedSession = {
  subjectId: string;
  questionIds: string[];
  currentIndex: number;
  selectedCategory: string | null;
  reviewLaterOnly: boolean;
  correctCount: number;
  answeredCount: number;
  savedAt: number;
};

function getSessionKey(subjectId: string) {
  return `practice_session_${subjectId}`;
}

function loadSavedSession(subjectId: string): SavedSession | null {
  try {
    const saved = localStorage.getItem(getSessionKey(subjectId));
    if (!saved) return null;
    const session: SavedSession = JSON.parse(saved);
    if (session.subjectId !== subjectId) return null;
    const oneDay = 24 * 60 * 60 * 1000;
    if (Date.now() - session.savedAt > oneDay) {
      localStorage.removeItem(getSessionKey(subjectId));
      return null;
    }
    return session;
  } catch {
    return null;
  }
}

function saveSession(session: SavedSession) {
  try {
    localStorage.setItem(getSessionKey(session.subjectId), JSON.stringify(session));
  } catch {
  }
}

function clearSession(subjectId: string) {
  try {
    localStorage.removeItem(getSessionKey(subjectId));
  } catch {
  }
}

export default function PracticePage() {
  const [, params] = useRoute("/subjects/:id/practice");
  const { toast } = useToast();
  const subjectId = params?.id;

  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [selectedDifficulty, setSelectedDifficulty] = useState<number | null>(null);
  const [reviewLaterOnly, setReviewLaterOnly] = useState(false);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answerState, setAnswerState] = useState<AnswerState>({
    selectedChoiceIds: [],
    isAnswered: false,
    isCorrect: null,
  });
  const [correctCount, setCorrectCount] = useState(0);
  const [answeredCount, setAnsweredCount] = useState(0);
  const [isResuming, setIsResuming] = useState(false);
  const [resumedQuestionIds, setResumedQuestionIds] = useState<string[] | null>(null);
  const [savedSession, setSavedSession] = useState<SavedSession | null>(null);

  useEffect(() => {
    if (subjectId) {
      const session = loadSavedSession(subjectId);
      setSavedSession(session);
    }
  }, [subjectId]);

  const { data: subject, isLoading: subjectLoading } = useQuery<Subject>({
    queryKey: ["/api/subjects", subjectId],
    enabled: !!subjectId,
  });

  const { data: categories } = useQuery<CategoryInfo[]>({
    queryKey: ["/api/subjects", subjectId, "categories"],
    enabled: !!subjectId,
  });

  const { data: questions, isLoading: questionsLoading } = useQuery<QuestionWithChoices[]>({
    queryKey: ["/api/subjects", subjectId, "questions", selectedCategory, selectedDifficulty, reviewLaterOnly],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (selectedCategory) params.set("category", selectedCategory);
      if (selectedDifficulty !== null) params.set("difficulty", selectedDifficulty.toString());
      if (reviewLaterOnly) params.set("reviewLater", "true");
      const queryString = params.toString();
      const url = `/api/subjects/${subjectId}/questions${queryString ? `?${queryString}` : ""}`;
      const res = await fetch(url, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch questions");
      return res.json();
    },
    enabled: !!subjectId,
  });

  const { data: reviewMarks = [] } = useQuery<string[]>({
    queryKey: ["/api/review-marks"],
  });

  type PracticeProgress = {
    lastAnsweredIndex: number;
    categoryProgress: { category: string; answered: number; total: number }[];
  };

  const { data: practiceProgress } = useQuery<PracticeProgress>({
    queryKey: ["/api/subjects", subjectId, "practice-progress"],
    enabled: !!subjectId,
  });

  const orderedQuestions = (() => {
    if (!questions) return undefined;
    if (isResuming && resumedQuestionIds) {
      const questionMap = new Map(questions.map(q => [q.id, q]));
      const ordered: QuestionWithChoices[] = [];
      for (const id of resumedQuestionIds) {
        const q = questionMap.get(id);
        if (q) ordered.push(q);
      }
      return ordered;
    }
    return questions;
  })();

  const handleResume = () => {
    if (!savedSession || !questions) return;
    setSelectedCategory(savedSession.selectedCategory);
    setReviewLaterOnly(savedSession.reviewLaterOnly);
    setResumedQuestionIds(savedSession.questionIds);
    setCurrentIndex(savedSession.currentIndex);
    setCorrectCount(savedSession.correctCount);
    setAnsweredCount(savedSession.answeredCount);
    setIsResuming(true);
    setAnswerState({
      selectedChoiceIds: [],
      isAnswered: false,
      isCorrect: null,
    });
    setSavedSession(null);
  };

  const handleCategoryChange = (category: string | null) => {
    setIsResuming(false);
    setResumedQuestionIds(null);
    setSelectedCategory(category);
    setCurrentIndex(0);
    setAnswerState({
      selectedChoiceIds: [],
      isAnswered: false,
      isCorrect: null,
    });
    setCorrectCount(0);
    setAnsweredCount(0);
  };

  const handleDifficultyChange = (difficulty: number | null) => {
    setIsResuming(false);
    setResumedQuestionIds(null);
    setSelectedDifficulty(difficulty);
    setCurrentIndex(0);
    setAnswerState({
      selectedChoiceIds: [],
      isAnswered: false,
      isCorrect: null,
    });
    setCorrectCount(0);
    setAnsweredCount(0);
  };

  const handleReviewLaterToggle = () => {
    setIsResuming(false);
    setResumedQuestionIds(null);
    setReviewLaterOnly((prev) => !prev);
    setCurrentIndex(0);
    setAnswerState({
      selectedChoiceIds: [],
      isAnswered: false,
      isCorrect: null,
    });
    setCorrectCount(0);
    setAnsweredCount(0);
  };

  const toggleReviewMarkMutation = useMutation({
    mutationFn: (questionId: string) =>
      apiRequest("POST", `/api/review-marks/${questionId}`, {}),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/review-marks"] });
      queryClient.invalidateQueries({ queryKey: ["/api/progress/stats"] });
    },
    onError: (error: Error) => {
      toast({
        variant: "destructive",
        title: "エラー",
        description: error.message,
      });
    },
  });

  const submitAnswerMutation = useMutation({
    mutationFn: (data: { questionId: string; selectedChoiceIds: string[]; isCorrect: boolean }) =>
      apiRequest("POST", "/api/answers", data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/progress/stats"] });
      queryClient.invalidateQueries({ queryKey: ["/api/subjects"] });
      queryClient.invalidateQueries({ queryKey: ["/api/subjects", subjectId, "practice-progress"] });
    },
    onError: (error: Error) => {
      toast({
        variant: "destructive",
        title: "エラー",
        description: error.message,
      });
    },
  });

  const currentQuestion = orderedQuestions?.[currentIndex];
  const isComplete = orderedQuestions && currentIndex >= orderedQuestions.length;
  const progressPercent = orderedQuestions ? (answeredCount / orderedQuestions.length) * 100 : 0;

  const answerMode: AnswerMode = (currentQuestion as any)?.answerMode || "single";

  function handleToggleChoice(choiceId: string) {
    if (answerState.isAnswered) return;

    if (answerMode === "single") {
      setAnswerState((prev) => ({
        ...prev,
        selectedChoiceIds: prev.selectedChoiceIds.includes(choiceId) ? [] : [choiceId],
      }));
    } else {
      setAnswerState((prev) => ({
        ...prev,
        selectedChoiceIds: prev.selectedChoiceIds.includes(choiceId)
          ? prev.selectedChoiceIds.filter((id) => id !== choiceId)
          : [...prev.selectedChoiceIds, choiceId],
      }));
    }
  }

  function handleSubmitAnswer() {
    if (answerState.isAnswered || !currentQuestion) return;
    if (answerState.selectedChoiceIds.length === 0) return;

    const correctChoiceIds = currentQuestion.choices.filter((c) => c.isCorrect).map((c) => c.id);
    const selectedSet = new Set(answerState.selectedChoiceIds);
    const correctSet = new Set(correctChoiceIds);

    const isCorrect =
      selectedSet.size === correctSet.size &&
      Array.from(selectedSet).every((id) => correctSet.has(id));

    setAnswerState((prev) => ({
      ...prev,
      isAnswered: true,
      isCorrect,
    }));
    setAnsweredCount((prev) => prev + 1);
    if (isCorrect) {
      setCorrectCount((prev) => prev + 1);
    }

    submitAnswerMutation.mutate({
      questionId: currentQuestion.id,
      selectedChoiceIds: answerState.selectedChoiceIds,
      isCorrect,
    });
  }

  function handleNext() {
    const nextIndex = currentIndex + 1;
    setCurrentIndex(nextIndex);
    setAnswerState({
      selectedChoiceIds: [],
      isAnswered: false,
      isCorrect: null,
    });
    if (subjectId && orderedQuestions && nextIndex < orderedQuestions.length) {
      saveSession({
        subjectId,
        questionIds: orderedQuestions.map(q => q.id),
        currentIndex: nextIndex,
        selectedCategory,
        reviewLaterOnly,
        correctCount,
        answeredCount: answeredCount + 1,
        savedAt: Date.now(),
      });
    }
  }

  function handleRestart() {
    setIsResuming(false);
    setResumedQuestionIds(null);
    setCurrentIndex(0);
    setAnswerState({
      selectedChoiceIds: [],
      isAnswered: false,
      isCorrect: null,
    });
    setCorrectCount(0);
    setAnsweredCount(0);
    if (subjectId) {
      clearSession(subjectId);
    }
  }

  function handleEarlyComplete() {
    if (subjectId && orderedQuestions) {
      saveSession({
        subjectId,
        questionIds: orderedQuestions.map(q => q.id),
        currentIndex,
        selectedCategory,
        reviewLaterOnly,
        correctCount,
        answeredCount,
        savedAt: Date.now(),
      });
      setCurrentIndex(orderedQuestions.length);
    }
  }

  const isLoading = subjectLoading || questionsLoading;

  if (isLoading) {
    return (
      <div className="p-6 md:p-8 space-y-6 max-w-3xl mx-auto">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-2 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (!subject) {
    return (
      <div className="p-6 md:p-8 text-center">
        <p>教科が見つかりません</p>
        <Link href="/subjects">
          <Button className="mt-4">教科一覧に戻る</Button>
        </Link>
      </div>
    );
  }

  const hasCategories = categories && categories.length > 0;
  const totalQuestionCount = categories?.reduce((sum, c) => sum + c.count, 0) || 0;

  if (!questions || questions.length === 0) {
    return (
      <div className="p-6 md:p-8 max-w-3xl mx-auto space-y-6">
        <div>
          <Link
            href={`/subjects/${subjectId}`}
            className="inline-flex items-center text-sm text-muted-foreground hover:text-foreground mb-2"
          >
            <ArrowLeft className="w-4 h-4 mr-1" />
            {subject.name}
          </Link>
          <h1 className="text-xl font-semibold">練習モード</h1>
        </div>

        {savedSession && !isResuming && (
          <Card className="border-primary/30 bg-primary/5">
            <CardContent className="p-4">
              <div className="flex items-center justify-between gap-4 flex-wrap">
                <div className="text-sm">
                  <p className="font-medium">前回の続きがあります</p>
                  <p className="text-muted-foreground">
                    {savedSession.selectedCategory ? `${savedSession.selectedCategory}` : "全問"}
                    {savedSession.reviewLaterOnly ? " (後で復習)" : ""} - 
                    問{savedSession.currentIndex + 1}から再開できます
                  </p>
                </div>
                <Button
                  onClick={handleResume}
                  size="sm"
                  data-testid="button-resume"
                >
                  <Play className="w-4 h-4 mr-1" />
                  続きから
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        <div className="space-y-3">
          {hasCategories && categories && (
            <div className="space-y-2">
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Layers className="w-4 h-4" />
                <span>分野を選択</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {(() => {
                  const allAnswered = practiceProgress?.categoryProgress.reduce((sum, c) => sum + c.answered, 0) || 0;
                  const allTotal = practiceProgress?.categoryProgress.reduce((sum, c) => sum + c.total, 0) || totalQuestionCount;
                  const allCompleted = allAnswered >= allTotal && allTotal > 0;
                  const allInProgress = allAnswered > 0 && !allCompleted;
                  const nextIndex = (practiceProgress?.lastAnsweredIndex ?? -1) + 1;
                  
                  return (
                    <Button
                      variant={selectedCategory === null ? "default" : "outline"}
                      size="sm"
                      onClick={() => handleCategoryChange(null)}
                      data-testid="button-category-all"
                      className={selectedCategory === null ? "" : allCompleted ? "border-chart-2 text-chart-2" : allInProgress ? "border-chart-4 text-chart-4" : ""}
                    >
                      全問 ({totalQuestionCount})
                      {selectedCategory === null && nextIndex > 0 && nextIndex < allTotal && (
                        <span className="ml-1 text-xs opacity-75">問{nextIndex + 1}から</span>
                      )}
                    </Button>
                  );
                })()}
                {categories.map((cat) => {
                  const catProgress = practiceProgress?.categoryProgress.find(c => c.category === cat.category);
                  const answered = catProgress?.answered || 0;
                  const total = catProgress?.total || cat.count;
                  const completed = answered >= total && total > 0;
                  const inProgress = answered > 0 && !completed;
                  
                  return (
                    <Button
                      key={cat.category}
                      variant={selectedCategory === cat.category ? "default" : "outline"}
                      size="sm"
                      onClick={() => handleCategoryChange(cat.category)}
                      data-testid={`button-category-${cat.category}`}
                      className={selectedCategory === cat.category ? "" : completed ? "border-chart-2 text-chart-2" : inProgress ? "border-chart-4 text-chart-4" : ""}
                    >
                      {cat.category} ({cat.count})
                    </Button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="space-y-2">
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <span>難易度を選択</span>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                variant={selectedDifficulty === null ? "default" : "outline"}
                size="sm"
                onClick={() => handleDifficultyChange(null)}
                data-testid="button-difficulty-all"
              >
                全て
              </Button>
              {Object.entries(DIFFICULTY_LEVELS).map(([level, label]) => (
                <Button
                  key={level}
                  variant={selectedDifficulty === parseInt(level) ? "default" : "outline"}
                  size="sm"
                  onClick={() => handleDifficultyChange(parseInt(level))}
                  data-testid={`button-difficulty-${level}`}
                >
                  {level}: {label}
                </Button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant={reviewLaterOnly ? "default" : "outline"}
              size="sm"
              onClick={handleReviewLaterToggle}
              data-testid="button-review-later-filter-empty"
              className={reviewLaterOnly ? "toggle-elevate toggle-elevated" : "toggle-elevate"}
            >
              <BookmarkCheck className="w-4 h-4 mr-1" />
              後で復習のみ
            </Button>
          </div>
        </div>

        <div className="text-center py-8">
          <p className="text-muted-foreground">
            {reviewLaterOnly 
              ? "「後で復習」マークされた問題がありません" 
              : selectedDifficulty !== null 
                ? `難易度${selectedDifficulty}の問題がありません`
                : selectedCategory 
                  ? `「${selectedCategory}」の問題がありません` 
                  : "問題が見つかりません"}
          </p>
          {(selectedCategory || reviewLaterOnly) && (
            <div className="flex gap-2 justify-center mt-4">
              {reviewLaterOnly && (
                <Button variant="outline" onClick={handleReviewLaterToggle}>
                  全問を表示
                </Button>
              )}
              {selectedCategory && (
                <Button variant="outline" onClick={() => handleCategoryChange(null)}>
                  全分野に戻る
                </Button>
              )}
            </div>
          )}
        </div>
      </div>
    );
  }

  const question = currentQuestion!;

  if (isComplete) {
    const accuracy = answeredCount > 0 ? Math.round((correctCount / answeredCount) * 100) : 0;
    if (subjectId) {
      clearSession(subjectId);
    }

    return (
      <div className="p-6 md:p-8 max-w-3xl mx-auto">
        <Card>
          <CardContent className="p-8 md:p-12 text-center">
            <div className="mx-auto w-20 h-20 bg-chart-2/10 rounded-full flex items-center justify-center mb-6">
              <CheckCircle2 className="w-10 h-10 text-chart-2" />
            </div>
            <h1 className="text-3xl font-bold mb-2" data-testid="text-complete">学習完了!</h1>
            <p className="text-muted-foreground mb-8">
              お疲れ様でした。本日の学習結果です。
            </p>

            <div className="grid grid-cols-3 gap-4 mb-8">
              <div className="p-4 bg-muted/50 rounded-lg">
                <div className="text-3xl font-bold text-primary" data-testid="text-total-count">
                  {answeredCount}
                </div>
                <div className="text-sm text-muted-foreground">回答数</div>
              </div>
              <div className="p-4 bg-muted/50 rounded-lg">
                <div className="text-3xl font-bold text-chart-2" data-testid="text-correct-count">
                  {correctCount}
                </div>
                <div className="text-sm text-muted-foreground">正解数</div>
              </div>
              <div className="p-4 bg-muted/50 rounded-lg">
                <div className="text-3xl font-bold" data-testid="text-accuracy">
                  {accuracy}%
                </div>
                <div className="text-sm text-muted-foreground">正答率</div>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-3 justify-center">
              <Button onClick={handleRestart} variant="outline" data-testid="button-restart">
                <RotateCcw className="w-4 h-4 mr-2" />
                もう一度学習する
              </Button>
              <Link href="/subjects">
                <Button data-testid="button-back-to-subjects">
                  <Home className="w-4 h-4 mr-2" />
                  教科一覧に戻る
                </Button>
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="p-6 md:p-8 pb-16 space-y-6 max-w-3xl mx-auto">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <Link
            href={`/subjects/${subjectId}`}
            className="inline-flex items-center text-sm text-muted-foreground hover:text-foreground mb-2"
          >
            <ArrowLeft className="w-4 h-4 mr-1" />
            {subject.name}
          </Link>
          <h1 className="text-xl font-semibold">
            問題 {currentIndex + 1} / {orderedQuestions!.length}
            {selectedCategory && <span className="text-muted-foreground font-normal ml-2">({selectedCategory})</span>}
            {reviewLaterOnly && <span className="text-muted-foreground font-normal ml-2">(後で復習)</span>}
          </h1>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 text-sm">
            <span className="text-chart-2 font-medium">{correctCount}正解</span>
            <span className="text-muted-foreground">/</span>
            <span className="text-muted-foreground">{answeredCount}回答</span>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={handleEarlyComplete}
            data-testid="button-early-complete"
          >
            <Square className="w-4 h-4 mr-1" />
            一時終了
          </Button>
        </div>
      </div>

      {savedSession && !isResuming && (
        <Card className="border-primary/30 bg-primary/5">
          <CardContent className="p-4">
            <div className="flex items-center justify-between gap-4 flex-wrap">
              <div className="text-sm">
                <p className="font-medium">前回の続きがあります</p>
                <p className="text-muted-foreground">
                  {savedSession.selectedCategory ? `${savedSession.selectedCategory}` : "全問"}
                  {savedSession.reviewLaterOnly ? " (後で復習)" : ""} - 
                  問{savedSession.currentIndex + 1}から再開できます
                </p>
              </div>
              <Button
                onClick={handleResume}
                size="sm"
                data-testid="button-resume"
              >
                <Play className="w-4 h-4 mr-1" />
                続きから
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      <div className="space-y-3">
        {hasCategories && categories && (
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Layers className="w-4 h-4" />
              <span>分野を選択</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {(() => {
                const allAnswered = practiceProgress?.categoryProgress.reduce((sum, c) => sum + c.answered, 0) || 0;
                const allTotal = practiceProgress?.categoryProgress.reduce((sum, c) => sum + c.total, 0) || totalQuestionCount;
                const allCompleted = allAnswered >= allTotal && allTotal > 0;
                const allInProgress = allAnswered > 0 && !allCompleted;
                const nextIndex = (practiceProgress?.lastAnsweredIndex ?? -1) + 1;
                
                return (
                  <Button
                    variant={selectedCategory === null ? "default" : "outline"}
                    size="sm"
                    onClick={() => handleCategoryChange(null)}
                    data-testid="button-category-all"
                    className={selectedCategory === null ? "" : allCompleted ? "border-chart-2 text-chart-2" : allInProgress ? "border-chart-4 text-chart-4" : ""}
                  >
                    全問 ({totalQuestionCount})
                    {selectedCategory === null && nextIndex > 0 && nextIndex < allTotal && (
                      <span className="ml-1 text-xs opacity-75">問{nextIndex + 1}から</span>
                    )}
                  </Button>
                );
              })()}
              {categories.map((cat) => {
                const catProgress = practiceProgress?.categoryProgress.find(c => c.category === cat.category);
                const answered = catProgress?.answered || 0;
                const total = catProgress?.total || cat.count;
                const completed = answered >= total && total > 0;
                const inProgress = answered > 0 && !completed;
                
                return (
                  <Button
                    key={cat.category}
                    variant={selectedCategory === cat.category ? "default" : "outline"}
                    size="sm"
                    onClick={() => handleCategoryChange(cat.category)}
                    data-testid={`button-category-${cat.category}`}
                    className={selectedCategory === cat.category ? "" : completed ? "border-chart-2 text-chart-2" : inProgress ? "border-chart-4 text-chart-4" : ""}
                  >
                    {cat.category} ({cat.count})
                  </Button>
                );
              })}
            </div>
          </div>
        )}

        <div className="space-y-2">
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <span>難易度を選択</span>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              variant={selectedDifficulty === null ? "default" : "outline"}
              size="sm"
              onClick={() => handleDifficultyChange(null)}
              data-testid="button-difficulty-all-main"
            >
              全て
            </Button>
            {Object.entries(DIFFICULTY_LEVELS).map(([level, label]) => (
              <Button
                key={level}
                variant={selectedDifficulty === parseInt(level) ? "default" : "outline"}
                size="sm"
                onClick={() => handleDifficultyChange(parseInt(level))}
                data-testid={`button-difficulty-${level}-main`}
              >
                {level}: {label}
              </Button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant={reviewLaterOnly ? "default" : "outline"}
            size="sm"
            onClick={handleReviewLaterToggle}
            data-testid="button-review-later-filter"
            className={reviewLaterOnly ? "toggle-elevate toggle-elevated" : "toggle-elevate"}
          >
            <BookmarkCheck className="w-4 h-4 mr-1" />
            後で復習のみ
          </Button>
          {reviewLaterOnly && (
            <span className="text-sm text-muted-foreground">
              ({orderedQuestions!.length}問)
            </span>
          )}
        </div>
      </div>

      <Progress value={progressPercent} className="h-2" />

      <Card data-testid={`card-question-${question.id}`}>
        <CardContent className="p-6 md:p-8">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div className="flex items-center gap-2 flex-wrap">
              <Badge variant="secondary">問{currentIndex + 1}</Badge>
              {question.category && (
                <Badge variant="outline">{question.category}</Badge>
              )}
              {(question as any).difficulty && (
                <Badge variant="outline" data-testid="badge-difficulty">
                  難易度: {DIFFICULTY_LEVELS[(question as any).difficulty as keyof typeof DIFFICULTY_LEVELS]}
                </Badge>
              )}
              {(question as any).pageNumber && (
                <Badge variant="outline" data-testid="badge-page-number">
                  P.{(question as any).pageNumber}
                </Badge>
              )}
            </div>
            <Button
              size="icon"
              variant={reviewMarks.includes(question.id) ? "default" : "ghost"}
              onClick={() => toggleReviewMarkMutation.mutate(question.id)}
              disabled={toggleReviewMarkMutation.isPending}
              data-testid="button-toggle-review-mark"
              title={reviewMarks.includes(question.id) ? "復習マークを外す" : "後で復習する"}
            >
              <BookmarkCheck className="w-5 h-5" />
            </Button>
          </div>

          <div className="text-lg md:text-xl font-medium mb-4" data-testid="text-question">
            <MathText key={`q-${question.id}`} text={question.questionText} />
          </div>

          {(() => {
            const images = question.imageUrls?.length ? question.imageUrls : (question.imageUrl ? [question.imageUrl] : []);
            if (images.length === 0) return null;
            return (
              <div className="mb-6 flex flex-wrap gap-3 justify-center">
                {images.map((url, idx) => (
                  <div key={idx} className="border rounded-lg overflow-hidden bg-muted p-2">
                    <ImageLightbox
                      src={url}
                      alt={`問題画像 ${idx + 1}`}
                      thumbnailClassName="max-h-64 object-contain mx-auto"
                      data-testid={`image-question-${idx}`}
                    />
                  </div>
                ))}
              </div>
            );
          })()}

          {question.instruction && (
            <div className="text-sm text-muted-foreground italic mb-4" data-testid="text-instruction">
              <MathText key={`inst-${question.id}`} text={question.instruction} />
            </div>
          )}

          <div className="space-y-3">
            {(() => {
              const labelStyle = (question.choiceLabelStyle as ChoiceLabelStyle) || "alphabet";
              const labels = CHOICE_LABEL_STYLES[labelStyle] || CHOICE_LABEL_STYLES.alphabet;
              
              return question.choices.map((choice, index) => {
                const isSelected = answerState.selectedChoiceIds.includes(choice.id);
                const showResult = answerState.isAnswered;
                const isCorrectChoice = choice.isCorrect;

                let buttonClass = "w-full justify-start text-left p-4 h-auto";
                if (showResult) {
                  if (isCorrectChoice) {
                    buttonClass += " bg-chart-2/10 border-chart-2 text-chart-2";
                  } else if (isSelected && !isCorrectChoice) {
                    buttonClass += " bg-destructive/10 border-destructive text-destructive";
                  }
                } else if (isSelected) {
                  buttonClass += " border-primary bg-primary/5";
                }

                const choiceImageUrl = (choice as any).imageUrl;
                return (
                  <Button
                    key={choice.id}
                    variant="outline"
                    className={buttonClass}
                    onClick={() => handleToggleChoice(choice.id)}
                    disabled={answerState.isAnswered}
                    data-testid={`button-choice-${index}`}
                  >
                    {answerMode === "multiple" && !showResult && (
                      <Checkbox
                        checked={isSelected}
                        className="mr-2"
                        tabIndex={-1}
                        data-testid={`checkbox-choice-${index}`}
                      />
                    )}
                    <span className="mr-3 font-medium shrink-0">
                      {labels[index] || index + 1}.
                    </span>
                    <span className="flex-1 flex flex-col items-start gap-2 min-w-0 break-words whitespace-normal text-wrap">
                      {choice.choiceText && <MathText key={`choice-${choice.id}`} text={choice.choiceText} />}
                      {choiceImageUrl && (
                        <ImageLightbox
                          src={choiceImageUrl}
                          alt={`選択肢 ${labels[index]} の画像`}
                          thumbnailClassName="max-h-24 object-contain rounded"
                        />
                      )}
                    </span>
                    {showResult && isCorrectChoice && (
                      <CheckCircle2 className="w-5 h-5 ml-2 shrink-0" />
                    )}
                    {showResult && isSelected && !isCorrectChoice && (
                      <XCircle className="w-5 h-5 ml-2 shrink-0" />
                    )}
                  </Button>
                );
              });
            })()}
          </div>

          {!answerState.isAnswered && (
            <div className="mt-6 flex justify-center">
              <Button
                onClick={handleSubmitAnswer}
                disabled={answerState.selectedChoiceIds.length === 0}
                className="min-w-32"
                data-testid="button-submit-answer"
              >
                <Send className="w-4 h-4 mr-2" />
                解答する
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      {answerState.isAnswered && (
        <Card
          className={
            answerState.isCorrect
              ? "border-chart-2 bg-chart-2/5"
              : "border-destructive bg-destructive/5"
          }
          data-testid="card-result"
        >
          <CardContent className="p-6">
            <div className="flex items-center gap-3 mb-4">
              {answerState.isCorrect ? (
                <>
                  <CheckCircle2 className="w-6 h-6 text-chart-2" />
                  <span className="text-lg font-semibold text-chart-2" data-testid="text-correct">
                    正解!
                  </span>
                </>
              ) : (
                <>
                  <XCircle className="w-6 h-6 text-destructive" />
                  <span className="text-lg font-semibold text-destructive" data-testid="text-incorrect">
                    不正解
                  </span>
                </>
              )}
            </div>

            {question.explanation && (
              <div className="mb-4">
                <h3 className="font-medium mb-2">解説</h3>
                <div className="text-muted-foreground" data-testid="text-explanation">
                  <MathText key={`exp-${question.id}`} text={question.explanation} />
                </div>
              </div>
            )}

            {(() => {
              const explanationImages = (question as any).explanationImageUrls || [];
              if (explanationImages.length === 0) return null;
              return (
                <div className="mb-4 flex flex-wrap gap-3 justify-center">
                  {explanationImages.map((url: string, idx: number) => (
                    <div key={idx} className="border rounded-lg overflow-hidden bg-muted p-2">
                      <ImageLightbox
                        src={url}
                        alt={`解説画像 ${idx + 1}`}
                        thumbnailClassName="max-h-64 object-contain mx-auto"
                      />
                    </div>
                  ))}
                </div>
              );
            })()}

            {question.referenceUrl && (
              <a
                href={question.referenceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center text-sm text-primary hover:underline"
                data-testid="link-reference"
              >
                <ExternalLink className="w-4 h-4 mr-1" />
                参照リンク
              </a>
            )}
          </CardContent>
        </Card>
      )}

      {answerState.isAnswered && (
        <div className="flex justify-end">
          <Button onClick={handleNext} size="lg" data-testid="button-next">
            {currentIndex + 1 < orderedQuestions!.length ? (
              <>
                次の問題
                <ArrowRight className="w-4 h-4 ml-2" />
              </>
            ) : (
              <>
                結果を見る
                <ArrowRight className="w-4 h-4 ml-2" />
              </>
            )}
          </Button>
        </div>
      )}
    </div>
  );
}
