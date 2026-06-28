import React, { useState } from "react";
import { Star, Clock, AlertTriangle, Check, CircleDot, ChevronDown, Trash2, Edit, Sparkles, RefreshCw } from "lucide-react";
import { Task, TaskStatus } from "../types";
import { formatFriendlyDate, getRelativeTimeStatus } from "../utils/date";

export interface TaskCardProps {
  key?: React.Key;
  task: Task;
  onUpdateStatus: (id: string, nextStatus: TaskStatus) => void;
  onEdit: (task: Task) => void;
  onDelete: (id: string) => void;
  isTopPriority?: boolean;
  explanation?: string;
  dependencyWarning?: string;
  loadingExplanation?: boolean;
  explanationExpanded?: boolean;
  onToggleExplanation?: () => void;
}

export function TaskCard({
  task,
  onUpdateStatus,
  onEdit,
  onDelete,
  isTopPriority = false,
  explanation = "",
  dependencyWarning = "",
  loadingExplanation = false,
  explanationExpanded = false,
  onToggleExplanation = () => {},
}: TaskCardProps) {
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);
  const dateStatus = getRelativeTimeStatus(task.deadline);

  // Status visual attributes
  const statusConfig: Record<TaskStatus, { label: string; bg: string; text: string; dot: string }> = {
    not_started: {
      label: "Pending",
      bg: "bg-slate-100/70 hover:bg-slate-200/50",
      text: "text-slate-600",
      dot: "bg-slate-400",
    },
    in_progress: {
      label: "Active",
      bg: "bg-indigo-50/70 hover:bg-indigo-100/50",
      text: "text-indigo-700",
      dot: "bg-indigo-500",
    },
    completed: {
      label: "Completed",
      bg: "bg-emerald-50/70 hover:bg-emerald-100/50",
      text: "text-emerald-700",
      dot: "bg-emerald-500",
    },
  };

  const currentStatusObj = statusConfig[task.status] || statusConfig.not_started;

  // Render priority stars
  const renderPriorityStars = (rating: number) => {
    return (
      <div className="flex items-center space-x-2">
        <div className="flex items-center space-x-0.5" title={`Importance level: ${rating}/5`}>
          {[1, 2, 3, 4, 5].map((s) => (
            <Star
              key={s}
              id={`star-${task.id}-${s}`}
              className={`h-3 w-3 ${s <= rating ? "text-amber-400 fill-current" : "text-slate-200"}`}
            />
          ))}
        </div>
        {task.priorityScore > 0 && (
          <span className="text-[10px] font-mono font-bold bg-indigo-50 text-indigo-700 px-1.5 py-0.5 rounded border border-indigo-100/50" title="Security Priority Score">
            P-Score: {task.priorityScore}
          </span>
        )}
      </div>
    );
  };

  // Humanize estimated effort
  const formatEffort = (minutes: number) => {
    if (!minutes) return "30m";
    if (minutes >= 60) {
      const h = Math.floor(minutes / 60);
      const m = minutes % 60;
      return m > 0 ? `${h}h ${m}m` : `${h}h`;
    }
    return `${minutes}m`;
  };

  return (
    <div
      id={`task-card-${task.id}`}
      className={`bg-white rounded-2xl p-5 border transition-all hover:shadow-md hover:border-slate-200 flex flex-col justify-between h-full relative group ${
        task.status === "completed"
          ? "border-slate-100 opacity-80"
          : dateStatus.isOverdue
          ? "border-amber-200/80 bg-amber-50/10"
          : "border-slate-100"
      }`}
    >
      {/* Top Banner Tag for Overdue Alert */}
      {dateStatus.isOverdue && task.status !== "completed" && (
        <span
          id={`due-warning-${task.id}`}
          className="absolute -top-2 left-4 px-2.5 py-0.5 rounded-full text-[10px] font-semibold tracking-wider uppercase bg-amber-100 text-amber-700 border border-amber-200 flex items-center space-x-1"
        >
          <AlertTriangle className="h-2.5 w-2.5" />
          <span>Overdue</span>
        </span>
      )}

      {/* Header Info */}
      <div className="space-y-2">
        <div className="flex items-start justify-between">
          {/* Status Selection Pill */}
          <div className="relative inline-block text-left" id={`status-dropdown-wrapper-${task.id}`}>
            <button
              onClick={() => setDropdownOpen(!dropdownOpen)}
              id={`status-pill-${task.id}`}
              className={`px-2.5 py-1 text-xs font-semibold rounded-full flex items-center space-x-1.5 transition-colors cursor-pointer select-none border border-transparent ${currentStatusObj.bg} ${currentStatusObj.text}`}
              type="button"
            >
              <span className={`h-1.5 w-1.5 rounded-full ${currentStatusObj.dot}`} />
              <span>{currentStatusObj.label}</span>
              <ChevronDown className="h-3 w-3 opacity-60" />
            </button>

            {dropdownOpen && (
              <div
                id={`status-menu-${task.id}`}
                className="absolute left-0 mt-1.5 w-32 bg-white rounded-xl shadow-lg border border-slate-100 py-1.5 z-20"
              >
                <button
                  onClick={() => {
                    onUpdateStatus(task.id, "not_started");
                    setDropdownOpen(false);
                  }}
                  id={`status-option-not-started-${task.id}`}
                  className="w-full text-left px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-50 flex items-center justify-between cursor-pointer"
                >
                  <span className="flex items-center space-x-1.5">
                    <span className="h-1.5 w-1.5 rounded-full bg-slate-400" />
                    <span>Pending</span>
                  </span>
                  {task.status === "not_started" && <Check className="h-3.5 w-3.5 text-slate-400" />}
                </button>
                <button
                  onClick={() => {
                    onUpdateStatus(task.id, "in_progress");
                    setDropdownOpen(false);
                  }}
                  id={`status-option-in-progress-${task.id}`}
                  className="w-full text-left px-3 py-1.5 text-xs text-indigo-600 hover:bg-slate-50 flex items-center justify-between cursor-pointer"
                >
                  <span className="flex items-center space-x-1.5">
                    <span className="h-1.5 w-1.5 rounded-full bg-indigo-500" />
                    <span>Active</span>
                  </span>
                  {task.status === "in_progress" && <Check className="h-3.5 w-3.5 text-indigo-500" />}
                </button>
                <button
                  onClick={() => {
                    onUpdateStatus(task.id, "completed");
                    setDropdownOpen(false);
                  }}
                  id={`status-option-completed-${task.id}`}
                  className="w-full text-left px-3 py-1.5 text-xs text-emerald-600 hover:bg-slate-50 flex items-center justify-between cursor-pointer"
                >
                  <span className="flex items-center space-x-1.5">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                    <span>Completed</span>
                  </span>
                  {task.status === "completed" && <Check className="h-3.5 w-3.5 text-emerald-500" />}
                </button>
              </div>
            )}
          </div>

          {/* Stars rating visual indicator */}
          {renderPriorityStars(task.importance)}
        </div>

        {/* Title & Description */}
        <div className="space-y-1">
          <h3
            id={`task-title-${task.id}`}
            className={`text-sm font-semibold text-slate-800 tracking-tight leading-snug line-clamp-2 ${
              task.status === "completed" ? "line-through text-slate-400 decoration-slate-300" : ""
            }`}
          >
            {task.title}
          </h3>
          {task.description ? (
            <p
              id={`task-desc-${task.id}`}
              className="text-xs text-slate-400 font-normal line-clamp-3 leading-relaxed"
            >
              {task.description}
            </p>
          ) : (
            <p className="text-xs italic text-slate-350">No additional description was provided.</p>
          )}
        </div>

        {/* Gemini Explanation Section */}
        {isTopPriority && (
          <div className="mt-3 pt-2.5 border-t border-slate-100 flex flex-col space-y-1.5" id={`ai-explanation-section-${task.id}`}>
            <button
              onClick={onToggleExplanation}
              className="flex items-center space-x-1.5 text-[11px] font-bold text-indigo-600 hover:text-indigo-800 transition-colors cursor-pointer w-fit"
              id={`ai-explanation-toggle-${task.id}`}
              type="button"
            >
              <Sparkles className="h-3 w-3 text-indigo-500 fill-current animate-pulse" />
              <span>Why this matters now</span>
              <ChevronDown className={`h-3 w-3 transition-transform ${explanationExpanded ? "rotate-180" : ""}`} />
            </button>
            
            {explanationExpanded && (
              <div className="bg-indigo-50/20 border border-indigo-100/40 rounded-xl p-3 text-xs text-indigo-950 font-normal leading-relaxed transition-all duration-300">
                {loadingExplanation ? (
                  <div className="flex items-center space-x-2 text-[11px] text-indigo-500 font-medium">
                    <RefreshCw className="h-3 w-3 animate-spin text-indigo-500 shrink-0" />
                    <span>Consulting Guardian Intelligence...</span>
                  </div>
                ) : explanation ? (
                  <div className="space-y-1.5">
                    <p id={`ai-explanation-text-${task.id}`} className="text-slate-600 leading-relaxed font-sans">{explanation}</p>
                    {dependencyWarning && (
                      <div className="flex items-start space-x-1.5 pt-1.5 border-t border-slate-200/50 text-[10px] text-amber-700 font-medium" id={`ai-dependency-warning-${task.id}`}>
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-500 mt-0.5" />
                        <span>{dependencyWarning}</span>
                      </div>
                    )}
                  </div>
                ) : (
                  <p className="text-[11px] text-slate-400 italic">No priority assessment details returned. Try refreshing dashboard metrics.</p>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Footer Meta & Actions */}
      <div className="mt-4 pt-3 border-t border-slate-50 flex items-end justify-between">
        {/* Deadline & countdown relative status */}
        <div className="space-y-1" id={`date-meta-${task.id}`}>
          <div className="flex items-center space-x-1 text-slate-400 font-mono text-[10px]">
            <Clock className="h-3 w-3" />
            <span>{formatFriendlyDate(task.deadline)}</span>
          </div>
          {task.status !== "completed" && (
            <span
              id={`countdown-${task.id}`}
              className={`text-[10px] font-semibold tracking-wider font-sans rounded-sm ${
                dateStatus.isOverdue
                  ? "text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded-md border border-amber-100"
                  : dateStatus.isClose
                  ? "text-rose-600 bg-rose-50 px-1.5 py-0.5 rounded-md border border-rose-100 animate-pulse"
                  : "text-slate-500"
              }`}
            >
              {dateStatus.text}
            </span>
          )}
        </div>

        {/* Action button grouping */}
        <div className="flex items-center space-x-1 opacity-0 group-hover:opacity-100 transition-opacity" id={`actions-${task.id}`}>
          {/* Estimated duration tag */}
          <span className="text-[10px] mr-1.5 font-medium px-2 py-0.5 bg-slate-50 text-slate-500 rounded-md border border-slate-150 flex items-center space-x-1 select-none">
            <CircleDot className="h-2 w-2 text-indigo-400" />
            <span>{formatEffort(task.estimatedEffortMinutes)}</span>
          </span>

          {/* Edit Button */}
          <button
            onClick={() => onEdit(task)}
            id={`btn-edit-${task.id}`}
            className="p-1.5 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors cursor-pointer"
            title="Edit Guardian Task"
            type="button"
          >
            <Edit className="h-3.5 w-3.5" />
          </button>

          {/* Delete Button */}
          <button
            onClick={() => setIsConfirmingDelete(true)}
            id={`btn-delete-${task.id}`}
            className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
            title="Delete Guardian Task"
            type="button"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Beautiful, non-blocking absolute verification overlay */}
      {isConfirmingDelete && (
        <div className="absolute inset-0 bg-slate-900/95 rounded-2xl p-5 flex flex-col justify-between text-white z-30 animate-fade-in">
          <div>
            <h4 className="font-bold text-sm text-rose-400 flex items-center gap-1.5" id={`confirm-title-${task.id}`}>
              <AlertTriangle className="h-4 w-4" />
              <span>Confirm Deletion</span>
            </h4>
            <p className="text-xs text-slate-300 mt-2 leading-relaxed" id={`confirm-desc-${task.id}`}>
              Are you sure you want to remove <strong className="text-white">"{task.title}"</strong> from the database? This is irreversible.
            </p>
          </div>
          <div className="flex items-center justify-end space-x-2 mt-4" id={`confirm-actions-${task.id}`}>
            <button
              onClick={() => setIsConfirmingDelete(false)}
              className="px-3 py-1.5 text-[11px] font-semibold text-slate-300 hover:text-white bg-slate-800 hover:bg-slate-750 rounded-lg transition-all cursor-pointer"
              type="button"
              id={`confirm-cancel-${task.id}`}
            >
              Cancel
            </button>
            <button
              onClick={() => {
                onDelete(task.id);
                setIsConfirmingDelete(false);
              }}
              className="px-3 py-1.5 text-[11px] font-semibold text-white bg-rose-600 hover:bg-rose-500 rounded-lg shadow-sm transition-all cursor-pointer"
              type="button"
              id={`confirm-yes-${task.id}`}
            >
              Delete
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
