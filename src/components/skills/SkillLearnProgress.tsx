import { useEffect, useState, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { skillLearningApi, type SkillLearnJob } from "@/api/skill-learning";
import {
  CheckCircle,
  XCircle,
  Clock,
  Loader2,
  ChevronDown,
  ChevronUp,
  ChevronRight,
  AlertCircle,
} from "lucide-react";

export function SkillLearnProgress() {
  const { t } = useTranslation("pages");
  const [expandedJobs, setExpandedJobs] = useState<Set<string>>(new Set());
  const logEndRef = useRef<HTMLDivElement>(null);

  const { data: jobsData, isLoading, refetch } = useQuery({
    queryKey: ["skill-learning", "jobs"],
    queryFn: () => skillLearningApi.listJobs(),
    refetchInterval: 5000, // Poll every 5 seconds
  });

  const jobs = jobsData?.jobs ?? [];

  // Auto-scroll logs when a job is expanded
  useEffect(() => {
    if (logEndRef.current) {
      logEndRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [jobs, expandedJobs]);

  const toggleExpand = (jobId: string) => {
    setExpandedJobs((prev) => {
      const next = new Set(prev);
      if (next.has(jobId)) {
        next.delete(jobId);
      } else {
        next.add(jobId);
      }
      return next;
    });
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case "queued":
        return <Clock className="h-4 w-4 text-muted-foreground" />;
      case "running":
        return <Loader2 className="h-4 w-4 text-primary animate-spin" />;
      case "succeeded":
        return <CheckCircle className="h-4 w-4 text-green-500" />;
      case "failed":
        return <XCircle className="h-4 w-4 text-destructive" />;
      default:
        return <AlertCircle className="h-4 w-4 text-muted-foreground" />;
    }
  };

  const formatDuration = (job: SkillLearnJob) => {
    if (!job.startedAt) return null;
    const start = new Date(job.startedAt).getTime();
    const end = job.completedAt ? new Date(job.completedAt).getTime() : Date.now();
    const diff = Math.floor((end - start) / 1000);
    if (diff < 60) return `${diff}s`;
    if (diff < 3600) return `${Math.floor(diff / 60)}m ${diff % 60}s`;
    return `${Math.floor(diff / 3600)}h ${Math.floor((diff % 3600) / 60)}m`;
  };

  const runningJobs = jobs.filter((j) => j.status === "running" || j.status === "queued");
  const completedJobs = jobs.filter((j) => j.status === "succeeded" || j.status === "failed");

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-medium">
          {t("skills.learning.title", "Skill Learning Progress")}
        </h3>
        <span className="text-xs text-muted-foreground">
          {runningJobs.length} {t("skills.learning.active", "active")}
        </span>
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center py-4">
          <div className="animate-spin h-5 w-5 border-2 border-primary border-t-transparent rounded-full" />
        </div>
      ) : jobs.length === 0 ? (
        <div className="text-sm text-muted-foreground text-center py-4">
          {t("skills.learning.no_jobs", "No active or recent skill learning jobs")}
        </div>
      ) : (
        <div className="space-y-2">
          {/* Active jobs first */}
          {runningJobs.map((job) => (
            <JobCard
              key={job.id}
              job={job}
              expanded={expandedJobs.has(job.id)}
              onToggle={() => toggleExpand(job.id)}
              statusIcon={getStatusIcon(job.status)}
              duration={formatDuration(job)}
            />
          ))}

          {/* Completed jobs */}
          {completedJobs.length > 0 && (
            <details className="group">
              <summary className="flex items-center gap-2 cursor-pointer text-sm text-muted-foreground hover:text-foreground">
                <ChevronRight className="h-4 w-4 transition-transform group-open:rotate-90" />
                {t("skills.learning.completed", "Completed")} ({completedJobs.length})
              </summary>
              <div className="mt-2 space-y-2">
                {completedJobs.slice(0, 20).map((job) => (
                  <JobCard
                    key={job.id}
                    job={job}
                    expanded={expandedJobs.has(job.id)}
                    onToggle={() => toggleExpand(job.id)}
                    statusIcon={getStatusIcon(job.status)}
                    duration={formatDuration(job)}
                  />
                ))}
              </div>
            </details>
          )}
        </div>
      )}
    </div>
  );
}

interface JobCardProps {
  job: SkillLearnJob;
  expanded: boolean;
  onToggle: () => void;
  statusIcon: React.ReactNode;
  duration: string | null;
}

function JobCard({ job, expanded, onToggle, statusIcon, duration }: JobCardProps) {
  return (
    <div className="border border-border rounded-lg overflow-hidden">
      <button
        type="button"
        onClick={onToggle}
        className="w-full flex items-center justify-between px-3 py-2 text-left hover:bg-muted/50 transition-colors"
      >
        <div className="flex items-center gap-3 min-w-0 flex-1">
          {statusIcon}
          <div className="min-w-0 flex-1">
            <div className="text-sm font-medium truncate">
              {job.repo}#{job.skillId}
            </div>
            <div className="text-xs text-muted-foreground">
              {job.providers.join(", ")}
              {duration && ` • ${duration}`}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className="text-xs text-muted-foreground uppercase">
            {job.status}
          </span>
          {expanded ? (
            <ChevronUp className="h-4 w-4 text-muted-foreground" />
          ) : (
            <ChevronDown className="h-4 w-4 text-muted-foreground" />
          )}
        </div>
      </button>

      {expanded && (
        <div className="border-t border-border bg-muted/30 p-3 space-y-3">
          {/* Command */}
          {job.command && (
            <div className="text-xs font-mono bg-muted p-2 rounded overflow-x-auto whitespace-pre-wrap">
              $ {job.command}
            </div>
          )}

          {/* Error */}
          {job.error && (
            <div className="text-xs text-destructive bg-destructive/10 p-2 rounded">
              {job.error}
            </div>
          )}

          {/* Log tail */}
          {job.logTail && job.logTail.length > 0 && (
            <div className="text-xs font-mono bg-muted/50 p-2 rounded max-h-48 overflow-y-auto space-y-0.5">
              {job.logTail.map((line: string, i: number) => (
                <div key={i} className="whitespace-pre-wrap">
                  {line}
                </div>
              ))}
            </div>
          )}

          {/* Timing */}
          <div className="flex flex-wrap gap-4 text-xs text-muted-foreground">
            <span>
              Created: {new Date(job.createdAt).toLocaleString()}
            </span>
            {job.startedAt && (
              <span>
                Started: {new Date(job.startedAt).toLocaleString()}
              </span>
            )}
            {job.completedAt && (
              <span>
                Completed: {new Date(job.completedAt).toLocaleString()}
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
