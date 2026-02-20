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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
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
  Save, AlertCircle, Loader2, Server, Link2, Key, Power, PowerOff
} from "lucide-react";
import { SiHuggingface } from "react-icons/si";
import type { LanguageModelConfig, ModelEndpoint } from "@shared/schema";
import { AVAILABLE_MODELS, SUPPORTED_LANGUAGES, MODEL_PROVIDER_TYPES } from "@shared/schema";

interface AggregatedModel {
  id: string;
  name: string;
  description: string;
  provider: string;
  providerName: string;
}

const configFormSchema = z.object({
  languageCode: z.string().min(1, "Select a language"),
  languageName: z.string().min(1, "Language name is required"),
  defaultModel: z.string().min(1, "Select a model"),
  isAutoDetect: z.boolean().default(false),
});

type ConfigFormValues = z.infer<typeof configFormSchema>;

const endpointFormSchema = z.object({
  name: z.string().min(1, "Name is required"),
  providerType: z.string().min(1, "Select a provider type"),
  baseUrl: z.string().url("Must be a valid URL"),
  apiKeyEnvVar: z.string().optional(),
  models: z.string().min(1, "Enter at least one model ID"),
  isEnabled: z.boolean().default(true),
});

type EndpointFormValues = z.infer<typeof endpointFormSchema>;

const PROVIDER_LABELS: Record<string, { label: string; placeholder: string; hint: string }> = {
  openai: {
    label: "OpenAI-compatible",
    placeholder: "https://api.openai.com/v1",
    hint: "Any OpenAI-compatible API endpoint",
  },
  huggingface: {
    label: "Hugging Face",
    placeholder: "https://api-inference.huggingface.co/models/your-model",
    hint: "Hugging Face Inference API or TGI endpoint",
  },
  local: {
    label: "Local Model",
    placeholder: "http://localhost:11434/v1",
    hint: "Ollama, llama.cpp, vLLM, or any local server",
  },
  custom: {
    label: "Custom Endpoint",
    placeholder: "https://your-server.com/v1",
    hint: "Any custom OpenAI-compatible endpoint",
  },
};

function getProviderIcon(type: string) {
  switch (type) {
    case "huggingface": return <SiHuggingface className="w-4 h-4" />;
    case "local": return <Server className="w-4 h-4" />;
    case "openai": return <Cpu className="w-4 h-4" />;
    default: return <Link2 className="w-4 h-4" />;
  }
}

