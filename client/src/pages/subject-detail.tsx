import { useState, useRef } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useForm, useFieldArray } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Link, useRoute, useLocation } from "wouter";
import { z } from "zod";
import { insertQuestionSchema, type Subject, type QuestionWithChoices } from "@shared/schema";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useUpload } from "@/hooks/use-upload";
import { useAuth } from "@/lib/auth";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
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
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { useToast } from "@/hooks/use-toast";
import {
  ArrowLeft,
  Plus,
  Loader2,
  Pencil,
  Trash2,
  Play,
  X,
  ImagePlus,
  Image,
} from "lucide-react";

const questionFormSchema = insertQuestionSchema.extend({
  choices: z.array(
    z.object({
      choiceText: z.string().min(1, "選択肢を入力してください"),
      isCorrect: z.boolean().default(false),
    })
  ).min(2, "選択肢は2つ以上必要です"),
  correctIndex: z.number().min(0, "正解を選択してください"),
});

type QuestionFormData = z.infer<typeof questionFormSchema>;

export default function SubjectDetailPage() {
  const [, params] = useRoute("/subjects/:id");
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const { isAdmin } = useAuth();
  const [isAddDialogOpen, setIsAddDialogOpen] = useState(false);
  const [editingQuestion, setEditingQuestion] = useState<QuestionWithChoices | null>(null);
  const [uploadedImageUrl, setUploadedImageUrl] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const subjectId = params?.id;

  const { uploadFile, isUploading } = useUpload({
    onSuccess: (response) => {
      setUploadedImageUrl(response.objectPath);
      form.setValue("imageUrl", response.objectPath);
      toast({ title: "画像をアップロードしました" });
    },
    onError: (error) => {
      toast({
        variant: "destructive",
        title: "アップロードエラー",
        description: error.message,
      });
    },
  });

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (!file.type.startsWith("image/")) {
        toast({
          variant: "destructive",
          title: "エラー",
          description: "画像ファイルを選択してください",
        });
        return;
      }
      await uploadFile(file);
    }
  };

  const { data: subject, isLoading: subjectLoading } = useQuery<Subject>({
    queryKey: ["/api/subjects", subjectId],
    enabled: !!subjectId,
  });

  const { data: questions, isLoading: questionsLoading } = useQuery<QuestionWithChoices[]>({
    queryKey: ["/api/subjects", subjectId, "questions"],
    enabled: !!subjectId,
  });

  const form = useForm<QuestionFormData>({
    resolver: zodResolver(questionFormSchema),
    defaultValues: {
      questionText: "",
      imageUrl: "",
      explanation: "",
      referenceUrl: "",
      category: "",
      choices: [
        { choiceText: "", isCorrect: true },
        { choiceText: "", isCorrect: false },
      ],
      correctIndex: 0,
    },
  });

  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: "choices",
  });

  const createMutation = useMutation({
    mutationFn: (data: QuestionFormData) => {
      const choices = data.choices.map((c, i) => ({
        ...c,
        isCorrect: i === data.correctIndex,
        orderIndex: i,
      }));
      return apiRequest("POST", `/api/subjects/${subjectId}/questions`, {
        ...data,
        choices,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/subjects", subjectId, "questions"] });
      queryClient.invalidateQueries({ queryKey: ["/api/subjects"] });
      setIsAddDialogOpen(false);
      form.reset();
      toast({ title: "問題を追加しました" });
    },
    onError: (error: Error) => {
      toast({
        variant: "destructive",
        title: "エラー",
        description: error.message,
      });
    },
  });

  const updateMutation = useMutation({
    mutationFn: (data: QuestionFormData & { id: string }) => {
      const choices = data.choices.map((c, i) => ({
        ...c,
        isCorrect: i === data.correctIndex,
        orderIndex: i,
      }));
      return apiRequest("PUT", `/api/questions/${data.id}`, {
        ...data,
        choices,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/subjects", subjectId, "questions"] });
      setEditingQuestion(null);
      form.reset();
      toast({ title: "問題を更新しました" });
    },
    onError: (error: Error) => {
      toast({
        variant: "destructive",
        title: "エラー",
        description: error.message,
      });
    },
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

  function openEditDialog(question: QuestionWithChoices) {
    const correctIndex = question.choices.findIndex((c) => c.isCorrect);
    form.reset({
      questionText: question.questionText,
      imageUrl: question.imageUrl || "",
      explanation: question.explanation || "",
      referenceUrl: question.referenceUrl || "",
      category: question.category || "",
      choices: question.choices.map((c) => ({
        choiceText: c.choiceText,
        isCorrect: c.isCorrect,
      })),
      correctIndex: correctIndex >= 0 ? correctIndex : 0,
    });
    setUploadedImageUrl(question.imageUrl || null);
    setEditingQuestion(question);
  }

  function closeDialogs() {
    setIsAddDialogOpen(false);
    setEditingQuestion(null);
    setUploadedImageUrl(null);
    form.reset({
      questionText: "",
      imageUrl: "",
      explanation: "",
      referenceUrl: "",
      category: "",
      choices: [
        { choiceText: "", isCorrect: true },
        { choiceText: "", isCorrect: false },
      ],
      correctIndex: 0,
    });
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  }

  const isLoading = subjectLoading || questionsLoading;
  const isDialogOpen = isAddDialogOpen || !!editingQuestion;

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
    <div className="p-6 md:p-8 space-y-6 max-w-4xl mx-auto">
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

      <div className="flex items-center justify-between gap-4">
        <h2 className="text-xl font-semibold">問題一覧 ({questions?.length || 0}問)</h2>
        {isAdmin && (
          <Button data-testid="button-add-question" onClick={() => setIsAddDialogOpen(true)}>
            <Plus className="w-4 h-4 mr-2" />
            問題を追加
          </Button>
        )}
      </div>

      {isAdmin && (
        <Dialog
          open={isDialogOpen}
          onOpenChange={(open) => {
            if (!open) {
              closeDialogs();
            }
          }}
        >
          <DialogContent 
            key={editingQuestion ? `edit-${editingQuestion.id}` : "add"}
            className="max-w-2xl max-h-[90vh] overflow-y-auto"
          >
            <DialogHeader>
              <DialogTitle>
                {editingQuestion ? "問題を編集" : "新しい問題を追加"}
              </DialogTitle>
            </DialogHeader>
            <Form {...form}>
              <form
                onSubmit={form.handleSubmit((data) => {
                  if (editingQuestion) {
                    updateMutation.mutate({ ...data, id: editingQuestion.id });
                  } else {
                    createMutation.mutate(data);
                  }
                })}
                className="space-y-4"
              >
                <FormField
                  control={form.control}
                  name="questionText"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>問題文</FormLabel>
                      <FormControl>
                        <Textarea
                          placeholder="問題文を入力してください"
                          className="min-h-[100px]"
                          data-testid="input-question-text"
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="imageUrl"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>問題画像（任意）</FormLabel>
                      <div className="space-y-3">
                        <input
                          type="file"
                          accept="image/*"
                          ref={fileInputRef}
                          onChange={handleImageUpload}
                          className="hidden"
                          data-testid="input-image-upload"
                        />
                        <div className="flex items-center gap-3 flex-wrap">
                          <Button
                            type="button"
                            variant="outline"
                            onClick={() => fileInputRef.current?.click()}
                            disabled={isUploading}
                            data-testid="button-upload-image"
                          >
                            {isUploading ? (
                              <>
                                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                                アップロード中...
                              </>
                            ) : (
                              <>
                                <ImagePlus className="w-4 h-4 mr-2" />
                                画像を選択
                              </>
                            )}
                          </Button>
                          {(uploadedImageUrl || field.value) && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => {
                                setUploadedImageUrl(null);
                                field.onChange("");
                                if (fileInputRef.current) {
                                  fileInputRef.current.value = "";
                                }
                              }}
                              data-testid="button-remove-image"
                            >
                              <X className="w-4 h-4 mr-1" />
                              削除
                            </Button>
                          )}
                        </div>
                        {(uploadedImageUrl || field.value) && (
                          <div className="relative border rounded-lg overflow-hidden bg-muted p-2">
                            <img
                              src={uploadedImageUrl || field.value || ""}
                              alt="問題画像プレビュー"
                              className="max-h-48 object-contain mx-auto"
                              data-testid="image-preview"
                            />
                          </div>
                        )}
                      </div>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="category"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>カテゴリ（任意）</FormLabel>
                      <FormControl>
                        <Input
                          placeholder="例: 確率分布"
                          data-testid="input-category"
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <FormLabel>選択肢</FormLabel>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => append({ choiceText: "", isCorrect: false })}
                      data-testid="button-add-choice"
                    >
                      <Plus className="w-4 h-4 mr-1" />
                      選択肢を追加
                    </Button>
                  </div>

                  <FormField
                    control={form.control}
                    name="correctIndex"
                    render={({ field }) => (
                      <FormItem>
                        <FormControl>
                          <RadioGroup
                            value={String(field.value)}
                            onValueChange={(v) => field.onChange(parseInt(v))}
                            className="space-y-2"
                          >
                            {fields.map((item, index) => (
                              <div
                                key={item.id}
                                className="flex items-center gap-2 p-3 rounded-lg border bg-card"
                              >
                                <RadioGroupItem
                                  value={String(index)}
                                  id={`choice-${index}`}
                                  data-testid={`radio-choice-${index}`}
                                />
                                <FormField
                                  control={form.control}
                                  name={`choices.${index}.choiceText`}
                                  render={({ field: choiceField }) => (
                                    <FormItem className="flex-1">
                                      <FormControl>
                                        <Input
                                          placeholder={`選択肢 ${index + 1}`}
                                          data-testid={`input-choice-${index}`}
                                          {...choiceField}
                                        />
                                      </FormControl>
                                      <FormMessage />
                                    </FormItem>
                                  )}
                                />
                                {fields.length > 2 && (
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon"
                                    onClick={() => {
                                      remove(index);
                                      const currentCorrect = form.getValues("correctIndex");
                                      if (index === currentCorrect) {
                                        form.setValue("correctIndex", 0);
                                      } else if (index < currentCorrect) {
                                        form.setValue("correctIndex", currentCorrect - 1);
                                      }
                                    }}
                                    data-testid={`button-remove-choice-${index}`}
                                  >
                                    <X className="w-4 h-4" />
                                  </Button>
                                )}
                              </div>
                            ))}
                          </RadioGroup>
                        </FormControl>
                        <p className="text-sm text-muted-foreground">
                          正解の選択肢をクリックして選択してください
                        </p>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                <FormField
                  control={form.control}
                  name="explanation"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>解説（任意）</FormLabel>
                      <FormControl>
                        <Textarea
                          placeholder="問題の解説を入力"
                          className="min-h-[80px]"
                          data-testid="input-explanation"
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="referenceUrl"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>参照URL（任意）</FormLabel>
                      <FormControl>
                        <Input
                          type="url"
                          placeholder="https://..."
                          data-testid="input-reference-url"
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <div className="flex justify-end gap-2 pt-4">
                  <Button type="button" variant="outline" onClick={closeDialogs}>
                    キャンセル
                  </Button>
                  <Button
                    type="submit"
                    disabled={createMutation.isPending || updateMutation.isPending}
                    data-testid="button-submit-question"
                  >
                    {(createMutation.isPending || updateMutation.isPending) ? (
                      <>
                        <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                        保存中...
                      </>
                    ) : editingQuestion ? (
                      "更新"
                    ) : (
                      "追加"
                    )}
                  </Button>
                </div>
              </form>
            </Form>
          </DialogContent>
        </Dialog>
      )}

      {questions && questions.length > 0 ? (
        <div className="space-y-4">
          {questions.map((question, index) => (
            <Card key={question.id} data-testid={`card-question-${question.id}`}>
              <CardContent className="p-6">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-2 flex-wrap">
                      <span className="text-sm font-medium text-muted-foreground">
                        問{index + 1}
                      </span>
                      {question.category && (
                        <span className="text-xs px-2 py-0.5 bg-muted rounded-full">
                          {question.category}
                        </span>
                      )}
                      {question.imageUrl && (
                        <span className="text-xs px-2 py-0.5 bg-primary/10 text-primary rounded-full flex items-center gap-1">
                          <Image className="w-3 h-3" />
                          画像あり
                        </span>
                      )}
                    </div>
                    <p className="font-medium mb-3">{question.questionText}</p>
                    {question.imageUrl && (
                      <div className="mb-3 border rounded-lg overflow-hidden bg-muted p-2 max-w-xs">
                        <img
                          src={question.imageUrl}
                          alt="問題画像"
                          className="max-h-32 object-contain mx-auto"
                        />
                      </div>
                    )}
                    <div className="space-y-1">
                      {question.choices.map((choice, choiceIndex) => (
                        <div
                          key={choice.id}
                          className={`text-sm flex items-center gap-2 ${
                            choice.isCorrect ? "text-chart-2 font-medium" : "text-muted-foreground"
                          }`}
                        >
                          <span>{String.fromCharCode(65 + choiceIndex)}.</span>
                          <span>{choice.choiceText}</span>
                          {choice.isCorrect && (
                            <span className="text-xs px-1.5 py-0.5 bg-chart-2/10 rounded">
                              正解
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                  {isAdmin && (
                    <div className="flex gap-1 shrink-0">
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => openEditDialog(question)}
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
            <h3 className="font-semibold text-lg mb-2">問題がありません</h3>
            <p className="text-muted-foreground mb-4">
              {isAdmin ? "問題を追加して学習を始めましょう" : "まだ問題が登録されていません"}
            </p>
            {isAdmin && (
              <Button data-testid="button-add-first-question" onClick={() => setIsAddDialogOpen(true)}>
                <Plus className="w-4 h-4 mr-2" />
                問題を追加
              </Button>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
