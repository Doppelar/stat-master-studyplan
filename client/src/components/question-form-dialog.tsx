import { useState, useRef, useEffect, startTransition, useCallback } from "react";
import { useMutation } from "@tanstack/react-query";
import { useForm, useFieldArray } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { insertQuestionSchema, type QuestionWithChoices, CHOICE_LABEL_STYLES, type ChoiceLabelStyle, type AnswerMode, DIFFICULTY_LEVELS } from "@shared/schema";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useUpload } from "@/hooks/use-upload";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { useToast } from "@/hooks/use-toast";
import { Plus, Loader2, X, ImagePlus } from "lucide-react";

const questionFormSchema = insertQuestionSchema.extend({
  choices: z.array(
    z.object({
      choiceText: z.string().default(""),
      imageUrl: z.string().optional(),
      isCorrect: z.boolean().default(false),
    }).refine(
      (data) => data.choiceText.trim() !== "" || (data.imageUrl && data.imageUrl.trim() !== ""),
      { message: "テキストまたは画像のどちらかは必要です" }
    )
  ).min(2, "選択肢は2つ以上必要です"),
  imageUrls: z.array(z.string()).default([]),
  explanationImageUrls: z.array(z.string()).default([]),
}).refine(
  (data) => data.choices.some(c => c.isCorrect),
  { message: "少なくとも1つの正解を選択してください", path: ["choices"] }
);

type QuestionFormData = z.infer<typeof questionFormSchema>;

interface QuestionFormDialogProps {
  subjectId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingQuestion?: QuestionWithChoices | null;
}

