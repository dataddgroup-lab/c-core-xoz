/**
 * ProjectLink — inline clickable element that opens ProjectDetailDrawer.
 * Drop it anywhere in the app to make a project name a deep link.
 *
 * Usage:
 *   <ProjectLink projectId="proj-1" projectName="Civic Center Renovation" />
 */

import { useProjectDetail } from "@/hooks/useProjectDetail";
import { ExternalLink } from "lucide-react";

interface ProjectLinkProps {
  projectId: string;
  projectName: string;
  className?: string;
}

export default function ProjectLink({
  projectId,
  projectName,
  className = "",
}: ProjectLinkProps) {
  const { openProject } = useProjectDetail();

  return (
    <button
      type="button"
      onClick={() => openProject(projectId)}
      className={`inline-flex items-center gap-1 text-accent underline decoration-dotted hover:decoration-solid transition-all cursor-pointer ${className}`}
      data-ocid="project-link"
    >
      {projectName}
      <ExternalLink className="h-3 w-3 shrink-0 opacity-60" />
    </button>
  );
}
