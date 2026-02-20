import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  FormDescription,
} from "@/components/ui/form";
import {
  Settings, Plus, Trash2, Globe, Cpu, Wand2,
  Save, AlertCircle, Loader2
} from "lucide-react";
import type { LanguageModelConfig } from "@shared/schema";
import { AVAILABLE_MODELS, SUPPORTED_LANGUAGES } from "@shared/schema";

const configFormSchema = z.object({
  languageCode: z.string().min(1, "Select a language"),
  languageName: z.string().min(1, "Language name is required"),
  defaultModel: z.string().min(1, "Select a model"),
  isAutoDetect: z.boolean().default(false),
});

type ConfigFormValues = z.infer<typeof configFormSchema>;

export default function Configuration() {
  const { toast } = useToast();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingConfig, setEditingConfig] = useState<LanguageModelConfig | null>(null);

  const { data: configs, isLoading } = useQuery<LanguageModelConfig[]>({
    queryKey: ["/api/language-configs"],
  });

  const form = useForm<ConfigFormValues>({
    resolver: zodResolver(configFormSchema),
    defaultValues: {
      languageCode: "",
      languageName: "",
      defaultModel: "gpt-5.2",
      isAutoDetect: false,
    },
  });

  const createMutation = useMutation({
    mutationFn: async (data: ConfigFormValues) => {
      const res = await apiRequest("POST", "/api/language-configs", data);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/language-configs"] });
      setDialogOpen(false);
      form.reset();
      toast({ title: "Config saved", description: "Language model configuration added." });
    },
    onError: (error: Error) => {
      toast({ title: "Failed", description: error.message, variant: "destructive" });
    },
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, data }: { id: number; data: Partial<ConfigFormValues> }) => {
      const res = await apiRequest("PATCH", `/api/language-configs/${id}`, data);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/language-configs"] });
      setEditingConfig(null);
      setDialogOpen(false);
      form.reset();
      toast({ title: "Config updated", description: "Language model configuration updated." });
    },
    onError: (error: Error) => {
      toast({ title: "Failed", description: error.message, variant: "destructive" });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: number) => {
      await apiRequest("DELETE", `/api/language-configs/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/language-configs"] });
      toast({ title: "Config removed", description: "Language model configuration deleted." });
    },
    onError: (error: Error) => {
      toast({ title: "Failed", description: error.message, variant: "destructive" });
    },
  });

  const handleOpenCreate = () => {
    setEditingConfig(null);
    form.reset({
      languageCode: "",
      languageName: "",
      defaultModel: "gpt-5.2",
      isAutoDetect: false,
    });
    setDialogOpen(true);
  };

  const handleOpenEdit = (config: LanguageModelConfig) => {
    setEditingConfig(config);
    form.reset({
      languageCode: config.languageCode,
      languageName: config.languageName,
      defaultModel: config.defaultModel,
      isAutoDetect: config.isAutoDetect || false,
    });
    setDialogOpen(true);
  };

  const handleSubmit = (values: ConfigFormValues) => {
    if (editingConfig) {
      updateMutation.mutate({ id: editingConfig.id, data: values });
    } else {
      createMutation.mutate(values);
    }
  };

  const handleLanguageSelect = (code: string) => {
    form.setValue("languageCode", code);
    const lang = SUPPORTED_LANGUAGES.find((l) => l.code === code);
    if (lang) {
      form.setValue("languageName", lang.name);
    }
  };

  const getModelName = (modelId: string) => {
    return AVAILABLE_MODELS.find((m) => m.id === modelId)?.name || modelId;
  };

  const usedLanguages = configs?.map((c) => c.languageCode) || [];
  const availableLanguages = SUPPORTED_LANGUAGES.filter(
    (l) => !usedLanguages.includes(l.code) || editingConfig?.languageCode === l.code
  );

  if (isLoading) {
    return (
      <div className="p-6" data-testid="config-loading">
        <Skeleton className="h-8 w-60 mb-6" />
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-20 w-full rounded-lg" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full" data-testid="config-page">
      <div className="flex items-center justify-between gap-1 px-6 py-4 border-b">
        <div>
          <h1 className="text-xl font-semibold flex items-center gap-2">
            <Settings className="w-5 h-5" />
            Model Configuration
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Set default AI models for each language. When a language is detected, the configured model will be auto-selected.
          </p>
        </div>

        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogTrigger asChild>
            <Button onClick={handleOpenCreate} data-testid="button-add-config">
              <Plus className="w-4 h-4 mr-2" />
              Add Language
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>
                {editingConfig ? "Edit Language Configuration" : "Add Language Configuration"}
              </DialogTitle>
              <DialogDescription>
                Configure which AI model to use by default when this language is detected.
              </DialogDescription>
            </DialogHeader>

            <Form {...form}>
              <form onSubmit={form.handleSubmit(handleSubmit)} className="space-y-4">
                <FormField
                  control={form.control}
                  name="languageCode"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Language</FormLabel>
                      <FormControl>
                        <Select value={field.value} onValueChange={handleLanguageSelect}>
                          <SelectTrigger data-testid="select-config-language">
                            <SelectValue placeholder="Select language" />
                          </SelectTrigger>
                          <SelectContent>
                            {availableLanguages.map((lang) => (
                              <SelectItem key={lang.code} value={lang.code}>
                                {lang.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="defaultModel"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Default Model</FormLabel>
                      <FormControl>
                        <Select value={field.value} onValueChange={field.onChange}>
                          <SelectTrigger data-testid="select-config-model">
                            <SelectValue placeholder="Select model" />
                          </SelectTrigger>
                          <SelectContent>
                            {AVAILABLE_MODELS.filter((m) => m.id !== "gpt-4o-mini-transcribe").map((model) => (
                              <SelectItem key={model.id} value={model.id}>
                                <div>
                                  <span>{model.name}</span>
                                  <span className="text-xs text-muted-foreground ml-2">{model.description}</span>
                                </div>
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </FormControl>
                      <FormDescription>
                        This model will be automatically selected when this language is detected.
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="isAutoDetect"
                  render={({ field }) => (
                    <FormItem className="flex items-center justify-between rounded-lg border p-3">
                      <div>
                        <FormLabel className="text-sm">Auto-select on detection</FormLabel>
                        <FormDescription className="text-xs">
                          Automatically switch to this model when the language is detected.
                        </FormDescription>
                      </div>
                      <FormControl>
                        <Switch
                          checked={field.value}
                          onCheckedChange={field.onChange}
                          data-testid="switch-auto-detect"
                        />
                      </FormControl>
                    </FormItem>
                  )}
                />

                <DialogFooter>
                  <Button
                    type="submit"
                    disabled={createMutation.isPending || updateMutation.isPending}
                    data-testid="button-save-config"
                  >
                    {(createMutation.isPending || updateMutation.isPending) ? (
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    ) : (
                      <Save className="w-4 h-4 mr-2" />
                    )}
                    {editingConfig ? "Update" : "Save"} Configuration
                  </Button>
                </DialogFooter>
              </form>
            </Form>
          </DialogContent>
        </Dialog>
      </div>

      <ScrollArea className="flex-1">
        <div className="p-6 space-y-3">
          {configs && configs.length > 0 ? (
            configs.map((config) => (
              <Card
                key={config.id}
                className="p-4"
                data-testid={`config-card-${config.id}`}
              >
                <div className="flex items-center justify-between gap-4">
                  <div className="flex items-center gap-4">
                    <div className="flex items-center justify-center w-10 h-10 rounded-lg bg-primary/10">
                      <Globe className="w-5 h-5 text-primary" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="font-medium">{config.languageName}</h3>
                        <Badge variant="secondary" className="font-mono text-xs">
                          {config.languageCode}
                        </Badge>
                        {config.isAutoDetect && (
                          <Badge className="text-xs">
                            <Wand2 className="w-3 h-3 mr-1" />
                            Auto
                          </Badge>
                        )}
                      </div>
                      <div className="flex items-center gap-1 mt-1 text-sm text-muted-foreground">
                        <Cpu className="w-3.5 h-3.5" />
                        <span>{getModelName(config.defaultModel)}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleOpenEdit(config)}
                      data-testid={`button-edit-config-${config.id}`}
                    >
                      Edit
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => deleteMutation.mutate(config.id)}
                      data-testid={`button-delete-config-${config.id}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
              </Card>
            ))
          ) : (
            <div className="text-center py-16 text-muted-foreground">
              <Settings className="w-16 h-16 mx-auto mb-4 opacity-20" />
              <h3 className="text-lg font-medium mb-1">No configurations yet</h3>
              <p className="text-sm mb-4">
                Add language-model mappings to auto-select the best model for each language.
              </p>
              <Button onClick={handleOpenCreate} data-testid="button-add-first-config">
                <Plus className="w-4 h-4 mr-2" />
                Add First Language
              </Button>
            </div>
          )}

          {configs && configs.length > 0 && (
            <>
              <Separator className="my-6" />
              <div className="rounded-lg border bg-card/50 p-4">
                <h3 className="text-sm font-medium mb-2 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4" />
                  Available Models
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  {AVAILABLE_MODELS.filter((m) => m.id !== "gpt-4o-mini-transcribe").map((model) => (
                    <div key={model.id} className="flex items-center gap-2 text-sm p-2 rounded-md bg-background">
                      <Cpu className="w-3.5 h-3.5 text-muted-foreground" />
                      <span className="font-medium">{model.name}</span>
                      <span className="text-muted-foreground text-xs">- {model.description}</span>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      </ScrollArea>
    </div>
  );
}
