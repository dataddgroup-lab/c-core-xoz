/**
 * useProjectDetail — context + hook for opening the ProjectDetailDrawer
 * from anywhere in the app without managing local drawer state per-page.
 *
 * Usage:
 *   const { openProject } = useProjectDetail();
 *   openProject("proj-1");
 *
 * Wrap app root with <ProjectDetailProvider> once in main.tsx (or App.tsx).
 * The provider renders <ProjectDetailDrawer> inline at root level.
 */

import ProjectDetailDrawer from "@/components/ProjectDetailDrawer";
import {
  type ReactNode,
  createContext,
  useCallback,
  useContext,
  useState,
} from "react";

interface ProjectDetailContextValue {
  openProject: (projectId: string) => void;
  closeProject: () => void;
  activeProjectId: string | null;
}

const ProjectDetailContext = createContext<ProjectDetailContextValue | null>(
  null,
);

export function ProjectDetailProvider({ children }: { children: ReactNode }) {
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);

  const openProject = useCallback((projectId: string) => {
    setActiveProjectId(projectId);
  }, []);

  const closeProject = useCallback(() => {
    setActiveProjectId(null);
  }, []);

  return (
    <ProjectDetailContext.Provider
      value={{ openProject, closeProject, activeProjectId }}
    >
      {children}
      {/* Drawer rendered at root level — no z-index conflicts */}
      <ProjectDetailDrawer projectId={activeProjectId} onClose={closeProject} />
    </ProjectDetailContext.Provider>
  );
}

export function useProjectDetail(): ProjectDetailContextValue {
  const ctx = useContext(ProjectDetailContext);
  if (!ctx)
    throw new Error(
      "useProjectDetail must be used within ProjectDetailProvider",
    );
  return ctx;
}
