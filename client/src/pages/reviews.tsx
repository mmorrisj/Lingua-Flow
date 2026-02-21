import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import {
  Users, UserPlus, Clock, CheckCircle2, Edit3, BarChart3,
  FolderOpen, Trash2, Mail, BookOpen, TrendingUp, Timer
} from "lucide-react";
import type { Project, Linguist, LinguistMetrics } from "@shared/schema";

function formatDuration(ms: number): string {
  if (ms === 0) return "0s";
  const seconds = Math.floor(ms / 1000);
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  if (hours > 0) return `${hours}h ${minutes % 60}m`;
  if (minutes > 0) return `${minutes}m ${seconds % 60}s`;
  return `${seconds}s`;
}

export default function Reviews() {
  const { toast } = useToast();
  const [selectedLinguist, setSelectedLinguist] = useState<number | null>(null);
  const [projectFilter, setProjectFilter] = useState<string>("all");
  const [addDialogOpen, setAddDialogOpen] = useState(false);
  const [newLinguistName, setNewLinguistName] = useState("");
  const [newLinguistEmail, setNewLinguistEmail] = useState("");
  const [newLinguistSpecs, setNewLinguistSpecs] = useState("");

  const { data: allLinguists, isLoading: linguistsLoading } = useQuery<Linguist[]>({
    queryKey: ["/api/linguists"],
  });

  const { data: metrics, isLoading: metricsLoading } = useQuery<LinguistMetrics[]>({
    queryKey: ["/api/review-metrics"],
  });

  const { data: projects } = useQuery<Project[]>({
    queryKey: ["/api/projects"],
  });

  const { data: selectedContributions } = useQuery<{
    linguist: Linguist;
    metrics: LinguistMetrics | null;
    recentReviews: any[];
    projects: Project[];
  }>({
    queryKey: ["/api/linguists", selectedLinguist, "contributions"],
    enabled: !!selectedLinguist,
  });

  const createLinguistMutation = useMutation({
    mutationFn: async (data: { name: string; email: string | null; specializations: string[] | null }) => {
      const res = await apiRequest("POST", "/api/linguists", data);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/linguists"] });
      queryClient.invalidateQueries({ queryKey: ["/api/review-metrics"] });
      toast({ title: "Linguist added", description: "New linguist has been registered." });
      setAddDialogOpen(false);
      setNewLinguistName("");
      setNewLinguistEmail("");
      setNewLinguistSpecs("");
    },
    onError: (error: Error) => {
      toast({ title: "Failed to add linguist", description: error.message, variant: "destructive" });
    },
  });

  const deleteLinguistMutation = useMutation({
    mutationFn: async (id: number) => {
      await apiRequest("DELETE", `/api/linguists/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/linguists"] });
      queryClient.invalidateQueries({ queryKey: ["/api/review-metrics"] });
      if (selectedLinguist) setSelectedLinguist(null);
      toast({ title: "Linguist removed" });
    },
    onError: (error: Error) => {
      toast({ title: "Failed to remove linguist", description: error.message, variant: "destructive" });
    },
  });

  const handleAddLinguist = () => {
    if (!newLinguistName.trim()) return;
    createLinguistMutation.mutate({
      name: newLinguistName.trim(),
      email: newLinguistEmail.trim() || null,
      specializations: newLinguistSpecs.trim()
        ? newLinguistSpecs.split(",").map(s => s.trim()).filter(Boolean)
        : null,
    });
  };

  const totalReviews = metrics?.reduce((sum, m) => sum + m.totalReviews, 0) || 0;
  const totalEdited = metrics?.reduce((sum, m) => sum + m.segmentsEdited, 0) || 0;
  const totalTime = metrics?.reduce((sum, m) => sum + m.totalTimeMs, 0) || 0;

  const filteredMetrics = projectFilter === "all"
    ? metrics
    : metrics;

  return (
    <div className="flex flex-col h-full" data-testid="reviews-page">
      <div className="flex items-center justify-between gap-1 px-6 py-3 border-b bg-card/50">
        <div className="flex items-center gap-3">
          <BarChart3 className="w-5 h-5 text-primary" />
          <h1 className="text-lg font-semibold">Reviews & Contributions</h1>
        </div>
        <Dialog open={addDialogOpen} onOpenChange={setAddDialogOpen}>
          <DialogTrigger asChild>
            <Button size="sm" data-testid="button-add-linguist">
              <UserPlus className="w-4 h-4 mr-1" />
              Add Linguist
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Add Linguist</DialogTitle>
            </DialogHeader>
            <div className="space-y-4 pt-2">
              <div className="space-y-2">
                <Label htmlFor="linguist-name">Name</Label>
                <Input
                  id="linguist-name"
                  value={newLinguistName}
                  onChange={(e) => setNewLinguistName(e.target.value)}
                  placeholder="Full name"
                  data-testid="input-linguist-name"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="linguist-email">Email (optional)</Label>
                <Input
                  id="linguist-email"
                  type="email"
                  value={newLinguistEmail}
                  onChange={(e) => setNewLinguistEmail(e.target.value)}
                  placeholder="email@example.com"
                  data-testid="input-linguist-email"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="linguist-specs">Specializations (optional, comma-separated)</Label>
                <Input
                  id="linguist-specs"
                  value={newLinguistSpecs}
                  onChange={(e) => setNewLinguistSpecs(e.target.value)}
                  placeholder="French, Spanish, Translation Studies"
                  data-testid="input-linguist-specializations"
                />
              </div>
              <Button
                className="w-full"
                onClick={handleAddLinguist}
                disabled={!newLinguistName.trim() || createLinguistMutation.isPending}
                data-testid="button-save-linguist"
              >
                {createLinguistMutation.isPending ? "Adding..." : "Add Linguist"}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      <div className="grid grid-cols-4 gap-4 px-6 py-4 border-b bg-muted/30">
        <Card className="bg-background">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="flex items-center justify-center w-10 h-10 rounded-lg bg-primary/10">
                <Users className="w-5 h-5 text-primary" />
              </div>
              <div>
                <p className="text-2xl font-bold" data-testid="text-total-linguists">{allLinguists?.length || 0}</p>
                <p className="text-xs text-muted-foreground">Linguists</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card className="bg-background">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="flex items-center justify-center w-10 h-10 rounded-lg bg-green-500/10">
                <CheckCircle2 className="w-5 h-5 text-green-500" />
              </div>
              <div>
                <p className="text-2xl font-bold" data-testid="text-total-reviews">{totalReviews}</p>
                <p className="text-xs text-muted-foreground">Total Reviews</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card className="bg-background">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="flex items-center justify-center w-10 h-10 rounded-lg bg-blue-500/10">
                <Edit3 className="w-5 h-5 text-blue-500" />
              </div>
              <div>
                <p className="text-2xl font-bold" data-testid="text-total-edits">{totalEdited}</p>
                <p className="text-xs text-muted-foreground">Segments Edited</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card className="bg-background">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="flex items-center justify-center w-10 h-10 rounded-lg bg-orange-500/10">
                <Timer className="w-5 h-5 text-orange-500" />
              </div>
              <div>
                <p className="text-2xl font-bold" data-testid="text-total-time">{formatDuration(totalTime)}</p>
                <p className="text-xs text-muted-foreground">Total Review Time</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="flex flex-1 overflow-hidden">
        <div className="w-80 border-r flex flex-col">
          <div className="px-4 py-3 border-b">
            <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">Linguist Team</h3>
          </div>
          <ScrollArea className="flex-1">
            <div className="p-3 space-y-2">
              {linguistsLoading ? (
                Array.from({ length: 3 }).map((_, i) => (
                  <Skeleton key={i} className="h-20 w-full" />
                ))
              ) : allLinguists && allLinguists.length > 0 ? (
                allLinguists.map((linguist) => {
                  const m = metrics?.find(met => met.linguistId === linguist.id);
                  return (
                    <Card
                      key={linguist.id}
                      className={`cursor-pointer transition-all hover:shadow-sm ${
                        selectedLinguist === linguist.id ? "ring-2 ring-primary" : ""
                      }`}
                      onClick={() => setSelectedLinguist(linguist.id)}
                      data-testid={`card-linguist-${linguist.id}`}
                    >
                      <CardContent className="p-3">
                        <div className="flex items-start justify-between gap-1">
                          <div className="min-w-0 flex-1">
                            <p className="font-medium text-sm truncate" data-testid={`text-linguist-name-${linguist.id}`}>
                              {linguist.name}
                            </p>
                            {linguist.email && (
                              <p className="text-xs text-muted-foreground truncate flex items-center gap-1 mt-0.5">
                                <Mail className="w-3 h-3 shrink-0" />
                                {linguist.email}
                              </p>
                            )}
                          </div>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7 shrink-0"
                            onClick={(e) => {
                              e.stopPropagation();
                              deleteLinguistMutation.mutate(linguist.id);
                            }}
                            data-testid={`button-delete-linguist-${linguist.id}`}
                          >
                            <Trash2 className="w-3.5 h-3.5 text-muted-foreground" />
                          </Button>
                        </div>
                        <div className="flex items-center gap-2 mt-2">
                          <Badge variant="secondary" className="text-xs">
                            {m?.totalReviews || 0} reviews
                          </Badge>
                          <Badge variant="secondary" className="text-xs">
                            {m?.segmentsEdited || 0} edits
                          </Badge>
                        </div>
                        {linguist.specializations && linguist.specializations.length > 0 && (
                          <div className="flex flex-wrap gap-1 mt-2">
                            {linguist.specializations.map((spec) => (
                              <Badge key={spec} variant="outline" className="text-[10px] px-1.5 py-0">
                                {spec}
                              </Badge>
                            ))}
                          </div>
                        )}
                      </CardContent>
                    </Card>
                  );
                })
              ) : (
                <div className="text-center py-8 text-muted-foreground">
                  <Users className="w-8 h-8 mx-auto mb-2 opacity-50" />
                  <p className="text-sm">No linguists yet</p>
                  <p className="text-xs mt-1">Add a linguist to start tracking</p>
                </div>
              )}
            </div>
          </ScrollArea>
        </div>

        <div className="flex-1 overflow-hidden">
          {selectedLinguist && selectedContributions ? (
            <LinguistDetail
              contributions={selectedContributions}
              allProjects={projects || []}
            />
          ) : (
            <div className="flex flex-col h-full">
              <div className="px-6 py-3 border-b">
                <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">
                  Team Overview
                </h3>
              </div>
              <ScrollArea className="flex-1">
                <div className="p-6">
                  {metricsLoading ? (
                    <div className="space-y-4">
                      {Array.from({ length: 3 }).map((_, i) => (
                        <Skeleton key={i} className="h-24 w-full" />
                      ))}
                    </div>
                  ) : metrics && metrics.length > 0 ? (
                    <div className="space-y-4">
                      {metrics.map((m) => (
                        <Card
                          key={m.linguistId}
                          className="cursor-pointer hover:shadow-sm transition-all"
                          onClick={() => setSelectedLinguist(m.linguistId)}
                          data-testid={`card-metric-${m.linguistId}`}
                        >
                          <CardContent className="p-4">
                            <div className="flex items-center justify-between gap-4">
                              <div>
                                <h4 className="font-semibold" data-testid={`text-metric-name-${m.linguistId}`}>
                                  {m.linguistName}
                                </h4>
                                <p className="text-sm text-muted-foreground">
                                  {m.projectsContributed} project{m.projectsContributed !== 1 ? "s" : ""}
                                </p>
                              </div>
                              <div className="flex items-center gap-6">
                                <div className="text-center">
                                  <p className="text-lg font-bold">{m.totalReviews}</p>
                                  <p className="text-xs text-muted-foreground">Reviews</p>
                                </div>
                                <div className="text-center">
                                  <p className="text-lg font-bold">{m.segmentsEdited}</p>
                                  <p className="text-xs text-muted-foreground">Edits</p>
                                </div>
                                <div className="text-center">
                                  <p className="text-lg font-bold">{m.segmentsApproved}</p>
                                  <p className="text-xs text-muted-foreground">Approved</p>
                                </div>
                                <div className="text-center">
                                  <p className="text-lg font-bold">{formatDuration(m.totalTimeMs)}</p>
                                  <p className="text-xs text-muted-foreground">Time</p>
                                </div>
                                <div className="text-center">
                                  <p className="text-lg font-bold">{formatDuration(m.avgTimePerSegmentMs)}</p>
                                  <p className="text-xs text-muted-foreground">Avg/Segment</p>
                                </div>
                              </div>
                            </div>
                          </CardContent>
                        </Card>
                      ))}
                    </div>
                  ) : (
                    <div className="text-center py-16 text-muted-foreground">
                      <BarChart3 className="w-12 h-12 mx-auto mb-3 opacity-30" />
                      <p className="font-medium">No review data yet</p>
                      <p className="text-sm mt-1">Reviews will appear here as linguists review segments in projects.</p>
                    </div>
                  )}
                </div>
              </ScrollArea>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function LinguistDetail({
  contributions,
  allProjects,
}: {
  contributions: {
    linguist: Linguist;
    metrics: LinguistMetrics | null;
    recentReviews: any[];
    projects: Project[];
  };
  allProjects: Project[];
}) {
  const { linguist, metrics: m, recentReviews, projects: contributedProjects } = contributions;

  return (
    <div className="flex flex-col h-full">
      <div className="px-6 py-3 border-b">
        <div className="flex items-center justify-between gap-1">
          <div>
            <h3 className="font-semibold" data-testid="text-detail-linguist-name">{linguist.name}</h3>
            {linguist.email && (
              <p className="text-sm text-muted-foreground flex items-center gap-1">
                <Mail className="w-3 h-3" /> {linguist.email}
              </p>
            )}
          </div>
          {linguist.specializations && linguist.specializations.length > 0 && (
            <div className="flex flex-wrap gap-1">
              {linguist.specializations.map((spec) => (
                <Badge key={spec} variant="outline" className="text-xs">
                  {spec}
                </Badge>
              ))}
            </div>
          )}
        </div>
      </div>

      <ScrollArea className="flex-1">
        <div className="p-6 space-y-6">
          {m && (
            <div className="grid grid-cols-5 gap-3">
              <Card>
                <CardContent className="p-3 text-center">
                  <CheckCircle2 className="w-5 h-5 mx-auto mb-1 text-green-500" />
                  <p className="text-xl font-bold" data-testid="text-detail-reviews">{m.totalReviews}</p>
                  <p className="text-xs text-muted-foreground">Total Reviews</p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-3 text-center">
                  <Edit3 className="w-5 h-5 mx-auto mb-1 text-blue-500" />
                  <p className="text-xl font-bold" data-testid="text-detail-edits">{m.segmentsEdited}</p>
                  <p className="text-xs text-muted-foreground">Edited</p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-3 text-center">
                  <CheckCircle2 className="w-5 h-5 mx-auto mb-1 text-emerald-500" />
                  <p className="text-xl font-bold" data-testid="text-detail-approved">{m.segmentsApproved}</p>
                  <p className="text-xs text-muted-foreground">Approved</p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-3 text-center">
                  <Clock className="w-5 h-5 mx-auto mb-1 text-orange-500" />
                  <p className="text-xl font-bold" data-testid="text-detail-time">{formatDuration(m.totalTimeMs)}</p>
                  <p className="text-xs text-muted-foreground">Total Time</p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-3 text-center">
                  <FolderOpen className="w-5 h-5 mx-auto mb-1 text-purple-500" />
                  <p className="text-xl font-bold" data-testid="text-detail-projects">{m.projectsContributed}</p>
                  <p className="text-xs text-muted-foreground">Projects</p>
                </CardContent>
              </Card>
            </div>
          )}

          {contributedProjects.length > 0 && (
            <div>
              <h4 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider mb-3">
                Projects Contributed
              </h4>
              <div className="space-y-2">
                {contributedProjects.map((project) => (
                  <Card key={project.id} data-testid={`card-contributed-project-${project.id}`}>
                    <CardContent className="p-3 flex items-center justify-between gap-4">
                      <div className="flex items-center gap-2">
                        <FolderOpen className="w-4 h-4 text-muted-foreground" />
                        <span className="font-medium text-sm">{project.name}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge variant="secondary" className="text-xs">{project.sourceType}</Badge>
                        {project.detectedLanguage && (
                          <Badge variant="secondary" className="text-xs">{project.detectedLanguage}</Badge>
                        )}
                        <Badge variant={project.status === "completed" ? "default" : "secondary"} className="text-xs">
                          {project.status}
                        </Badge>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </div>
          )}

          {recentReviews.length > 0 && (
            <div>
              <h4 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider mb-3">
                Recent Reviews
              </h4>
              <div className="space-y-2">
                {recentReviews.slice(0, 20).map((review: any) => (
                  <Card key={review.id} data-testid={`card-review-${review.id}`}>
                    <CardContent className="p-3">
                      <div className="flex items-start justify-between gap-4">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 mb-1">
                            <Badge variant={review.wasModified ? "default" : "secondary"} className="text-xs">
                              {review.wasModified ? "Edited" : "Approved"}
                            </Badge>
                            {review.durationMs && (
                              <span className="text-xs text-muted-foreground flex items-center gap-1">
                                <Clock className="w-3 h-3" />
                                {formatDuration(review.durationMs)}
                              </span>
                            )}
                            <span className="text-xs text-muted-foreground">
                              {new Date(review.createdAt).toLocaleDateString()}
                            </span>
                          </div>
                          {review.wasModified ? (
                            <div className="space-y-1">
                              <p className="text-xs text-muted-foreground line-through truncate">{review.originalText}</p>
                              <p className="text-sm truncate">{review.editedText}</p>
                            </div>
                          ) : (
                            <p className="text-sm truncate">{review.originalText}</p>
                          )}
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </div>
          )}
        </div>
      </ScrollArea>
    </div>
  );
}
