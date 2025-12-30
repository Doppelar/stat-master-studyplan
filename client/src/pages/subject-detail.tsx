import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Link, useRoute, useLocation } from "wouter";
import { type Subject, type QuestionWithChoices, type ChoiceLabelStyle, CHOICE_LABEL_STYLES } from "@shared/schema";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useAuth } from "@/lib/auth";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { useToast } from "@/hooks/use-toast";
import {
  ArrowLeft,
  Plus,
  Pencil,
  Trash2,
  Play,
  Image,
  Filter,
} from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { QuestionFormDialog } from "@/components/question-form-dialog";
import { MathText } from "@/components/math-text";
import { ImageLightbox } from "@/components/image-lightbox";

export default function SubjectDetailPage() {
  const [, params] = useRoute("/subjects/:id");
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const { isAdmin } = useAuth();
  const [isAddDialogOpen, setIsAddDialogOpen] = useState(false);
  const [editingQuestion, setEditingQuestion] = useState<QuestionWithChoices | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const subjectId = params?.id;

  const { data: subject, isLoading: subjectLoading } = useQuery<Subject>({
    queryKey: ["/api/subjects", subjectId],
    enabled: !!subjectId,
  });

  const { data: questions, isLoading: questionsLoading } = useQuery<QuestionWithChoices[]>({
    queryKey: ["/api/subjects", subjectId, "questions"],
    enabled: !!subjectId,
  });

  const deleteMutation = useMutation({
    mutationFn: (questionId: string) => apiRequest("DELETE", `/api/questions/${questionId}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/subjects", subjectId, "questions"] });
      queryClient.invalidateQueries({ queryKey: ["/api/subjects"] });
      toast({ title: "問題を削除しました" });
    },
    onError: (error: Error) => {
      toast({
        variant: "destructive",
        title: "エラー",
        description: error.message,
      });
    },
  });

  const deleteSubjectMutation = useMutation({
    mutationFn: () => apiRequest("DELETE", `/api/subjects/${subjectId}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/subjects"] });
      setLocation("/subjects");
      toast({ title: "教科を削除しました" });
    },
    onError: (error: Error) => {
      toast({
        variant: "destructive",
        title: "エラー",
        description: error.message,
      });
    },
  });

  const isLoading = subjectLoading || questionsLoading;

  if (isLoading) {
    return (
      <div className="p-6 md:p-8 space-y-6 max-w-4xl mx-auto">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-4 w-64" />
        <div className="space-y-4">
          {[...Array(3)].map((_, i) => (
            <Skeleton key={i} className="h-32 w-full" />
          ))}
        </div>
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

  return (
    <div className="p-6 md:p-8 pb-16 space-y-6 max-w-4xl mx-auto">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <Link href="/subjects" className="inline-flex items-center text-sm text-muted-foreground hover:text-foreground mb-2">
            <ArrowLeft className="w-4 h-4 mr-1" />
            教科一覧
          </Link>
          <h1 className="text-3xl font-bold" data-testid="text-subject-name">{subject.name}</h1>
          {subject.description && (
            <p className="text-muted-foreground mt-1">{subject.description}</p>
          )}
        </div>
        <div className="flex gap-2 flex-wrap">
          <Link href={`/subjects/${subjectId}/practice`}>
            <Button disabled={!questions || questions.length === 0} data-testid="button-start-practice">
              <Play className="w-4 h-4 mr-2" />
              学習開始
            </Button>
          </Link>
          {isAdmin && (
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="outline" data-testid="button-delete-subject">
                  <Trash2 className="w-4 h-4 mr-2" />
                  教科を削除
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>教科を削除しますか？</AlertDialogTitle>
                  <AlertDialogDescription>
                    この操作は元に戻せません。この教科に含まれるすべての問題と学習履歴も削除されます。
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>キャンセル</AlertDialogCancel>
                  <AlertDialogAction
                    onClick={() => deleteSubjectMutation.mutate()}
                    className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                  >
                    削除する
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          )}
        </div>
      </div>

      {(() => {
        const categories = questions 
          ? Array.from(new Set(questions.map(q => q.category).filter((c): c is string => !!c)))
          : [];
        const filteredQuestions = questions?.filter(q => 
          selectedCategory === "all" || q.category === selectedCategory
        ) || [];
        
        return (
          <>
            <div className="flex items-center justify-between gap-4 flex-wrap">
              <div className="flex items-center gap-3 flex-wrap">
                <h2 className="text-xl font-semibold">問題一覧 ({filteredQuestions.length}問)</h2>
                {categories.length > 0 && (
                  <div className="flex items-center gap-2">
                    <Filter className="w-4 h-4 text-muted-foreground" />
                    <Select value={selectedCategory} onValueChange={setSelectedCategory}>
                      <SelectTrigger className="w-40" data-testid="select-category-filter">
                        <SelectValue placeholder="分野を選択" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">すべての分野</SelectItem>
                        {categories.map((category) => (
                          <SelectItem key={category} value={category}>
                            {category}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}
              </div>
              {isAdmin && (
                <Button data-testid="button-add-question" onClick={() => setIsAddDialogOpen(true)}>
                  <Plus className="w-4 h-4 mr-2" />
                  問題を追加
                </Button>
              )}
            </div>

            {filteredQuestions.length > 0 ? (
              <div className="space-y-4">
                {filteredQuestions.map((question) => (
                  <Card key={question.id} data-testid={`card-question-${question.id}`}>
                    <CardContent className="p-6">
                      <div className="flex items-start justify-between gap-4">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 mb-2 flex-wrap">
                            <span className="text-sm font-medium text-muted-foreground">
                              問{question.questionNumber || "?"}
                            </span>
                            {question.title && (
                              <span className="font-medium text-foreground">
                                {question.title}
                              </span>
                            )}
                            {question.category && (
                              <span className="text-xs px-2 py-0.5 bg-muted rounded-full">
                                {question.category}
                              </span>
                            )}
                            {((question.imageUrls && question.imageUrls.length > 0) || question.imageUrl) && (
                              <span className="text-xs px-2 py-0.5 bg-primary/10 text-primary rounded-full flex items-center gap-1">
                                <Image className="w-3 h-3" />
                                画像あり
                              </span>
                            )}
                          </div>
                          <div className="font-medium mb-3"><MathText text={question.questionText} /></div>
                          {(() => {
                            const images = question.imageUrls?.length ? question.imageUrls : (question.imageUrl ? [question.imageUrl] : []);
                            if (images.length === 0) return null;
                            return (
                              <div className="mb-3 flex flex-wrap gap-2">
                                {images.map((url, idx) => (
                                  <div key={idx} className="border rounded-lg overflow-hidden bg-muted p-2 max-w-xs">
                                    <ImageLightbox
                                      src={url}
                                      alt={`問題画像 ${idx + 1}`}
                                      thumbnailClassName="max-h-32 object-contain mx-auto"
                                    />
                                  </div>
                                ))}
                              </div>
                            );
                          })()}
                          <div 
                            className="text-sm text-muted-foreground italic mb-2"
                            style={{ display: question.instruction ? 'block' : 'none' }}
                          >
                            <MathText text={question.instruction} />
                          </div>
                          <div className="space-y-1">
                            {(() => {
                              const labelStyle = (question.choiceLabelStyle as ChoiceLabelStyle) || "alphabet";
                              const labels = CHOICE_LABEL_STYLES[labelStyle] || CHOICE_LABEL_STYLES.alphabet;
                              return question.choices.map((choice, choiceIndex) => {
                                const choiceImageUrl = (choice as any).imageUrl;
                                return (
                                  <div
                                    key={choice.id}
                                    className={`text-sm flex items-start gap-2 ${
                                      choice.isCorrect ? "text-chart-2 font-medium" : "text-muted-foreground"
                                    }`}
                                  >
                                    <span className="shrink-0">{labels[choiceIndex] || choiceIndex + 1}.</span>
                                    <div className="flex flex-col gap-1">
                                      {choice.choiceText && <span><MathText text={choice.choiceText} /></span>}
                                      {choiceImageUrl && (
                                        <ImageLightbox
                                          src={choiceImageUrl}
                                          alt={`選択肢 ${labels[choiceIndex]} の画像`}
                                          thumbnailClassName="max-h-16 object-contain rounded"
                                        />
                                      )}
                                    </div>
                                    {choice.isCorrect && (
                                      <span className="text-xs px-1.5 py-0.5 bg-chart-2/10 rounded shrink-0">
                                        正解
                                      </span>
                                    )}
                                  </div>
                                );
                              });
                            })()}
                          </div>
                          <div 
                            className="mt-4 p-3 rounded-lg bg-muted/50 border"
                            style={{ display: question.explanation || ((question as any).explanationImageUrls?.length > 0) ? 'block' : 'none' }}
                          >
                            <p className="text-xs font-medium text-muted-foreground mb-1">解説</p>
                            <div className="text-sm"><MathText text={question.explanation} /></div>
                            {(() => {
                              const explanationImages = (question as any).explanationImageUrls || [];
                              if (explanationImages.length === 0) return null;
                              return (
                                <div className="mt-2 flex flex-wrap gap-2">
                                  {explanationImages.map((url: string, idx: number) => (
                                    <div key={idx} className="border rounded-lg overflow-hidden bg-muted p-2 max-w-xs">
                                      <ImageLightbox
                                        src={url}
                                        alt={`解説画像 ${idx + 1}`}
                                        thumbnailClassName="max-h-32 object-contain mx-auto"
                                      />
                                    </div>
                                  ))}
                                </div>
                              );
                            })()}
                          </div>
                        </div>
                        {isAdmin && (
                          <div className="flex gap-1 shrink-0">
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => setEditingQuestion(question)}
                              data-testid={`button-edit-question-${question.id}`}
                            >
                              <Pencil className="w-4 h-4" />
                            </Button>
                            <AlertDialog>
                              <AlertDialogTrigger asChild>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  data-testid={`button-delete-question-${question.id}`}
                                >
                                  <Trash2 className="w-4 h-4" />
                                </Button>
                              </AlertDialogTrigger>
                              <AlertDialogContent>
                                <AlertDialogHeader>
                                  <AlertDialogTitle>問題を削除しますか？</AlertDialogTitle>
                                  <AlertDialogDescription>
                                    この操作は元に戻せません。この問題の学習履歴も削除されます。
                                  </AlertDialogDescription>
                                </AlertDialogHeader>
                                <AlertDialogFooter>
                                  <AlertDialogCancel>キャンセル</AlertDialogCancel>
                                  <AlertDialogAction
                                    onClick={() => deleteMutation.mutate(question.id)}
                                    className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                                  >
                                    削除する
                                  </AlertDialogAction>
                                </AlertDialogFooter>
                              </AlertDialogContent>
                            </AlertDialog>
                          </div>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            ) : (
              <Card>
                <CardContent className="p-12 text-center">
                  <div className="mx-auto w-16 h-16 bg-muted rounded-full flex items-center justify-center mb-4">
                    <Plus className="w-8 h-8 text-muted-foreground" />
                  </div>
                  <h3 className="font-semibold text-lg mb-2">
                    {selectedCategory !== "all" ? "該当する問題がありません" : "問題がありません"}
                  </h3>
                  <p className="text-muted-foreground mb-4">
                    {selectedCategory !== "all" 
                      ? "他の分野を選択するか、フィルタを解除してください"
                      : (isAdmin ? "問題を追加して学習を始めましょう" : "まだ問題が登録されていません")}
                  </p>
                  {isAdmin && selectedCategory === "all" && (
                    <Button data-testid="button-add-first-question" onClick={() => setIsAddDialogOpen(true)}>
                      <Plus className="w-4 h-4 mr-2" />
                      問題を追加
                    </Button>
                  )}
                </CardContent>
              </Card>
            )}
          </>
        );
      })()}

      {isAdmin && subjectId && (
        <QuestionFormDialog
          subjectId={subjectId}
          open={isAddDialogOpen}
          onOpenChange={setIsAddDialogOpen}
          editingQuestion={null}
        />
      )}

      {isAdmin && subjectId && editingQuestion && (
        <QuestionFormDialog
          subjectId={subjectId}
          open={!!editingQuestion}
          onOpenChange={(open) => {
            if (!open) setEditingQuestion(null);
          }}
          editingQuestion={editingQuestion}
        />
      )}
    </div>
  );
}
