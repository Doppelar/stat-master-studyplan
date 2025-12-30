import { useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import type { ProgressStats, SubjectWithStats } from "@shared/schema";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import {
  Target,
  CheckCircle2,
  TrendingUp,
  BookOpen,
  AlertTriangle,
  Star,
} from "lucide-react";

export default function ProgressPage() {
  const { data: stats, isLoading: statsLoading } = useQuery<ProgressStats>({
    queryKey: ["/api/progress/stats"],
  });

  const { data: subjects, isLoading: subjectsLoading } = useQuery<SubjectWithStats[]>({
    queryKey: ["/api/subjects"],
  });

  const isLoading = statsLoading || subjectsLoading;

  if (isLoading) {
    return (
      <div className="p-6 md:p-8 space-y-8 max-w-7xl mx-auto">
        <Skeleton className="h-10 w-48" />
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {[...Array(4)].map((_, i) => (
            <Skeleton key={i} className="h-32" />
          ))}
        </div>
        <Skeleton className="h-64" />
      </div>
    );
  }

  const weakCategories = stats?.categoryStats
    ?.filter((c) => c.total >= 3 && c.accuracy < 70)
    .sort((a, b) => a.accuracy - b.accuracy)
    .slice(0, 5) || [];

  return (
    <div className="p-6 md:p-8 pb-16 space-y-8 max-w-7xl mx-auto">
      <div>
        <h1 className="text-3xl font-bold">進捗状況</h1>
        <p className="text-muted-foreground mt-1">
          学習の進捗と成績を確認しましょう
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              総問題数
            </CardTitle>
            <div className="p-2 bg-chart-4/10 rounded-full">
              <Target className="w-4 h-4 text-chart-4" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold" data-testid="text-total-questions">
              {stats?.totalQuestions || 0}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              解答済み
            </CardTitle>
            <div className="p-2 bg-chart-2/10 rounded-full">
              <CheckCircle2 className="w-4 h-4 text-chart-2" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold" data-testid="text-answered">
              {stats?.totalAnswered || 0}
            </div>
            <Progress
              value={
                stats?.totalQuestions
                  ? (stats.totalAnswered / stats.totalQuestions) * 100
                  : 0
              }
              className="h-1.5 mt-2"
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              正解数
            </CardTitle>
            <div className="p-2 bg-primary/10 rounded-full">
              <CheckCircle2 className="w-4 h-4 text-primary" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold" data-testid="text-correct">
              {stats?.totalCorrect || 0}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              正答率
            </CardTitle>
            <div className="p-2 bg-chart-1/10 rounded-full">
              <TrendingUp className="w-4 h-4 text-chart-1" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold" data-testid="text-accuracy">
              {stats?.accuracyRate ? `${Math.round(stats.accuracyRate)}%` : "---"}
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <BookOpen className="w-5 h-5" />
              教科別進捗
            </CardTitle>
          </CardHeader>
          <CardContent>
            {subjects && subjects.length > 0 ? (
              <div className="space-y-4">
                {subjects.map((subject) => {
                  const accuracy =
                    subject.answeredCount > 0
                      ? Math.round((subject.correctCount / subject.answeredCount) * 100)
                      : 0;
                  const progressPercent =
                    subject.questionCount > 0
                      ? Math.round((subject.answeredCount / subject.questionCount) * 100)
                      : 0;

                  return (
                    <div
                      key={subject.id}
                      className="p-4 border rounded-lg"
                      data-testid={`progress-subject-${subject.id}`}
                    >
                      <div className="flex items-center justify-between gap-4 mb-2">
                        <h3 className="font-medium truncate">{subject.name}</h3>
                        <span className="text-sm text-muted-foreground shrink-0">
                          {subject.answeredCount}/{subject.questionCount}問
                        </span>
                      </div>
                      <Progress value={progressPercent} className="h-2 mb-2" />
                      <div className="flex items-center justify-between text-sm text-muted-foreground">
                        <span>進捗 {progressPercent}%</span>
                        <span className={accuracy >= 70 ? "text-chart-2" : accuracy >= 50 ? "text-chart-4" : "text-destructive"}>
                          正答率 {subject.answeredCount > 0 ? `${accuracy}%` : "---"}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="text-center py-8 text-muted-foreground">
                <BookOpen className="w-12 h-12 mx-auto mb-3 opacity-50" />
                <p>まだ教科がありません</p>
                <Link href="/subjects">
                  <Button variant="ghost">教科を追加する</Button>
                </Link>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <AlertTriangle className="w-5 h-5" />
              苦手分野
            </CardTitle>
          </CardHeader>
          <CardContent>
            {weakCategories.length > 0 ? (
              <div className="space-y-3">
                {weakCategories.map((category, index) => (
                  <div
                    key={category.category}
                    className="flex items-center gap-4 p-3 border rounded-lg"
                    data-testid={`weak-category-${index}`}
                  >
                    <div
                      className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold ${
                        category.accuracy < 40
                          ? "bg-destructive/10 text-destructive"
                          : category.accuracy < 60
                          ? "bg-chart-4/10 text-chart-4"
                          : "bg-chart-4/10 text-chart-4"
                      }`}
                    >
                      {index + 1}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-medium truncate">{category.category}</p>
                      <p className="text-sm text-muted-foreground">
                        {category.correct}/{category.total}問正解
                      </p>
                    </div>
                    <div
                      className={`text-lg font-bold ${
                        category.accuracy < 40
                          ? "text-destructive"
                          : category.accuracy < 60
                          ? "text-chart-4"
                          : "text-chart-4"
                      }`}
                    >
                      {Math.round(category.accuracy)}%
                    </div>
                  </div>
                ))}
              </div>
            ) : stats?.totalAnswered && stats.totalAnswered > 0 ? (
              <div className="text-center py-8 text-muted-foreground">
                <CheckCircle2 className="w-12 h-12 mx-auto mb-3 text-chart-2 opacity-75" />
                <p className="text-chart-2 font-medium">素晴らしい!</p>
                <p>苦手分野はありません</p>
              </div>
            ) : (
              <div className="text-center py-8 text-muted-foreground">
                <AlertTriangle className="w-12 h-12 mx-auto mb-3 opacity-50" />
                <p>学習を進めると苦手分野が表示されます</p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {stats && stats.overcomeQuestionsCount > 0 && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2">
              <Star className="w-5 h-5" />
              克服問題
            </CardTitle>
            <span className="text-2xl font-bold text-chart-2" data-testid="text-overcome-count">
              {stats.overcomeQuestionsCount}問
            </span>
          </CardHeader>
          <CardContent>
            {stats.reviewMarksByCategory && stats.reviewMarksByCategory.length > 0 ? (
              <div className="space-y-3">
                {stats.reviewMarksByCategory.map((item, index) => (
                  <div
                    key={`${item.subjectName}-${item.category}-${index}`}
                    className="flex items-center justify-between gap-4 p-3 border rounded-lg"
                    data-testid={`review-mark-category-${index}`}
                  >
                    <div className="flex-1 min-w-0">
                      <p className="font-medium truncate">{item.subjectName}</p>
                      <p className="text-sm text-muted-foreground truncate">{item.category}</p>
                    </div>
                    <div className="text-lg font-bold text-chart-2 shrink-0">
                      {item.count}問
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-center text-muted-foreground py-4">
                マークされた問題がありません
              </p>
            )}
          </CardContent>
        </Card>
      )}

      {stats?.categoryStats && stats.categoryStats.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>カテゴリ別成績</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {stats.categoryStats.map((category) => (
                <div
                  key={category.category}
                  className="p-4 border rounded-lg"
                  data-testid={`category-${category.category}`}
                >
                  <div className="flex items-center justify-between gap-4 mb-2">
                    <h4 className="font-medium truncate">{category.category}</h4>
                    <span
                      className={`text-lg font-bold ${
                        category.accuracy >= 70
                          ? "text-chart-2"
                          : category.accuracy >= 50
                          ? "text-chart-4"
                          : "text-destructive"
                      }`}
                    >
                      {Math.round(category.accuracy)}%
                    </span>
                  </div>
                  <Progress
                    value={category.accuracy}
                    className={`h-2 ${
                      category.accuracy >= 70
                        ? "[&>div]:bg-chart-2"
                        : category.accuracy >= 50
                        ? "[&>div]:bg-chart-4"
                        : "[&>div]:bg-destructive"
                    }`}
                  />
                  <p className="text-sm text-muted-foreground mt-2">
                    {category.correct}/{category.total}問正解
                  </p>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
