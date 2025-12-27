import { useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import { useAuth } from "@/lib/auth";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { BookOpen, CheckCircle2, Target, TrendingUp, ArrowRight } from "lucide-react";
import type { SubjectWithStats, ProgressStats } from "@shared/schema";

export default function DashboardPage() {
  const { user } = useAuth();

  const { data: subjects, isLoading: subjectsLoading } = useQuery<SubjectWithStats[]>({
    queryKey: ["/api/subjects"],
  });

  const { data: stats, isLoading: statsLoading } = useQuery<ProgressStats>({
    queryKey: ["/api/progress/stats"],
  });

  const isLoading = subjectsLoading || statsLoading;

  return (
    <div className="p-6 md:p-8 space-y-8 max-w-7xl mx-auto">
      <div>
        <h1 className="text-3xl font-bold" data-testid="text-welcome">
          おかえりなさい、{user?.name}さん
        </h1>
        <p className="text-muted-foreground mt-1">
          今日も学習を頑張りましょう
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {isLoading ? (
          <>
            {[...Array(4)].map((_, i) => (
              <Card key={i}>
                <CardHeader className="flex flex-row items-center justify-between gap-2 pb-2">
                  <Skeleton className="h-4 w-24" />
                  <Skeleton className="h-8 w-8 rounded-full" />
                </CardHeader>
                <CardContent>
                  <Skeleton className="h-8 w-16" />
                </CardContent>
              </Card>
            ))}
          </>
        ) : (
          <>
            <Card>
              <CardHeader className="flex flex-row items-center justify-between gap-2 pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">
                  登録教科数
                </CardTitle>
                <div className="p-2 bg-primary/10 rounded-full">
                  <BookOpen className="w-4 h-4 text-primary" />
                </div>
              </CardHeader>
              <CardContent>
                <div className="text-3xl font-bold" data-testid="text-subject-count">
                  {subjects?.length || 0}
                </div>
              </CardContent>
            </Card>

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
          </>
        )}
      </div>

      <div>
        <div className="flex items-center justify-between gap-4 mb-4">
          <h2 className="text-xl font-semibold">教科一覧</h2>
          <Link href="/subjects">
            <Button variant="ghost" size="sm" data-testid="link-view-all-subjects">
              すべて見る
              <ArrowRight className="w-4 h-4 ml-1" />
            </Button>
          </Link>
        </div>

        {isLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {[...Array(3)].map((_, i) => (
              <Card key={i}>
                <CardContent className="p-6">
                  <Skeleton className="h-6 w-32 mb-2" />
                  <Skeleton className="h-4 w-48" />
                </CardContent>
              </Card>
            ))}
          </div>
        ) : subjects && subjects.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {subjects.slice(0, 6).map((subject) => (
              <Link key={subject.id} href={`/subjects/${subject.id}`}>
                <Card className="hover-elevate cursor-pointer h-full" data-testid={`card-subject-${subject.id}`}>
                  <CardContent className="p-6">
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <h3 className="font-semibold text-lg mb-1">{subject.name}</h3>
                        {subject.description && (
                          <p className="text-sm text-muted-foreground line-clamp-2">
                            {subject.description}
                          </p>
                        )}
                      </div>
                      <div className="p-2 bg-primary/10 rounded-full shrink-0">
                        <BookOpen className="w-5 h-5 text-primary" />
                      </div>
                    </div>
                    <div className="mt-4 flex items-center gap-4 text-sm text-muted-foreground">
                      <span>{subject.questionCount}問</span>
                      <span>正答率 {subject.answeredCount > 0
                        ? `${Math.round((subject.correctCount / subject.answeredCount) * 100)}%`
                        : "---"}</span>
                    </div>
                  </CardContent>
                </Card>
              </Link>
            ))}
          </div>
        ) : (
          <Card>
            <CardContent className="p-12 text-center">
              <div className="mx-auto w-16 h-16 bg-muted rounded-full flex items-center justify-center mb-4">
                <BookOpen className="w-8 h-8 text-muted-foreground" />
              </div>
              <h3 className="font-semibold text-lg mb-2">教科がありません</h3>
              <p className="text-muted-foreground mb-4">
                教科を追加して学習を始めましょう
              </p>
              <Link href="/subjects">
                <Button data-testid="button-add-first-subject">
                  教科を追加する
                </Button>
              </Link>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
