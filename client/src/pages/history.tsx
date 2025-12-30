import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { ja } from "date-fns/locale";
import type { AnswerHistory, Question } from "@shared/schema";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { CheckCircle2, XCircle, Clock, BookOpen } from "lucide-react";
import { MathText } from "@/components/math-text";

type HistoryItem = AnswerHistory & {
  question: Question & { subjectName?: string };
};

export default function HistoryPage() {
  const { data: history, isLoading } = useQuery<HistoryItem[]>({
    queryKey: ["/api/history"],
  });

  const groupedHistory = history?.reduce((acc, item) => {
    const date = format(new Date(item.answeredAt), "yyyy-MM-dd");
    if (!acc[date]) {
      acc[date] = [];
    }
    acc[date].push(item);
    return acc;
  }, {} as Record<string, HistoryItem[]>);

  const sortedDates = groupedHistory ? Object.keys(groupedHistory).sort().reverse() : [];

  if (isLoading) {
    return (
      <div className="p-6 md:p-8 space-y-6 max-w-4xl mx-auto">
        <Skeleton className="h-10 w-48" />
        <div className="space-y-4">
          {[...Array(5)].map((_, i) => (
            <Skeleton key={i} className="h-24" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 md:p-8 pb-16 space-y-6 max-w-4xl mx-auto">
      <div>
        <h1 className="text-3xl font-bold">学習履歴</h1>
        <p className="text-muted-foreground mt-1">
          過去の学習記録を確認できます
        </p>
      </div>

      {sortedDates.length > 0 ? (
        <div className="space-y-6">
          {sortedDates.map((date) => {
            const items = groupedHistory![date];
            const correctCount = items.filter((i) => i.isCorrect).length;
            const totalCount = items.length;

            return (
              <Card key={date} data-testid={`history-date-${date}`}>
                <CardHeader className="pb-3">
                  <div className="flex items-center justify-between gap-4 flex-wrap">
                    <CardTitle className="text-lg flex items-center gap-2">
                      <Clock className="w-5 h-5" />
                      {format(new Date(date), "yyyy年M月d日 (E)", { locale: ja })}
                    </CardTitle>
                    <div className="flex items-center gap-2 text-sm">
                      <Badge variant="secondary">
                        {totalCount}問解答
                      </Badge>
                      <Badge
                        variant="outline"
                        className={
                          correctCount / totalCount >= 0.7
                            ? "border-chart-2 text-chart-2"
                            : correctCount / totalCount >= 0.5
                            ? "border-chart-4 text-chart-4"
                            : "border-destructive text-destructive"
                        }
                      >
                        {correctCount}問正解 ({Math.round((correctCount / totalCount) * 100)}%)
                      </Badge>
                    </div>
                  </div>
                </CardHeader>
                <CardContent>
                  <ScrollArea className="max-h-[400px]">
                    <div className="space-y-2">
                      {items.map((item, index) => (
                        <div
                          key={item.id}
                          className={`flex items-start gap-3 p-3 rounded-lg border ${
                            item.isCorrect
                              ? "bg-chart-2/5 border-chart-2/20"
                              : "bg-destructive/5 border-destructive/20"
                          }`}
                          data-testid={`history-item-${item.id}`}
                        >
                          <div className="shrink-0 mt-0.5">
                            {item.isCorrect ? (
                              <CheckCircle2 className="w-5 h-5 text-chart-2" />
                            ) : (
                              <XCircle className="w-5 h-5 text-destructive" />
                            )}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="text-sm line-clamp-2">
                              <MathText text={item.question.questionText} />
                            </div>
                            <div className="flex items-center gap-2 mt-1 text-xs text-muted-foreground">
                              <span>
                                {format(new Date(item.answeredAt), "HH:mm")}
                              </span>
                              {item.question.category && (
                                <>
                                  <span>|</span>
                                  <span>{item.question.category}</span>
                                </>
                              )}
                              {item.question.subjectName && (
                                <>
                                  <span>|</span>
                                  <span>{item.question.subjectName}</span>
                                </>
                              )}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </ScrollArea>
                </CardContent>
              </Card>
            );
          })}
        </div>
      ) : (
        <Card>
          <CardContent className="p-12 text-center">
            <div className="mx-auto w-16 h-16 bg-muted rounded-full flex items-center justify-center mb-4">
              <BookOpen className="w-8 h-8 text-muted-foreground" />
            </div>
            <h3 className="font-semibold text-lg mb-2">学習履歴がありません</h3>
            <p className="text-muted-foreground">
              問題を解くと、ここに履歴が表示されます
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