export default function Configuration() {
  const { toast } = useToast();
  const [configDialogOpen, setConfigDialogOpen] = useState(false);
  const [endpointDialogOpen, setEndpointDialogOpen] = useState(false);
  const [editingConfig, setEditingConfig] = useState<LanguageModelConfig | null>(null);
  const [editingEndpoint, setEditingEndpoint] = useState<ModelEndpoint | null>(null);

  const { data: configs, isLoading: configsLoading } = useQuery<LanguageModelConfig[]>({
    queryKey: ["/api/language-configs"],
  });

  const { data: endpoints, isLoading: endpointsLoading } = useQuery<ModelEndpoint[]>({
    queryKey: ["/api/model-endpoints"],
  });

  const { data: allModels } = useQuery<AggregatedModel[]>({
    queryKey: ["/api/available-models"],
  });

  const configForm = useForm<ConfigFormValues>({
    resolver: zodResolver(configFormSchema),
    defaultValues: {
      languageCode: "",
      languageName: "",
      defaultModel: "gpt-5.2",
      isAutoDetect: false,
    },
  });

  const endpointForm = useForm<EndpointFormValues>({
    resolver: zodResolver(endpointFormSchema),
    defaultValues: {
      name: "",
      providerType: "local",
      baseUrl: "",
      apiKeyEnvVar: "",
      models: "",
      isEnabled: true,
    },
  });

  const createConfigMutation = useMutation({
    mutationFn: async (data: ConfigFormValues) => {
      const res = await apiRequest("POST", "/api/language-configs", data);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/language-configs"] });
      setConfigDialogOpen(false);
      configForm.reset();
      toast({ title: "Config saved", description: "Language model configuration added." });
    },
    onError: (error: Error) => {
      toast({ title: "Failed", description: error.message, variant: "destructive" });
    },
  });

  const updateConfigMutation = useMutation({
    mutationFn: async ({ id, data }: { id: number; data: Partial<ConfigFormValues> }) => {
      const res = await apiRequest("PATCH", `/api/language-configs/${id}`, data);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/language-configs"] });
      setEditingConfig(null);
      setConfigDialogOpen(false);
      configForm.reset();
      toast({ title: "Config updated", description: "Language model configuration updated." });
    },
    onError: (error: Error) => {
      toast({ title: "Failed", description: error.message, variant: "destructive" });
    },
  });

  const deleteConfigMutation = useMutation({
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

  const createEndpointMutation = useMutation({
    mutationFn: async (data: EndpointFormValues) => {
      const payload = {
        ...data,
        models: data.models.split(",").map((m) => m.trim()).filter(Boolean),
      };
      const res = await apiRequest("POST", "/api/model-endpoints", payload);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/model-endpoints"] });
      queryClient.invalidateQueries({ queryKey: ["/api/available-models"] });
      setEndpointDialogOpen(false);
      endpointForm.reset();
      toast({ title: "Endpoint added", description: "Model endpoint configured successfully." });
    },
    onError: (error: Error) => {
      toast({ title: "Failed", description: error.message, variant: "destructive" });
    },
  });

  const updateEndpointMutation = useMutation({
    mutationFn: async ({ id, data }: { id: number; data: EndpointFormValues }) => {
      const payload = {
        ...data,
        models: data.models.split(",").map((m) => m.trim()).filter(Boolean),
      };
      const res = await apiRequest("PATCH", `/api/model-endpoints/${id}`, payload);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/model-endpoints"] });
      queryClient.invalidateQueries({ queryKey: ["/api/available-models"] });
      setEditingEndpoint(null);
      setEndpointDialogOpen(false);
      endpointForm.reset();
      toast({ title: "Endpoint updated", description: "Model endpoint updated successfully." });
    },
    onError: (error: Error) => {
      toast({ title: "Failed", description: error.message, variant: "destructive" });
    },
  });

  const deleteEndpointMutation = useMutation({
    mutationFn: async (id: number) => {
      await apiRequest("DELETE", `/api/model-endpoints/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/model-endpoints"] });
      queryClient.invalidateQueries({ queryKey: ["/api/available-models"] });
      toast({ title: "Endpoint removed", description: "Model endpoint deleted." });
    },
    onError: (error: Error) => {
      toast({ title: "Failed", description: error.message, variant: "destructive" });
    },
  });

  const handleOpenCreateConfig = () => {
    setEditingConfig(null);
    configForm.reset({ languageCode: "", languageName: "", defaultModel: "gpt-5.2", isAutoDetect: false });
    setConfigDialogOpen(true);
  };

  const handleOpenEditConfig = (config: LanguageModelConfig) => {
    setEditingConfig(config);
    configForm.reset({
      languageCode: config.languageCode,
      languageName: config.languageName,
      defaultModel: config.defaultModel,
      isAutoDetect: config.isAutoDetect || false,
    });
    setConfigDialogOpen(true);
  };

  const handleSubmitConfig = (values: ConfigFormValues) => {
    if (editingConfig) {
      updateConfigMutation.mutate({ id: editingConfig.id, data: values });
    } else {
      createConfigMutation.mutate(values);
    }
  };

  const handleLanguageSelect = (code: string) => {
    configForm.setValue("languageCode", code);
    const lang = SUPPORTED_LANGUAGES.find((l) => l.code === code);
    if (lang) configForm.setValue("languageName", lang.name);
  };

  const handleOpenCreateEndpoint = () => {
    setEditingEndpoint(null);
    endpointForm.reset({ name: "", providerType: "local", baseUrl: "", apiKeyEnvVar: "", models: "", isEnabled: true });
    setEndpointDialogOpen(true);
  };

  const handleOpenEditEndpoint = (ep: ModelEndpoint) => {
    setEditingEndpoint(ep);
    endpointForm.reset({
      name: ep.name,
      providerType: ep.providerType,
      baseUrl: ep.baseUrl,
      apiKeyEnvVar: ep.apiKeyEnvVar || "",
      models: ep.models.join(", "),
      isEnabled: ep.isEnabled ?? true,
    });
    setEndpointDialogOpen(true);
  };

  const handleSubmitEndpoint = (values: EndpointFormValues) => {
    if (editingEndpoint) {
      updateEndpointMutation.mutate({ id: editingEndpoint.id, data: values });
    } else {
      createEndpointMutation.mutate(values);
    }
  };

  const getModelName = (modelId: string) => {
    const builtin = AVAILABLE_MODELS.find((m) => m.id === modelId);
    if (builtin) return builtin.name;
    const custom = allModels?.find((m) => m.id === modelId);
    return custom?.name || modelId;
  };

  const usedLanguages = configs?.map((c) => c.languageCode) || [];
  const availableLanguages = SUPPORTED_LANGUAGES.filter(
    (l) => !usedLanguages.includes(l.code) || editingConfig?.languageCode === l.code
  );

  const isLoading = configsLoading || endpointsLoading;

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
      <div className="px-6 py-4 border-b">
        <h1 className="text-xl font-semibold flex items-center gap-2">
          <Settings className="w-5 h-5" />
          Configuration
        </h1>
        <p className="text-sm text-muted-foreground mt-0.5">
          Manage model endpoints and language-model mappings.
        </p>
      </div>

      <Tabs defaultValue="endpoints" className="flex-1 flex flex-col">
        <div className="px-6 pt-3">
          <TabsList>
            <TabsTrigger value="endpoints" data-testid="tab-endpoints">
              <Server className="w-4 h-4 mr-2" />
              Model Endpoints
            </TabsTrigger>
            <TabsTrigger value="languages" data-testid="tab-languages">
              <Globe className="w-4 h-4 mr-2" />
              Language Defaults
            </TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="endpoints" className="flex-1 overflow-hidden flex flex-col mt-0">
          <div className="flex items-center justify-between px-6 py-3 border-b">
            <p className="text-sm text-muted-foreground">
              Connect to OpenAI, Hugging Face, local models (Ollama, vLLM), or any custom endpoint.
            </p>
            <Button onClick={handleOpenCreateEndpoint} data-testid="button-add-endpoint">
              <Plus className="w-4 h-4 mr-2" />
              Add Endpoint
            </Button>
          </div>

          <ScrollArea className="flex-1">
            <div className="p-6 space-y-3">
              <Card className="p-4 border-primary/20 bg-primary/5" data-testid="endpoint-builtin">
                <div className="flex items-center justify-between gap-4">
                  <div className="flex items-center gap-4">
                    <div className="flex items-center justify-center w-10 h-10 rounded-lg bg-primary/10">
                      <Cpu className="w-5 h-5 text-primary" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="font-medium">OpenAI (Built-in)</h3>
                        <Badge variant="default" className="text-xs">
                          <Power className="w-3 h-3 mr-1" />
                          Active
                        </Badge>
                      </div>
                      <p className="text-sm text-muted-foreground mt-0.5">
                        Replit AI Integrations — {AVAILABLE_MODELS.filter(m => m.id !== "gpt-4o-mini-transcribe").length} models available
                      </p>
                    </div>
                  </div>
                  <Badge variant="secondary" className="font-mono text-xs">openai</Badge>
                </div>
              </Card>

              {endpoints && endpoints.length > 0 && endpoints.map((ep) => (
                <Card
                  key={ep.id}
                  className={`p-4 ${!ep.isEnabled ? "opacity-60" : ""}`}
                  data-testid={`endpoint-card-${ep.id}`}
                >
                  <div className="flex items-center justify-between gap-4">
                    <div className="flex items-center gap-4">
                      <div className="flex items-center justify-center w-10 h-10 rounded-lg bg-muted">
                        {getProviderIcon(ep.providerType)}
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="font-medium">{ep.name}</h3>
                          <Badge variant={ep.isEnabled ? "default" : "secondary"} className="text-xs">
                            {ep.isEnabled ? <Power className="w-3 h-3 mr-1" /> : <PowerOff className="w-3 h-3 mr-1" />}
                            {ep.isEnabled ? "Active" : "Disabled"}
                          </Badge>
                        </div>
                        <p className="text-sm text-muted-foreground mt-0.5 font-mono truncate max-w-[400px]">
                          {ep.baseUrl}
                        </p>
                        <div className="flex items-center gap-1 mt-1 flex-wrap">
                          {ep.models.map((m) => (
                            <Badge key={m} variant="secondary" className="text-xs font-mono">
                              {m}
                            </Badge>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1">
                      <Badge variant="secondary" className="font-mono text-xs">
                        {PROVIDER_LABELS[ep.providerType]?.label || ep.providerType}
                      </Badge>
                      {ep.apiKeyEnvVar && (
                        <Badge variant="secondary" className="text-xs">
                          <Key className="w-3 h-3 mr-1" />
                          {ep.apiKeyEnvVar}
                        </Badge>
                      )}
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleOpenEditEndpoint(ep)}
                        data-testid={`button-edit-endpoint-${ep.id}`}
                      >
                        Edit
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => deleteEndpointMutation.mutate(ep.id)}
                        data-testid={`button-delete-endpoint-${ep.id}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </div>
                  </div>
                </Card>
              ))}

              {(!endpoints || endpoints.length === 0) && (
                <div className="text-center py-8 text-muted-foreground border rounded-lg bg-card/50">
                  <Server className="w-12 h-12 mx-auto mb-3 opacity-20" />
                  <h3 className="text-sm font-medium mb-1">No custom endpoints yet</h3>
                  <p className="text-xs mb-3">
                    Add local models (Ollama), Hugging Face, or any OpenAI-compatible endpoint.
                  </p>
                </div>
              )}
            </div>
          </ScrollArea>
        </TabsContent>

        <TabsContent value="languages" className="flex-1 overflow-hidden flex flex-col mt-0">
          <div className="flex items-center justify-between px-6 py-3 border-b">
            <p className="text-sm text-muted-foreground">
              Set default AI models for each language. When a language is detected, the configured model will be auto-selected.
            </p>
            <Button onClick={handleOpenCreateConfig} data-testid="button-add-config">
              <Plus className="w-4 h-4 mr-2" />
              Add Language
            </Button>
          </div>

          <ScrollArea className="flex-1">
            <div className="p-6 space-y-3">
              {configs && configs.length > 0 ? (
                configs.map((config) => (
                  <Card key={config.id} className="p-4" data-testid={`config-card-${config.id}`}>
                    <div className="flex items-center justify-between gap-4">
                      <div className="flex items-center gap-4">
                        <div className="flex items-center justify-center w-10 h-10 rounded-lg bg-primary/10">
                          <Globe className="w-5 h-5 text-primary" />
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <h3 className="font-medium">{config.languageName}</h3>
                            <Badge variant="secondary" className="font-mono text-xs">{config.languageCode}</Badge>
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
                        <Button variant="ghost" size="sm" onClick={() => handleOpenEditConfig(config)} data-testid={`button-edit-config-${config.id}`}>
                          Edit
                        </Button>
                        <Button variant="ghost" size="icon" onClick={() => deleteConfigMutation.mutate(config.id)} data-testid={`button-delete-config-${config.id}`}>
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
                  <p className="text-sm mb-4">Add language-model mappings to auto-select the best model for each language.</p>
                  <Button onClick={handleOpenCreateConfig} data-testid="button-add-first-config">
                    <Plus className="w-4 h-4 mr-2" />
                    Add First Language
                  </Button>
                </div>
              )}
            </div>
          </ScrollArea>
        </TabsContent>
      </Tabs>

      <Dialog open={configDialogOpen} onOpenChange={setConfigDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editingConfig ? "Edit Language Configuration" : "Add Language Configuration"}</DialogTitle>
            <DialogDescription>Configure which AI model to use by default when this language is detected.</DialogDescription>
          </DialogHeader>
          <Form {...configForm}>
            <form onSubmit={configForm.handleSubmit(handleSubmitConfig)} className="space-y-4">
              <FormField
                control={configForm.control}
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
                            <SelectItem key={lang.code} value={lang.code}>{lang.name}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={configForm.control}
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
                          {allModels ? (
                            allModels.map((model) => (
                              <SelectItem key={model.id} value={model.id}>
                                <div>
                                  <span>{model.name}</span>
                                  <span className="text-xs text-muted-foreground ml-2">{model.providerName}</span>
                                </div>
                              </SelectItem>
                            ))
                          ) : (
                            AVAILABLE_MODELS.filter((m) => m.id !== "gpt-4o-mini-transcribe").map((model) => (
                              <SelectItem key={model.id} value={model.id}>
                                <span>{model.name}</span>
                              </SelectItem>
                            ))
                          )}
                        </SelectContent>
                      </Select>
                    </FormControl>
                    <FormDescription>This model will be automatically selected when this language is detected.</FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={configForm.control}
                name="isAutoDetect"
                render={({ field }) => (
                  <FormItem className="flex items-center justify-between rounded-lg border p-3">
                    <div>
                      <FormLabel className="text-sm">Auto-select on detection</FormLabel>
                      <FormDescription className="text-xs">Automatically switch to this model when the language is detected.</FormDescription>
                    </div>
                    <FormControl>
                      <Switch checked={field.value} onCheckedChange={field.onChange} data-testid="switch-auto-detect" />
                    </FormControl>
                  </FormItem>
                )}
              />
              <DialogFooter>
                <Button type="submit" disabled={createConfigMutation.isPending || updateConfigMutation.isPending} data-testid="button-save-config">
                  {(createConfigMutation.isPending || updateConfigMutation.isPending) ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Save className="w-4 h-4 mr-2" />}
                  {editingConfig ? "Update" : "Save"} Configuration
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      <Dialog open={endpointDialogOpen} onOpenChange={setEndpointDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{editingEndpoint ? "Edit Model Endpoint" : "Add Model Endpoint"}</DialogTitle>
            <DialogDescription>Connect to a local model server, Hugging Face, or any OpenAI-compatible API.</DialogDescription>
          </DialogHeader>
          <Form {...endpointForm}>
            <form onSubmit={endpointForm.handleSubmit(handleSubmitEndpoint)} className="space-y-4">
              <FormField
                control={endpointForm.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Endpoint Name</FormLabel>
                    <FormControl>
                      <Input placeholder="e.g. Local Ollama, HF Mistral" {...field} data-testid="input-endpoint-name" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={endpointForm.control}
                name="providerType"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Provider Type</FormLabel>
                    <FormControl>
                      <Select value={field.value} onValueChange={field.onChange}>
                        <SelectTrigger data-testid="select-provider-type">
                          <SelectValue placeholder="Select provider" />
                        </SelectTrigger>
                        <SelectContent>
                          {MODEL_PROVIDER_TYPES.map((type) => (
                            <SelectItem key={type} value={type}>
                              <div className="flex items-center gap-2">
                                {getProviderIcon(type)}
                                <span>{PROVIDER_LABELS[type]?.label || type}</span>
                              </div>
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
                control={endpointForm.control}
                name="baseUrl"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Base URL</FormLabel>
                    <FormControl>
                      <Input
                        placeholder={PROVIDER_LABELS[endpointForm.watch("providerType")]?.placeholder || "https://..."}
                        {...field}
                        data-testid="input-endpoint-url"
                      />
                    </FormControl>
                    <FormDescription className="text-xs">
                      {PROVIDER_LABELS[endpointForm.watch("providerType")]?.hint || "API endpoint URL"}
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={endpointForm.control}
                name="apiKeyEnvVar"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>API Key Environment Variable</FormLabel>
                    <FormControl>
                      <Input
                        placeholder="e.g. HF_API_KEY (leave empty if not needed)"
                        {...field}
                        data-testid="input-endpoint-apikey"
                      />
                    </FormControl>
                    <FormDescription className="text-xs">
                      Name of the environment variable containing the API key. Leave empty for local models.
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={endpointForm.control}
                name="models"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Model IDs</FormLabel>
                    <FormControl>
                      <Input
                        placeholder="e.g. llama3.2, mistral-7b, codellama"
                        {...field}
                        data-testid="input-endpoint-models"
                      />
                    </FormControl>
                    <FormDescription className="text-xs">
                      Comma-separated list of model IDs available at this endpoint.
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={endpointForm.control}
                name="isEnabled"
                render={({ field }) => (
                  <FormItem className="flex items-center justify-between rounded-lg border p-3">
                    <div>
                      <FormLabel className="text-sm">Enabled</FormLabel>
                      <FormDescription className="text-xs">Models from this endpoint will appear in the model selector.</FormDescription>
                    </div>
                    <FormControl>
                      <Switch checked={field.value} onCheckedChange={field.onChange} data-testid="switch-endpoint-enabled" />
                    </FormControl>
                  </FormItem>
                )}
              />
              <DialogFooter>
                <Button type="submit" disabled={createEndpointMutation.isPending || updateEndpointMutation.isPending} data-testid="button-save-endpoint">
                  {(createEndpointMutation.isPending || updateEndpointMutation.isPending) ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Save className="w-4 h-4 mr-2" />}
                  {editingEndpoint ? "Update" : "Save"} Endpoint
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