export function QuestionFormDialog({
  subjectId,
  open,
  onOpenChange,
  editingQuestion,
}: QuestionFormDialogProps) {
  const { toast } = useToast();
  const [uploadedImageUrls, setUploadedImageUrls] = useState<string[]>([]);
  const [uploadedExplanationImageUrls, setUploadedExplanationImageUrls] = useState<string[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const explanationFileInputRef = useRef<HTMLInputElement>(null);

  const isEditing = !!editingQuestion;

  const form = useForm<QuestionFormData>({
    resolver: zodResolver(questionFormSchema),
    defaultValues: {
      category: "",
      questionNumber: 1,
      title: "",
      questionText: "",
      imageUrl: "",
      imageUrls: [],
      instruction: "",
      choiceLabelStyle: "alphabet" as ChoiceLabelStyle,
      answerMode: "single" as AnswerMode,
      reviewLater: false,
      explanation: "",
      explanationImageUrls: [],
      referenceUrl: "",
      difficulty: undefined,
      pageNumber: undefined,
      choices: [
        { choiceText: "", imageUrl: "", isCorrect: true },
        { choiceText: "", imageUrl: "", isCorrect: false },
      ],
    },
  });

  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: "choices",
  });

  const watchedLabelStyle = form.watch("choiceLabelStyle") as ChoiceLabelStyle;
  const labelArray = CHOICE_LABEL_STYLES[watchedLabelStyle] || CHOICE_LABEL_STYLES.alphabet;

  const { uploadFile, isUploading } = useUpload({});

  const watchedAnswerMode = form.watch("answerMode") as AnswerMode;

  // Reset form when dialog opens with editing question
  useEffect(() => {
    if (open && editingQuestion) {
      const existingImages = editingQuestion.imageUrls?.length ? editingQuestion.imageUrls : (editingQuestion.imageUrl ? [editingQuestion.imageUrl] : []);
      const existingExplanationImages = (editingQuestion as any).explanationImageUrls || [];
      form.reset({
        category: editingQuestion.category || "",
        questionNumber: editingQuestion.questionNumber || 1,
        title: editingQuestion.title || "",
        questionText: editingQuestion.questionText,
        imageUrl: editingQuestion.imageUrl || "",
        imageUrls: existingImages,
        instruction: editingQuestion.instruction || "",
        choiceLabelStyle: (editingQuestion.choiceLabelStyle as ChoiceLabelStyle) || "alphabet",
        answerMode: ((editingQuestion as any).answerMode as AnswerMode) || "single",
        reviewLater: (editingQuestion as any).reviewLater ?? false,
        explanation: editingQuestion.explanation || "",
        explanationImageUrls: existingExplanationImages,
        referenceUrl: editingQuestion.referenceUrl || "",
        difficulty: (editingQuestion as any).difficulty ?? undefined,
        pageNumber: (editingQuestion as any).pageNumber ?? undefined,
        choices: editingQuestion.choices.map((c) => ({
          choiceText: c.choiceText || "",
          imageUrl: (c as any).imageUrl || "",
          isCorrect: c.isCorrect,
        })),
      });
      setUploadedImageUrls(existingImages);
      setUploadedExplanationImageUrls(existingExplanationImages);
    } else if (open && !editingQuestion) {
      form.reset({
        category: "",
        questionNumber: 1,
        title: "",
        questionText: "",
        imageUrl: "",
        imageUrls: [],
        instruction: "",
        choiceLabelStyle: "alphabet",
        answerMode: "single",
        reviewLater: false,
        explanation: "",
        explanationImageUrls: [],
        referenceUrl: "",
        difficulty: undefined,
        pageNumber: undefined,
        choices: [
          { choiceText: "", imageUrl: "", isCorrect: true },
          { choiceText: "", imageUrl: "", isCorrect: false },
        ],
      });
      setUploadedImageUrls([]);
      setUploadedExplanationImageUrls([]);
    }
  }, [open, editingQuestion, form]);

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      toast({
        variant: "destructive",
        title: "エラー",
        description: "画像ファイルを選択してください",
      });
      return;
    }

    try {
      const response = await uploadFile(file);
      if (response && open) {
        const newUrls = [...uploadedImageUrls, response.objectPath];
        setUploadedImageUrls(newUrls);
        form.setValue("imageUrls", newUrls);
        form.setValue("imageUrl", newUrls[0] || "");
        toast({ title: "画像をアップロードしました" });
      }
    } catch (error) {
      if (open) {
        toast({
          variant: "destructive",
          title: "アップロードエラー",
          description: error instanceof Error ? error.message : "画像のアップロードに失敗しました",
        });
      }
    }
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const removeImage = (index: number) => {
    const newUrls = uploadedImageUrls.filter((_, i) => i !== index);
    setUploadedImageUrls(newUrls);
    form.setValue("imageUrls", newUrls);
    form.setValue("imageUrl", newUrls[0] || "");
  };

  const handleExplanationImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      toast({
        variant: "destructive",
        title: "エラー",
        description: "画像ファイルを選択してください",
      });
      return;
    }

    try {
      const response = await uploadFile(file);
      if (response && open) {
        const newUrls = [...uploadedExplanationImageUrls, response.objectPath];
        setUploadedExplanationImageUrls(newUrls);
        form.setValue("explanationImageUrls", newUrls);
        toast({ title: "解説画像をアップロードしました" });
      }
    } catch (error) {
      if (open) {
        toast({
          variant: "destructive",
          title: "アップロードエラー",
          description: error instanceof Error ? error.message : "画像のアップロードに失敗しました",
        });
      }
    }
    if (explanationFileInputRef.current) {
      explanationFileInputRef.current.value = "";
    }
  };

  const removeExplanationImage = (index: number) => {
    const newUrls = uploadedExplanationImageUrls.filter((_, i) => i !== index);
    setUploadedExplanationImageUrls(newUrls);
    form.setValue("explanationImageUrls", newUrls);
  };

  const createMutation = useMutation({
    mutationFn: (data: QuestionFormData) => {
      const choices = data.choices.map((c, i) => ({
        choiceText: c.choiceText,
        imageUrl: c.imageUrl,
        isCorrect: c.isCorrect,
        orderIndex: i,
      }));
      return apiRequest("POST", `/api/subjects/${subjectId}/questions`, {
        questionNumber: data.questionNumber,
        title: data.title,
        questionText: data.questionText,
        imageUrl: data.imageUrl,
        imageUrls: data.imageUrls,
        instruction: data.instruction,
        choiceLabelStyle: data.choiceLabelStyle,
        answerMode: data.answerMode,
        reviewLater: data.reviewLater,
        explanation: data.explanation,
        explanationImageUrls: data.explanationImageUrls,
        referenceUrl: data.referenceUrl,
        category: data.category,
        difficulty: data.difficulty,
        pageNumber: data.pageNumber,
        choices,
      });
    },
    onSuccess: () => {
      resetFormState();
      startTransition(() => {
        queryClient.invalidateQueries({ queryKey: ["/api/subjects", subjectId, "questions"] });
        queryClient.invalidateQueries({ queryKey: ["/api/subjects", subjectId, "categories"] });
        queryClient.invalidateQueries({ queryKey: ["/api/subjects"] });
      });
      toast({ title: "問題を追加しました" });
      onOpenChange(false);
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
        choiceText: c.choiceText,
        imageUrl: c.imageUrl,
        isCorrect: c.isCorrect,
        orderIndex: i,
      }));
      return apiRequest("PUT", `/api/questions/${data.id}`, {
        questionNumber: data.questionNumber,
        title: data.title,
        questionText: data.questionText,
        imageUrl: data.imageUrl,
        imageUrls: data.imageUrls,
        instruction: data.instruction,
        choiceLabelStyle: data.choiceLabelStyle,
        answerMode: data.answerMode,
        reviewLater: data.reviewLater,
        explanation: data.explanation,
        explanationImageUrls: data.explanationImageUrls,
        referenceUrl: data.referenceUrl,
        category: data.category,
        difficulty: data.difficulty,
        pageNumber: data.pageNumber,
        choices,
      });
    },
    onSuccess: () => {
      resetFormState();
      startTransition(() => {
        queryClient.invalidateQueries({ queryKey: ["/api/subjects", subjectId, "questions"] });
        queryClient.invalidateQueries({ queryKey: ["/api/subjects", subjectId, "categories"] });
        queryClient.invalidateQueries({ queryKey: ["/api/subjects"] });
      });
      toast({ title: "問題を更新しました" });
      onOpenChange(false);
    },
    onError: (error: Error) => {
      toast({
        variant: "destructive",
        title: "エラー",
        description: error.message,
      });
    },
  });

  const resetFormState = useCallback(() => {
    setUploadedImageUrls([]);
    setUploadedExplanationImageUrls([]);
  }, []);

  const handleCancel = () => {
    onOpenChange(false);
  };

  const onSubmit = (data: QuestionFormData) => {
    if (createMutation.isPending || updateMutation.isPending) {
      return;
    }
    console.log("[QuestionForm] Submitting:", { isEditing, data });
    if (isEditing && editingQuestion) {
      updateMutation.mutate({ ...data, id: editingQuestion.id });
    } else {
      createMutation.mutate(data);
    }
  };

  const onFormError = (errors: any) => {
    console.error("[QuestionForm] Form validation failed:", errors);
    const errorMessages: string[] = [];
    if (errors.choices) {
      if (Array.isArray(errors.choices)) {
        errors.choices.forEach((choiceError: any, index: number) => {
          if (choiceError) {
            errorMessages.push(`選択肢${index + 1}: ${choiceError.message || JSON.stringify(choiceError)}`);
          }
        });
      } else if (errors.choices.message) {
        errorMessages.push(errors.choices.message);
      }
    }
    Object.keys(errors).forEach(key => {
      if (key !== 'choices' && errors[key]?.message) {
        errorMessages.push(`${key}: ${errors[key].message}`);
      }
    });
    if (errorMessages.length > 0) {
      toast({
        variant: "destructive",
        title: "入力エラー",
        description: errorMessages.join('\n'),
      });
    }
  };

  // Log form errors for debugging
  const formErrors = form.formState.errors;
  if (Object.keys(formErrors).length > 0) {
    console.log("[QuestionForm] Validation errors:", formErrors);
  }

  const isPending = createMutation.isPending || updateMutation.isPending;

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!isPending) {
          onOpenChange(next);
        }
      }}
    >
      <DialogContent className="max-w-2xl max-h-[85dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {isEditing ? "問題を編集" : "新しい問題を追加"}
          </DialogTitle>
          <DialogDescription>
            問題文・選択肢・正解・解説を入力してください。
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit, onFormError)} className="space-y-4">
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

            <div className="grid grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="questionNumber"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>問題番号</FormLabel>
                    <FormControl>
                      <Input
                        type="number"
                        min={1}
                        placeholder="1"
                        data-testid="input-question-number"
                        {...field}
                        value={field.value || ""}
                        onChange={(e) => field.onChange(e.target.value ? parseInt(e.target.value) : undefined)}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="title"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>タイトル（任意）</FormLabel>
                    <FormControl>
                      <Input
                        placeholder="例: 相対度数の計算"
                        data-testid="input-title"
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="difficulty"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>難易度（任意）</FormLabel>
                    <Select
                      value={field.value?.toString() || "_none"}
                      onValueChange={(v) => field.onChange(v === "_none" ? undefined : parseInt(v))}
                    >
                      <FormControl>
                        <SelectTrigger data-testid="select-difficulty">
                          <SelectValue placeholder="難易度を選択" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="_none">未設定</SelectItem>
                        {Object.entries(DIFFICULTY_LEVELS).map(([level, label]) => (
                          <SelectItem key={level} value={level}>
                            {level}: {label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="pageNumber"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>問題集ページ数（任意）</FormLabel>
                    <FormControl>
                      <Input
                        type="number"
                        min={1}
                        placeholder="例: 42"
                        data-testid="input-page-number"
                        {...field}
                        value={field.value || ""}
                        onChange={(e) => field.onChange(e.target.value ? parseInt(e.target.value) : undefined)}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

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
              name="imageUrls"
              render={() => (
                <FormItem>
                  <FormLabel>問題画像（任意・複数可）</FormLabel>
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
                            画像を追加
                          </>
                        )}
                      </Button>
                      <span className="text-sm text-muted-foreground">
                        {uploadedImageUrls.length > 0 ? `${uploadedImageUrls.length}枚の画像` : ""}
                      </span>
                    </div>
                    <div 
                      className="grid grid-cols-2 gap-2"
                      style={{ display: uploadedImageUrls.length > 0 ? 'grid' : 'none' }}
                    >
                      {uploadedImageUrls.map((url, index) => (
                        <div 
                          key={index}
                          className="relative border rounded-lg overflow-hidden bg-muted p-2 group"
                        >
                          <img
                            src={url}
                            alt={`問題画像 ${index + 1}`}
                            className="max-h-32 object-contain mx-auto"
                            data-testid={`image-preview-${index}`}
                            onError={(e) => { e.currentTarget.style.display = 'none'; }}
                          />
                          <Button
                            type="button"
                            variant="destructive"
                            size="icon"
                            className="absolute top-1 right-1 w-6 h-6"
                            onClick={() => removeImage(index)}
                            data-testid={`button-remove-image-${index}`}
                          >
                            <X className="w-3 h-3" />
                          </Button>
                        </div>
                      ))}
                    </div>
                  </div>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="instruction"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>解答方法の指示文（任意）</FormLabel>
                  <FormControl>
                    <Textarea
                      placeholder="例: 次の選択肢から正しいものを1つ選びなさい。"
                      className="min-h-[60px]"
                      data-testid="input-instruction"
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="grid grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="choiceLabelStyle"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>選択肢のラベルスタイル</FormLabel>
                    <Select
                      value={field.value}
                      onValueChange={field.onChange}
                    >
                      <FormControl>
                        <SelectTrigger data-testid="select-choice-label-style">
                          <SelectValue placeholder="ラベルスタイルを選択" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="alphabet">A, B, C, D, E...</SelectItem>
                        <SelectItem value="circleNumber">①, ②, ③, ④, ⑤...</SelectItem>
                        <SelectItem value="number">1, 2, 3, 4, 5...</SelectItem>
                        <SelectItem value="katakana">ア, イ, ウ, エ, オ...</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="answerMode"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>解答形式</FormLabel>
                    <Select
                      value={field.value}
                      onValueChange={(v) => {
                        field.onChange(v);
                        if (v === "single") {
                          const choices = form.getValues("choices");
                          const firstCorrectIndex = choices.findIndex(c => c.isCorrect);
                          choices.forEach((c, i) => {
                            form.setValue(`choices.${i}.isCorrect`, i === (firstCorrectIndex >= 0 ? firstCorrectIndex : 0));
                          });
                        }
                      }}
                    >
                      <FormControl>
                        <SelectTrigger data-testid="select-answer-mode">
                          <SelectValue placeholder="解答形式を選択" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="single">単一選択（1つだけ正解）</SelectItem>
                        <SelectItem value="multiple">複数選択（複数正解可）</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <FormLabel>選択肢</FormLabel>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => append({ choiceText: "", imageUrl: "", isCorrect: false })}
                  data-testid="button-add-choice"
                >
                  <Plus className="w-4 h-4 mr-1" />
                  選択肢を追加
                </Button>
              </div>

              <div className="space-y-2">
                {fields.map((item, index) => (
                  <div
                    key={item.id}
                    className="p-3 rounded-lg border bg-card space-y-2"
                  >
                    <div className="flex items-center gap-2">
                      <FormField
                        control={form.control}
                        name={`choices.${index}.isCorrect`}
                        render={({ field: correctField }) => (
                          <FormItem className="flex items-center">
                            <FormControl>
                              {watchedAnswerMode === "multiple" ? (
                                <Checkbox
                                  checked={correctField.value}
                                  onCheckedChange={(checked) => correctField.onChange(checked)}
                                  data-testid={`checkbox-choice-${index}`}
                                />
                              ) : (
                                <input
                                  type="radio"
                                  name="correctChoice"
                                  checked={correctField.value}
                                  onChange={() => {
                                    fields.forEach((_, i) => {
                                      form.setValue(`choices.${i}.isCorrect`, i === index);
                                    });
                                  }}
                                  className="w-4 h-4 accent-primary"
                                  data-testid={`radio-choice-${index}`}
                                />
                              )}
                            </FormControl>
                          </FormItem>
                        )}
                      />
                      <span className="text-sm font-medium text-muted-foreground w-6 text-center">
                        {labelArray[index] || index + 1}
                      </span>
                      <FormField
                        control={form.control}
                        name={`choices.${index}.choiceText`}
                        render={({ field: choiceField }) => (
                          <FormItem className="flex-1">
                            <FormControl>
                              <Input
                                placeholder={`テキスト（画像がある場合は空欄可）`}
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
                          onClick={() => remove(index)}
                          data-testid={`button-remove-choice-${index}`}
                        >
                          <X className="w-4 h-4" />
                        </Button>
                      )}
                    </div>
                    <FormField
                      control={form.control}
                      name={`choices.${index}.imageUrl`}
                      render={({ field: imageField }) => (
                        <FormItem>
                          <div className="flex items-center gap-2 pl-8">
                            {imageField.value ? (
                              <div className="flex items-center gap-2">
                                <img
                                  src={imageField.value}
                                  alt={`選択肢 ${labelArray[index]} の画像`}
                                  className="h-16 w-auto rounded border object-contain"
                                />
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  onClick={() => imageField.onChange("")}
                                  data-testid={`button-remove-choice-image-${index}`}
                                >
                                  <X className="w-4 h-4" />
                                </Button>
                              </div>
                            ) : (
                              <>
                                <input
                                  type="file"
                                  accept="image/*"
                                  id={`choice-image-${index}`}
                                  className="hidden"
                                  onChange={async (e) => {
                                    const file = e.target.files?.[0];
                                    if (file) {
                                      try {
                                        const response = await uploadFile(file);
                                        if (response && response.objectPath) {
                                          imageField.onChange(response.objectPath);
                                          toast({ title: "選択肢の画像をアップロードしました" });
                                        }
                                      } catch (error) {
                                        toast({
                                          title: "アップロード失敗",
                                          description: "画像のアップロードに失敗しました",
                                          variant: "destructive",
                                        });
                                      }
                                    }
                                    e.target.value = "";
                                  }}
                                  data-testid={`input-choice-image-${index}`}
                                />
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  onClick={() => {
                                    const input = document.getElementById(`choice-image-${index}`);
                                    input?.click();
                                  }}
                                  disabled={isUploading}
                                  data-testid={`button-upload-choice-image-${index}`}
                                >
                                  <ImagePlus className="w-4 h-4 mr-1" />
                                  画像を追加
                                </Button>
                              </>
                            )}
                          </div>
                        </FormItem>
                      )}
                    />
                  </div>
                ))}
              </div>
              <p className="text-sm text-muted-foreground">
                {watchedAnswerMode === "multiple" 
                  ? "正解の選択肢をチェックしてください（複数可）" 
                  : "正解の選択肢をクリックして選択してください"}
              </p>
              {form.formState.errors.choices && (
                <p className="text-sm text-destructive">
                  {form.formState.errors.choices.message || form.formState.errors.choices.root?.message}
                </p>
              )}
            </div>

            <FormField
              control={form.control}
              name="explanation"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>解説（任意）</FormLabel>
                  <FormControl>
                    <Textarea
                      placeholder="正解の解説を入力してください"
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
              name="explanationImageUrls"
              render={() => (
                <FormItem>
                  <FormLabel>解説画像（任意・複数可）</FormLabel>
                  <div className="space-y-3">
                    <input
                      type="file"
                      accept="image/*"
                      ref={explanationFileInputRef}
                      onChange={handleExplanationImageUpload}
                      className="hidden"
                      data-testid="input-explanation-image-upload"
                    />
                    <div className="flex items-center gap-3 flex-wrap">
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => explanationFileInputRef.current?.click()}
                        disabled={isUploading}
                        data-testid="button-upload-explanation-image"
                      >
                        {isUploading ? (
                          <>
                            <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                            アップロード中...
                          </>
                        ) : (
                          <>
                            <ImagePlus className="w-4 h-4 mr-2" />
                            解説画像を追加
                          </>
                        )}
                      </Button>
                      <span className="text-sm text-muted-foreground">
                        {uploadedExplanationImageUrls.length > 0 ? `${uploadedExplanationImageUrls.length}枚の画像` : ""}
                      </span>
                    </div>
                    <div 
                      className="grid grid-cols-2 gap-2"
                      style={{ display: uploadedExplanationImageUrls.length > 0 ? 'grid' : 'none' }}
                    >
                      {uploadedExplanationImageUrls.map((url, index) => (
                        <div 
                          key={index}
                          className="relative border rounded-lg overflow-hidden bg-muted p-2 group"
                        >
                          <img
                            src={url}
                            alt={`解説画像 ${index + 1}`}
                            className="max-h-32 object-contain mx-auto"
                            data-testid={`image-explanation-preview-${index}`}
                            onError={(e) => { e.currentTarget.style.display = 'none'; }}
                          />
                          <Button
                            type="button"
                            variant="destructive"
                            size="icon"
                            className="absolute top-1 right-1 w-6 h-6"
                            onClick={() => removeExplanationImage(index)}
                            data-testid={`button-remove-explanation-image-${index}`}
                          >
                            <X className="w-3 h-3" />
                          </Button>
                        </div>
                      ))}
                    </div>
                  </div>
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
              <Button type="button" variant="outline" onClick={handleCancel}>
                キャンセル
              </Button>
              <Button
                type="submit"
                disabled={isPending}
                data-testid="button-submit-question"
              >
                {isPending ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    保存中...
                  </>
                ) : isEditing ? (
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
  );
}
