import { useState, useRef, useCallback, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Upload, Play, Pause, FileText, Mic, Video, Globe, Wand2, Download,
  Save, RotateCcw, CheckCircle2, AlertCircle, Loader2, FileJson,
  ChevronDown, Copy, Volume2
} from "lucide-react";
import type { Project, TranscriptionSegment, LanguageModelConfig, Linguist } from "@shared/schema";
import { AVAILABLE_MODELS, SUPPORTED_LANGUAGES } from "@shared/schema";

interface AggregatedModel {
  id: string;
  name: string;
  description: string;
  provider: string;
  providerName: string;
}

interface WorkspaceProps {
  projectId?: number;
}

export default function Workspace({ projectId }: WorkspaceProps) {
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const textInputRef = useRef<HTMLTextAreaElement>(null);
  const [selectedModel, setSelectedModel] = useState("gpt-5.2");
  const [inputMode, setInputMode] = useState<"upload" | "text">("upload");
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [textInput, setTextInput] = useState("");
  const [processingProgress, setProcessingProgress] = useState(0);
  const [isProcessing, setIsProcessing] = useState(false);
  const [activeProjectId, setActiveProjectId] = useState<number | undefined>(projectId);
  const [mediaPreview, setMediaPreview] = useState<string | null>(null);

  const { data: project, isLoading: projectLoading } = useQuery<Project>({
    queryKey: ["/api/projects", activeProjectId],
    enabled: !!activeProjectId,
  });

  const { data: segments, isLoading: segmentsLoading } = useQuery<TranscriptionSegment[]>({
    queryKey: ["/api/projects", activeProjectId, "segments"],
    enabled: !!activeProjectId,
  });

  const { data: configs } = useQuery<LanguageModelConfig[]>({
    queryKey: ["/api/language-configs"],
  });

  const { data: allModels } = useQuery<AggregatedModel[]>({
    queryKey: ["/api/available-models"],
  });

  useEffect(() => {
    if (project?.detectedLanguage && configs) {
      const config = configs.find(
        (c) => c.languageCode === project.detectedLanguage && c.isAutoDetect
      );
      if (config) {
        setSelectedModel(config.defaultModel);
      }
    }
  }, [project?.detectedLanguage, configs]);

  const processMediaMutation = useMutation({
    mutationFn: async (formData: FormData) => {
      setIsProcessing(true);
      setProcessingProgress(10);
      const res = await fetch("/api/projects/process", {
        method: "POST",
        body: formData,
      });
      if (!res.ok) {
        const text = await res.text();
        throw new Error(text || "Processing failed");
      }
      setProcessingProgress(100);
      return res.json();
    },
    onSuccess: (data) => {
      setActiveProjectId(data.projectId);
      queryClient.invalidateQueries({ queryKey: ["/api/projects"] });
      queryClient.invalidateQueries({ queryKey: ["/api/projects", data.projectId] });
      queryClient.invalidateQueries({ queryKey: ["/api/projects", data.projectId, "segments"] });
      toast({ title: "Processing complete", description: "Media has been transcribed successfully." });
      setIsProcessing(false);
      setProcessingProgress(0);
    },
    onError: (error: Error) => {
      toast({ title: "Processing failed", description: error.message, variant: "destructive" });
      setIsProcessing(false);
      setProcessingProgress(0);
    },
  });

  const processTextMutation = useMutation({
    mutationFn: async (payload: { text: string; model: string }) => {
      setIsProcessing(true);
      setProcessingProgress(10);
      const res = await apiRequest("POST", "/api/projects/process-text", payload);
      setProcessingProgress(100);
      return res.json();
    },
    onSuccess: (data) => {
      setActiveProjectId(data.projectId);
      queryClient.invalidateQueries({ queryKey: ["/api/projects"] });
      queryClient.invalidateQueries({ queryKey: ["/api/projects", data.projectId] });
      queryClient.invalidateQueries({ queryKey: ["/api/projects", data.projectId, "segments"] });
      toast({ title: "Text processed", description: "Language detected and text analyzed." });
      setIsProcessing(false);
      setProcessingProgress(0);
    },
    onError: (error: Error) => {
      toast({ title: "Processing failed", description: error.message, variant: "destructive" });
      setIsProcessing(false);
      setProcessingProgress(0);
    },
  });

  const updateSegmentMutation = useMutation({
    mutationFn: async ({ segmentId, editedText }: { segmentId: number; editedText: string }) => {
      const res = await apiRequest("PATCH", `/api/segments/${segmentId}`, { editedText });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/projects", activeProjectId, "segments"] });
    },
  });

  const exportMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/projects/${activeProjectId}/export`);
      if (!res.ok) throw new Error("Export failed");
      return res.json();
    },
    onSuccess: (data) => {
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${project?.name || "export"}-artifact.json`;
      a.click();
      URL.revokeObjectURL(url);
      toast({ title: "Exported", description: "JSON artifact downloaded successfully." });
    },
    onError: (error: Error) => {
      toast({ title: "Export failed", description: error.message, variant: "destructive" });
    },
  });

  const handleFileSelect = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setUploadedFile(file);
      if (file.type.startsWith("audio/") || file.type.startsWith("video/")) {
        setMediaPreview(URL.createObjectURL(file));
      }
    }
  }, []);

  const handleProcess = useCallback(() => {
    if (inputMode === "upload" && uploadedFile) {
      const formData = new FormData();
      formData.append("file", uploadedFile);
      formData.append("model", selectedModel);
      processMediaMutation.mutate(formData);
    } else if (inputMode === "text" && textInput.trim()) {
      processTextMutation.mutate({ text: textInput, model: selectedModel });
    }
  }, [inputMode, uploadedFile, textInput, selectedModel]);

  const handleAutoDetectModel = useCallback(() => {
    if (project?.detectedLanguage && configs) {
      const config = configs.find((c) => c.languageCode === project.detectedLanguage);
      if (config) {
        setSelectedModel(config.defaultModel);
        toast({ title: "Model auto-selected", description: `${config.defaultModel} set for ${config.languageName}` });
      }
    }
  }, [project, configs]);

  const getSourceIcon = (type?: string) => {
    switch (type) {
      case "audio": return <Mic className="w-4 h-4" />;
      case "video": return <Video className="w-4 h-4" />;
      default: return <FileText className="w-4 h-4" />;
    }
  };

  const getLanguageName = (code?: string | null) => {
    if (!code) return "Unknown";
    return SUPPORTED_LANGUAGES.find((l) => l.code === code)?.name || code;
  };

  return (
    <div className="flex flex-col h-full" data-testid="workspace-page">
      <div className="flex items-center justify-between gap-1 px-6 py-3 border-b bg-card/50">
        <div className="flex items-center gap-3">
          <h1 className="text-lg font-semibold">
            {project ? project.name : "New Workspace"}
          </h1>
          {project && (
            <div className="flex items-center gap-2">
              <Badge variant="secondary">
                {getSourceIcon(project.sourceType)}
                <span className="ml-1">{project.sourceType}</span>
              </Badge>
              {project.detectedLanguage && (
                <Badge variant="secondary">
                  <Globe className="w-3 h-3 mr-1" />
                  {getLanguageName(project.detectedLanguage)}
                </Badge>
              )}
              <Badge variant={project.status === "completed" ? "default" : "secondary"}>
                {project.status === "completed" ? (
                  <CheckCircle2 className="w-3 h-3 mr-1" />
                ) : project.status === "processing" ? (
                  <Loader2 className="w-3 h-3 mr-1 animate-spin" />
                ) : (
                  <AlertCircle className="w-3 h-3 mr-1" />
                )}
                {project.status}
              </Badge>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2">
          <Select value={selectedModel} onValueChange={setSelectedModel}>
            <SelectTrigger className="w-[240px]" data-testid="select-model">
              <SelectValue placeholder="Select model" />
            </SelectTrigger>
            <SelectContent>
              {allModels && allModels.length > 0 ? (
                (() => {
                  const grouped = allModels.reduce<Record<string, AggregatedModel[]>>((acc, m) => {
                    if (!acc[m.providerName]) acc[m.providerName] = [];
                    acc[m.providerName].push(m);
                    return acc;
                  }, {});
                  return Object.entries(grouped).map(([provider, models]) => (
                    <div key={provider}>
                      <div className="px-2 py-1.5 text-xs font-semibold text-muted-foreground">{provider}</div>
                      {models.map((model) => (
                        <SelectItem key={model.id} value={model.id} data-testid={`model-option-${model.id}`}>
                          <div className="flex flex-col">
                            <span className="text-sm">{model.name}</span>
                            <span className="text-xs text-muted-foreground">{model.description}</span>
                          </div>
                        </SelectItem>
                      ))}
                    </div>
                  ));
                })()
              ) : (
                AVAILABLE_MODELS.filter((m) => m.id !== "gpt-4o-mini-transcribe").map((model) => (
                  <SelectItem key={model.id} value={model.id} data-testid={`model-option-${model.id}`}>
                    <div className="flex flex-col">
                      <span className="text-sm">{model.name}</span>
                      <span className="text-xs text-muted-foreground">{model.description}</span>
                    </div>
                  </SelectItem>
                ))
              )}
            </SelectContent>
          </Select>

          {project?.detectedLanguage && (
            <Button
              variant="secondary"
              size="sm"
              onClick={handleAutoDetectModel}
              data-testid="button-auto-detect-model"
            >
              <Wand2 className="w-3.5 h-3.5 mr-1" />
              Auto
            </Button>
          )}

          {activeProjectId && segments && segments.length > 0 && (
            <Button
              variant="default"
              size="sm"
              onClick={() => exportMutation.mutate()}
              disabled={exportMutation.isPending}
              data-testid="button-export-json"
            >
              {exportMutation.isPending ? (
                <Loader2 className="w-3.5 h-3.5 mr-1 animate-spin" />
              ) : (
                <Download className="w-3.5 h-3.5 mr-1" />
              )}
              Export JSON
            </Button>
          )}
        </div>
      </div>

      {isProcessing && (
        <div className="px-6 py-2 bg-primary/5">
          <div className="flex items-center gap-3">
            <Loader2 className="w-4 h-4 animate-spin text-primary" />
            <span className="text-sm text-muted-foreground">Processing media...</span>
            <Progress value={processingProgress} className="flex-1 h-2" />
            <span className="text-sm font-mono text-muted-foreground">{processingProgress}%</span>
          </div>
        </div>
      )}

      <div className="flex-1 overflow-hidden">
        {!activeProjectId || !project ? (
          <div className="flex flex-col items-center justify-center h-full p-8">
            <div className="w-full max-w-2xl">
              <div className="text-center mb-8">
                <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-primary/10 mb-4">
                  <Languages className="w-8 h-8 text-primary" />
                </div>
                <h2 className="text-2xl font-semibold mb-2">Start a new translation project</h2>
                <p className="text-muted-foreground">Upload audio, video, or paste text to begin transcription and translation.</p>
              </div>

              <Tabs value={inputMode} onValueChange={(v) => setInputMode(v as "upload" | "text")} className="w-full">
                <TabsList className="grid w-full grid-cols-2">
                  <TabsTrigger value="upload" data-testid="tab-upload">
                    <Upload className="w-4 h-4 mr-2" />
                    Upload Media
                  </TabsTrigger>
                  <TabsTrigger value="text" data-testid="tab-text">
                    <FileText className="w-4 h-4 mr-2" />
                    Paste Text
                  </TabsTrigger>
                </TabsList>

                <TabsContent value="upload" className="mt-4">
                  <div
                    className="border-2 border-dashed rounded-lg p-12 text-center cursor-pointer transition-colors hover:border-primary/50 hover:bg-primary/5"
                    onClick={() => fileInputRef.current?.click()}
                    data-testid="dropzone-upload"
                  >
                    <input
                      ref={fileInputRef}
                      type="file"
                      className="hidden"
                      accept="audio/*,video/*"
                      onChange={handleFileSelect}
                      data-testid="input-file-upload"
                    />
                    {uploadedFile ? (
                      <div className="space-y-3">
                        <div className="inline-flex items-center justify-center w-12 h-12 rounded-xl bg-primary/10">
                          {uploadedFile.type.startsWith("video/") ? (
                            <Video className="w-6 h-6 text-primary" />
                          ) : (
                            <Volume2 className="w-6 h-6 text-primary" />
                          )}
                        </div>
                        <p className="font-medium">{uploadedFile.name}</p>
                        <p className="text-sm text-muted-foreground">
                          {(uploadedFile.size / (1024 * 1024)).toFixed(2)} MB
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        <div className="inline-flex items-center justify-center w-12 h-12 rounded-xl bg-muted">
                          <Upload className="w-6 h-6 text-muted-foreground" />
                        </div>
                        <p className="font-medium">Drop audio or video files here</p>
                        <p className="text-sm text-muted-foreground">
                          Supports MP3, WAV, MP4, WebM, OGG and more
                        </p>
                      </div>
                    )}
                  </div>

                  {mediaPreview && uploadedFile && (
                    <div className="mt-4 rounded-lg overflow-hidden bg-card border">
                      {uploadedFile.type.startsWith("video/") ? (
                        <video
                          src={mediaPreview}
                          controls
                          className="w-full max-h-[300px]"
                          data-testid="media-preview-video"
                        />
                      ) : (
                        <div className="p-4">
                          <audio
                            src={mediaPreview}
                            controls
                            className="w-full"
                            data-testid="media-preview-audio"
                          />
                        </div>
                      )}
                    </div>
                  )}
                </TabsContent>

                <TabsContent value="text" className="mt-4">
                  <Textarea
                    ref={textInputRef}
                    placeholder="Paste or type text in any language for detection and processing..."
                    className="min-h-[200px] resize-none text-base"
                    value={textInput}
                    onChange={(e) => setTextInput(e.target.value)}
                    data-testid="textarea-text-input"
                  />
                  <p className="text-xs text-muted-foreground mt-2">
                    The language will be automatically detected from the text content.
                  </p>
                </TabsContent>
              </Tabs>

              <Button
                className="w-full mt-6"
                size="lg"
                disabled={
                  isProcessing ||
                  (inputMode === "upload" && !uploadedFile) ||
                  (inputMode === "text" && !textInput.trim())
                }
                onClick={handleProcess}
                data-testid="button-process"
              >
                {isProcessing ? (
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                ) : (
                  <Wand2 className="w-4 h-4 mr-2" />
                )}
                {isProcessing ? "Processing..." : "Detect Language & Transcribe"}
              </Button>
            </div>
          </div>
        ) : (
          <TranscriptionEditor
            project={project}
            segments={segments || []}
            isLoading={segmentsLoading}
            onUpdateSegment={(segmentId, editedText) =>
              updateSegmentMutation.mutate({ segmentId, editedText })
            }
            onExport={() => exportMutation.mutate()}
          />
        )}
      </div>
    </div>
  );
}

function Languages(props: React.SVGProps<SVGSVGElement> & { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <path d="m5 8 6 6" />
      <path d="m4 14 6-6 2-3" />
      <path d="M2 5h12" />
      <path d="M7 2h1" />
      <path d="m22 22-5-10-5 10" />
      <path d="M14 18h6" />
    </svg>
  );
}

interface TranscriptionEditorProps {
  project: Project;
  segments: TranscriptionSegment[];
  isLoading: boolean;
  onUpdateSegment: (segmentId: number, editedText: string) => void;
  onExport: () => void;
}

function TranscriptionEditor({ project, segments, isLoading, onUpdateSegment, onExport }: TranscriptionEditorProps) {
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editText, setEditText] = useState("");
  const [editStartTime, setEditStartTime] = useState<number | null>(null);
  const [selectedReviewer, setSelectedReviewer] = useState<string>("");
  const { toast } = useToast();

  const { data: allLinguists } = useQuery<Linguist[]>({
    queryKey: ["/api/linguists"],
  });

  const reviewMutation = useMutation({
    mutationFn: async (data: any) => {
      const res = await apiRequest("POST", "/api/reviews", data);
      return res.json();
    },
  });

  const handleStartEdit = (segment: TranscriptionSegment) => {
    setEditingId(segment.id);
    setEditText(segment.editedText || segment.originalText);
    setEditStartTime(Date.now());
  };

  const handleSaveEdit = (segmentId: number) => {
    const segment = segments.find(s => s.id === segmentId);
    const originalText = segment?.editedText || segment?.originalText || "";
    const wasModified = editText !== originalText;
    const durationMs = editStartTime ? Date.now() - editStartTime : null;

    onUpdateSegment(segmentId, editText);

    if (selectedReviewer && segment) {
      reviewMutation.mutate({
        segmentId,
        projectId: project.id,
        linguistId: parseInt(selectedReviewer),
        originalText,
        editedText: editText,
        wasModified,
        durationMs,
      });
    }

    setEditingId(null);
    setEditText("");
    setEditStartTime(null);
  };

  const handleCancelEdit = () => {
    setEditingId(null);
    setEditText("");
    setEditStartTime(null);
  };

  const handleCopyAll = () => {
    const fullText = segments
      .map((s) => s.editedText || s.originalText)
      .join("\n");
    navigator.clipboard.writeText(fullText);
    toast({ title: "Copied", description: "Full transcript copied to clipboard." });
  };

  if (isLoading) {
    return (
      <div className="p-6 space-y-4">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="space-y-2">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-16 w-full" />
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between gap-1 px-6 py-2 border-b bg-card/30">
        <div className="flex items-center gap-2">
          <FileJson className="w-4 h-4 text-muted-foreground" />
          <span className="text-sm font-medium">
            {segments.length} segment{segments.length !== 1 ? "s" : ""}
          </span>
          <Separator orientation="vertical" className="h-4" />
          <span className="text-sm text-muted-foreground">
            {segments.filter((s) => s.editedText && s.editedText !== s.originalText).length} edited
          </span>
        </div>
        <div className="flex items-center gap-2">
          {allLinguists && allLinguists.length > 0 && (
            <Select value={selectedReviewer} onValueChange={setSelectedReviewer}>
              <SelectTrigger className="w-[180px] h-8 text-xs" data-testid="select-reviewer">
                <SelectValue placeholder="Select reviewer" />
              </SelectTrigger>
              <SelectContent>
                {allLinguists.map((ling) => (
                  <SelectItem key={ling.id} value={String(ling.id)} data-testid={`reviewer-option-${ling.id}`}>
                    {ling.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          <Button variant="ghost" size="sm" onClick={handleCopyAll} data-testid="button-copy-all">
            <Copy className="w-3.5 h-3.5 mr-1" />
            Copy All
          </Button>
        </div>
      </div>

      <ScrollArea className="flex-1">
        <div className="p-6 space-y-3">
          {segments.map((segment) => (
            <div
              key={segment.id}
              className="group rounded-lg border bg-card p-4 transition-all"
              data-testid={`segment-${segment.id}`}
            >
              <div className="flex items-start justify-between gap-4 mb-2">
                <div className="flex items-center gap-2">
                  {segment.startTime && (
                    <Badge variant="secondary" className="font-mono text-xs">
                      {segment.startTime} - {segment.endTime}
                    </Badge>
                  )}
                  {segment.speaker && (
                    <Badge variant="secondary" className="text-xs">
                      {segment.speaker}
                    </Badge>
                  )}
                  <span className="text-xs text-muted-foreground">#{segment.segmentIndex + 1}</span>
                </div>
                <div className="flex items-center gap-1">
                  {segment.editedText && segment.editedText !== segment.originalText && (
                    <Badge className="text-xs">edited</Badge>
                  )}
                  {editingId !== segment.id && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleStartEdit(segment)}
                      data-testid={`button-edit-segment-${segment.id}`}
                    >
                      Edit
                    </Button>
                  )}
                </div>
              </div>

              {editingId === segment.id ? (
                <div className="space-y-2">
                  <Textarea
                    value={editText}
                    onChange={(e) => setEditText(e.target.value)}
                    className="min-h-[80px] resize-none text-sm"
                    data-testid={`textarea-edit-segment-${segment.id}`}
                  />
                  <div className="flex items-center gap-2 justify-end">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={handleCancelEdit}
                      data-testid="button-cancel-edit"
                    >
                      <RotateCcw className="w-3.5 h-3.5 mr-1" />
                      Cancel
                    </Button>
                    <Button
                      size="sm"
                      onClick={() => handleSaveEdit(segment.id)}
                      data-testid="button-save-edit"
                    >
                      <Save className="w-3.5 h-3.5 mr-1" />
                      Save
                    </Button>
                  </div>
                </div>
              ) : (
                <p className="text-sm leading-relaxed whitespace-pre-wrap">
                  {segment.editedText || segment.originalText}
                </p>
              )}

              {segment.confidence && (
                <div className="mt-2 flex items-center gap-2">
                  <span className="text-xs text-muted-foreground">Confidence:</span>
                  <Progress
                    value={parseFloat(segment.confidence) * 100}
                    className="h-1.5 w-20"
                  />
                  <span className="text-xs font-mono text-muted-foreground">
                    {(parseFloat(segment.confidence) * 100).toFixed(0)}%
                  </span>
                </div>
              )}
            </div>
          ))}

          {segments.length === 0 && (
            <div className="text-center py-12 text-muted-foreground">
              <FileText className="w-12 h-12 mx-auto mb-4 opacity-30" />
              <p>No transcription segments yet.</p>
              <p className="text-sm">Process media to generate transcription.</p>
            </div>
          )}
        </div>
      </ScrollArea>
    </div>
  );
}
