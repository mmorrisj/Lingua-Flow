import { Languages, FolderOpen, Settings, Plus, FileJson, Mic, BarChart3 } from "lucide-react";
import { Link, useLocation } from "wouter";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarHeader,
  SidebarFooter,
} from "@/components/ui/sidebar";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useQuery } from "@tanstack/react-query";
import type { Project } from "@shared/schema";

const navItems = [
  { title: "Workspace", url: "/", icon: Mic },
  { title: "Projects", url: "/projects", icon: FolderOpen },
  { title: "Reviews", url: "/reviews", icon: BarChart3 },
  { title: "Configuration", url: "/config", icon: Settings },
];

export function AppSidebar() {
  const [location] = useLocation();

  const { data: projects } = useQuery<Project[]>({
    queryKey: ["/api/projects"],
  });

  const activeCount = projects?.filter((p) => p.status === "processing").length || 0;
  const completedCount = projects?.filter((p) => p.status === "completed").length || 0;

  return (
    <Sidebar>
      <SidebarHeader className="p-4">
        <div className="flex items-center gap-2">
          <div className="flex items-center justify-center w-8 h-8 rounded-md bg-primary">
            <Languages className="w-4 h-4 text-primary-foreground" />
          </div>
          <div>
            <h2 className="text-sm font-semibold tracking-tight">LinguaFlow</h2>
            <p className="text-xs text-muted-foreground">Translation Workbench</p>
          </div>
        </div>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Navigation</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {navItems.map((item) => (
                <SidebarMenuItem key={item.title}>
                  <SidebarMenuButton
                    asChild
                    data-active={location === item.url}
                  >
                    <Link href={item.url} data-testid={`nav-${item.title.toLowerCase()}`}>
                      <item.icon className="w-4 h-4" />
                      <span>{item.title}</span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        <SidebarGroup>
          <SidebarGroupLabel>
            <span className="flex items-center justify-between gap-1 w-full">
              Recent Projects
              <Link href="/projects">
                <Button variant="ghost" size="icon" className="h-5 w-5" data-testid="button-new-project-sidebar">
                  <Plus className="w-3 h-3" />
                </Button>
              </Link>
            </span>
          </SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {projects?.slice(0, 5).map((project) => (
                <SidebarMenuItem key={project.id}>
                  <SidebarMenuButton
                    asChild
                    data-active={location === `/workspace/${project.id}`}
                  >
                    <Link href={`/workspace/${project.id}`} data-testid={`link-project-${project.id}`}>
                      <FileJson className="w-4 h-4" />
                      <span className="truncate">{project.name}</span>
                      <Badge
                        variant={project.status === "completed" ? "default" : "secondary"}
                        className="ml-auto text-[10px] px-1.5 py-0"
                      >
                        {project.status}
                      </Badge>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
              {(!projects || projects.length === 0) && (
                <p className="text-xs text-muted-foreground px-3 py-2">No projects yet</p>
              )}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter className="p-4">
        <div className="flex items-center justify-between gap-1 text-xs text-muted-foreground">
          <span>{activeCount} active</span>
          <span>{completedCount} completed</span>
        </div>
      </SidebarFooter>
    </Sidebar>
  );
}
