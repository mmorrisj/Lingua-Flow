import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { ScrollArea } from "@/components/ui/scroll-area";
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
  FolderOpen, Mic, Video, FileText, Globe, Clock,
  Trash2, ExternalLink, Download, CheckCircle2,
  AlertCircle, Loader2, FileJson
} from "lucide-react";
import type { Project } from "@shared/schema";
import { SUPPORTED_LANGUAGES } from "@shared/schema";
import { format } from "date-fns";

export default function Projects() {
  const { toast } = useToast();
  const [, setLocation] = useLocation();

  const { data: projects, isLoading } = useQuery<Project[]>({
    queryKey: ["/api/projects"],
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: number) => {
      await apiRequest("DELETE", `/api/projects/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/projects"] });
      toast({ title: "Project deleted", description: "Project removed successfully." });
    },
    onError: (error: Error) => {
      toast({ title: "Delete failed", description: error.message, variant: "destructive" });
    },
  });

  const getSourceIcon = (type: string) => {
    switch (type) {
      case "audio": return <Mic className="w-5 h-5" />;
      case "video": return <Video className="w-5 h-5" />;
      default: return <FileText className="w-5 h-5" />;
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case "completed": return "default";
      case "processing": return "secondary";
      default: return "secondary";
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case "completed": return <CheckCircle2 className="w-3.5 h-3.5" />;
      case "processing": return <Loader2 className="w-3.5 h-3.5 animate-spin" />;
      default: return <AlertCircle className="w-3.5 h-3.5" />;
    }
  };

  const getLanguageName = (code?: string | null) => {
    if (!code) return null;
    return SUPPORTED_LANGUAGES.find((l) => l.code === code)?.name || code;
  };

  if (isLoading) {
    return (
      <div className="p-6 space-y-4" data-testid="projects-loading">
        <div className="flex items-center justify-between mb-6">
          <Skeleton className="h-8 w-40" />
        </div>
        {[1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-28 w-full rounded-lg" />
        ))}
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full" data-testid="projects-page">
      <div className="flex items-center justify-between gap-1 px-6 py-4 border-b">
        <div>
          <h1 className="text-xl font-semibold">Projects</h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            {projects?.length || 0} total project{projects?.length !== 1 ? "s" : ""}
          </p>
        </div>
        <Button onClick={() => setLocation("/")} data-testid="button-new-project">
          <FolderOpen className="w-4 h-4 mr-2" />
          New Project
        </Button>
      </div>

      <ScrollArea className="flex-1">
        <div className="p-6 space-y-3">
          {projects && projects.length > 0 ? (
            projects.map((project) => (
              <Card
                key={project.id}
                className="p-4 hover-elevate cursor-pointer"
                data-testid={`card-project-${project.id}`}
              >
                <div className="flex items-start gap-4">
                  <div className="flex items-center justify-center w-10 h-10 rounded-lg bg-muted">
                    {getSourceIcon(project.sourceType)}
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <h3
                        className="font-medium truncate cursor-pointer"
                        onClick={() => setLocation(`/workspace/${project.id}`)}
                      >
                        {project.name}
                      </h3>
                      <Badge variant={getStatusColor(project.status)}>
                        {getStatusIcon(project.status)}
                        <span className="ml-1">{project.status}</span>
                      </Badge>
                    </div>

                    <div className="flex items-center gap-3 text-sm text-muted-foreground flex-wrap">
                      <span className="flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5" />
                        {format(new Date(project.createdAt), "MMM d, yyyy h:mm a")}
                      </span>
                      {project.detectedLanguage && (
                        <span className="flex items-center gap-1">
                          <Globe className="w-3.5 h-3.5" />
                          {getLanguageName(project.detectedLanguage)}
                        </span>
                      )}
                      {project.modelUsed && (
                        <span className="flex items-center gap-1">
                          <FileJson className="w-3.5 h-3.5" />
                          {project.modelUsed}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1">
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => setLocation(`/workspace/${project.id}`)}
                      data-testid={`button-open-project-${project.id}`}
                    >
                      <ExternalLink className="w-4 h-4" />
                    </Button>

                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button
                          variant="ghost"
                          size="icon"
                          data-testid={`button-delete-project-${project.id}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>Delete project?</AlertDialogTitle>
                          <AlertDialogDescription>
                            This will permanently delete "{project.name}" and all its transcription data.
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>Cancel</AlertDialogCancel>
                          <AlertDialogAction
                            onClick={() => deleteMutation.mutate(project.id)}
                            data-testid="button-confirm-delete"
                          >
                            Delete
                          </AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  </div>
                </div>
              </Card>
            ))
          ) : (
            <div className="text-center py-16 text-muted-foreground">
              <FolderOpen className="w-16 h-16 mx-auto mb-4 opacity-20" />
              <h3 className="text-lg font-medium mb-1">No projects yet</h3>
              <p className="text-sm mb-4">Create your first translation project to get started.</p>
              <Button onClick={() => setLocation("/")} data-testid="button-create-first-project">
                New Project
              </Button>
            </div>
          )}
        </div>
      </ScrollArea>
    </div>
  );
}
