import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Link } from "wouter";
import { insertSubjectSchema, type InsertSubject, type SubjectWithStats } from "@shared/schema";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useAuth } from "@/lib/auth";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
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
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { BookOpen, Plus, Loader2, Settings, Play, Trash2, Copy, Eye, EyeOff } from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export default function SubjectsPage() {
  const { toast } = useToast();
  const { isAdmin } = useAuth();
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [copyFromSubjectId, setCopyFromSubjectId] = useState<string>("");

  const { data: subjects, isLoading } = useQuery<SubjectWithStats[]>({
    queryKey: ["/api/subjects"],
  });

  const form = useForm<InsertSubject>({
    resolver: zodResolver(insertSubjectSchema),
    defaultValues: {
      name: "",
      description: "",
    },
  });

  const createMutation = useMutation({
    mutationFn: (data: InsertSubject) => apiRequest("POST", "/api/subjects", data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/subjects"] });
      setIsDialogOpen(false);
      form.reset();
      setCopyFromSubjectId("");
      toast({ title: "教科を追加しました" });
    },
    onError: (error: Error) => {
      toast({
        variant: "destructive",
        title: "エラー",
        description: error.message,
      });
    },
  });

  const copyMutation = useMutation({
    mutationFn: (data: { sourceId: string; name: string; description?: string }) =>
      apiRequest("POST", `/api/subjects/${data.sourceId}/copy`, {
        name: data.name,
        description: data.description,
      }),
    onSuccess: (response: any) => {
      queryClient.invalidateQueries({ queryKey: ["/api/subjects"] });
      setIsDialogOpen(false);
      form.reset();
      setCopyFromSubjectId("");
      toast({ 
        title: "教科をコピーしました",
        description: response.message,
      });
    },
    onError: (error: Error) => {
      toast({
        variant: "destructive",
        title: "エラー",
        description: error.message,
      });
    },
  });

  const handleSubmit = (data: InsertSubject) => {
    if (copyFromSubjectId && copyFromSubjectId !== "__none__") {
      copyMutation.mutate({
        sourceId: copyFromSubjectId,
        name: data.name,
        description: data.description,
      });
    } else {
      createMutation.mutate(data);
    }
  };

  const handleDialogChange = (open: boolean) => {
    setIsDialogOpen(open);
    if (!open) {
      form.reset();
      setCopyFromSubjectId("");
    }
  };

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiRequest("DELETE", `/api/subjects/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/subjects"] });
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

  const visibilityMutation = useMutation({
    mutationFn: ({ id, isPublic }: { id: string; isPublic: boolean }) =>
      apiRequest("PATCH", `/api/subjects/${id}/visibility`, { isPublic }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/subjects"] });
      toast({ title: "公開設定を変更しました" });
    },
    onError: (error: Error) => {
      toast({
        variant: "destructive",
        title: "エラー",
        description: error.message,
      });
    },
  });

  return (
    <div className="p-6 md:p-8 pb-16 space-y-6 max-w-7xl mx-auto">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-3xl font-bold">教科一覧</h1>
          <p className="text-muted-foreground mt-1">
            学習する教科を選択してください
          </p>
        </div>
        {isAdmin && (
          <Dialog open={isDialogOpen} onOpenChange={handleDialogChange}>
            <DialogTrigger asChild>
              <Button data-testid="button-add-subject">
                <Plus className="w-4 h-4 mr-2" />
                教科を追加
              </Button>
            </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>新しい教科を追加</DialogTitle>
            </DialogHeader>
            <Form {...form}>
              <form
                onSubmit={form.handleSubmit(handleSubmit)}
                className="space-y-4"
              >
                {subjects && subjects.length > 0 && (
                  <div className="space-y-2">
                    <label className="text-sm font-medium">コピー元（任意）</label>
                    <Select value={copyFromSubjectId} onValueChange={setCopyFromSubjectId}>
                      <SelectTrigger data-testid="select-copy-from">
                        <SelectValue placeholder="新規作成（コピーしない）" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="__none__">新規作成（コピーしない）</SelectItem>
                        {subjects.map((s) => (
                          <SelectItem key={s.id} value={s.id}>
                            <div className="flex items-center gap-2">
                              <Copy className="w-3 h-3" />
                              {s.name} ({s.questionCount}問)
                            </div>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {copyFromSubjectId && copyFromSubjectId !== "__none__" && (
                      <p className="text-xs text-muted-foreground">
                        選択した教科の問題がすべてコピーされます
                      </p>
                    )}
                  </div>
                )}
                <FormField
                  control={form.control}
                  name="name"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>教科名</FormLabel>
                      <FormControl>
                        <Input
                          placeholder="例: 統計検定2級CBT"
                          data-testid="input-subject-name"
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="description"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>説明（任意）</FormLabel>
                      <FormControl>
                        <Textarea
                          placeholder="この教科の説明を入力"
                          data-testid="input-subject-description"
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <div className="flex justify-end gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => handleDialogChange(false)}
                  >
                    キャンセル
                  </Button>
                  <Button
                    type="submit"
                    disabled={createMutation.isPending || copyMutation.isPending}
                    data-testid="button-submit-subject"
                  >
                    {(createMutation.isPending || copyMutation.isPending) ? (
                      <>
                        <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                        {copyFromSubjectId && copyFromSubjectId !== "__none__" ? "コピー中..." : "追加中..."}
                      </>
                    ) : (
                      copyFromSubjectId && copyFromSubjectId !== "__none__" ? "コピーして作成" : "追加"
                    )}
                  </Button>
                </div>
              </form>
            </Form>
          </DialogContent>
        </Dialog>
        )}
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[...Array(6)].map((_, i) => (
            <Card key={i}>
              <CardContent className="p-6">
                <Skeleton className="h-6 w-32 mb-2" />
                <Skeleton className="h-4 w-48 mb-4" />
                <Skeleton className="h-4 w-24" />
              </CardContent>
            </Card>
          ))}
        </div>
      ) : subjects && subjects.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {subjects.map((subject) => (
            <Card key={subject.id} className="group" data-testid={`card-subject-${subject.id}`}>
              <CardContent className="p-6">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1 flex-wrap">
                      <h3 className="font-semibold text-lg truncate">{subject.name}</h3>
                      {isAdmin && !subject.isPublic && (
                        <Badge variant="secondary" className="text-xs">
                          <EyeOff className="w-3 h-3 mr-1" />
                          非公開
                        </Badge>
                      )}
                    </div>
                    {subject.description && (
                      <p className="text-sm text-muted-foreground line-clamp-2 mb-4">
                        {subject.description}
                      </p>
                    )}
                  </div>
                  <div className="p-2 bg-primary/10 rounded-full shrink-0">
                    <BookOpen className="w-5 h-5 text-primary" />
                  </div>
                </div>

                <div className="flex items-center gap-4 text-sm text-muted-foreground mb-4">
                  <span>{subject.questionCount}問</span>
                  <span>
                    正答率{" "}
                    {subject.answeredCount > 0
                      ? `${Math.round((subject.correctCount / subject.answeredCount) * 100)}%`
                      : "---"}
                  </span>
                </div>

                {isAdmin && (
                  <div className="flex items-center justify-between mb-3 py-2 px-3 bg-muted/50 rounded-md">
                    <div className="flex items-center gap-2 text-sm">
                      {subject.isPublic ? (
                        <Eye className="w-4 h-4 text-muted-foreground" />
                      ) : (
                        <EyeOff className="w-4 h-4 text-muted-foreground" />
                      )}
                      <span className="text-muted-foreground">
                        {subject.isPublic ? "公開中" : "非公開"}
                      </span>
                    </div>
                    <Switch
                      checked={subject.isPublic}
                      onCheckedChange={(checked) =>
                        visibilityMutation.mutate({ id: subject.id, isPublic: checked })
                      }
                      disabled={visibilityMutation.isPending}
                      data-testid={`switch-visibility-${subject.id}`}
                    />
                  </div>
                )}

                <div className="flex gap-2">
                  <Link href={`/subjects/${subject.id}/practice`} className="flex-1">
                    <Button
                      className="w-full"
                      disabled={subject.questionCount === 0}
                      data-testid={`button-practice-${subject.id}`}
                    >
                      <Play className="w-4 h-4 mr-2" />
                      学習開始
                    </Button>
                  </Link>
                  <Link href={`/subjects/${subject.id}`}>
                    <Button
                      variant="outline"
                      size="icon"
                      data-testid={`button-manage-${subject.id}`}
                    >
                      <Settings className="w-4 h-4" />
                    </Button>
                  </Link>
                  {isAdmin && (
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button
                          variant="outline"
                          size="icon"
                          data-testid={`button-delete-subject-${subject.id}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>教科を削除しますか？</AlertDialogTitle>
                          <AlertDialogDescription>
                            「{subject.name}」を削除すると、この教科に含まれるすべての問題と学習履歴も削除されます。この操作は元に戻せません。
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>キャンセル</AlertDialogCancel>
                          <AlertDialogAction
                            onClick={() => deleteMutation.mutate(subject.id)}
                            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                          >
                            削除する
                          </AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}

          {isAdmin && (
            <Dialog open={isDialogOpen} onOpenChange={handleDialogChange}>
              <DialogTrigger asChild>
                <Card className="border-dashed hover-elevate cursor-pointer" data-testid="card-add-subject">
                  <CardContent className="p-6 flex flex-col items-center justify-center min-h-[200px] text-center">
                    <div className="w-12 h-12 bg-muted rounded-full flex items-center justify-center mb-4">
                      <Plus className="w-6 h-6 text-muted-foreground" />
                    </div>
                    <p className="font-medium">新しい教科を追加</p>
                    <p className="text-sm text-muted-foreground mt-1">
                      クリックして教科を作成
                    </p>
                  </CardContent>
                </Card>
              </DialogTrigger>
            </Dialog>
          )}
        </div>
      ) : (
        <Card>
          <CardContent className="p-12 text-center">
            <div className="mx-auto w-16 h-16 bg-muted rounded-full flex items-center justify-center mb-4">
              <BookOpen className="w-8 h-8 text-muted-foreground" />
            </div>
            <h3 className="font-semibold text-lg mb-2">教科がありません</h3>
            <p className="text-muted-foreground mb-4">
              {isAdmin ? "最初の教科を追加して学習を始めましょう" : "まだ教科が登録されていません"}
            </p>
            {isAdmin && (
              <Dialog open={isDialogOpen} onOpenChange={handleDialogChange}>
                <DialogTrigger asChild>
                  <Button data-testid="button-add-first-subject">
                    <Plus className="w-4 h-4 mr-2" />
                    教科を追加
                  </Button>
                </DialogTrigger>
              </Dialog>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
