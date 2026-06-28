import React, { useState, useEffect } from "react";
import { Star, Clock, CalendarDays, ClipboardList, PenTool, Sparkles, X } from "lucide-react";
import { Task, TaskInput } from "../types";

export interface TaskFormProps {
  initialTask?: Task;
  onSave: (taskInput: TaskInput) => void;
  onCancel: () => void;
  isSaving?: boolean;
}

export function TaskForm({ initialTask, onSave, onCancel, isSaving = false }: TaskFormProps) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [deadline, setDeadline] = useState("");
  const [estimatedEffortMinutes, setEstimatedEffortMinutes] = useState(30);
  const [importance, setImportance] = useState(3);
  const [errorStatus, setErrorStatus] = useState("");

  // Sync state if initialTask changes (e.g., editing different tasks)
  useEffect(() => {
    if (initialTask) {
      setTitle(initialTask.title);
      setDescription(initialTask.description || "");
      
      // format to local datetime picker format: YYYY-MM-DDTHH:MM
      if (initialTask.deadline) {
        try {
          const d = new Date(initialTask.deadline);
          // Adjust timezone offset to match local time in picker
          const tzOffset = d.getTimezoneOffset() * 60000;
          const localISO = new Date(d.getTime() - tzOffset).toISOString().slice(0, 16);
          setDeadline(localISO);
        } catch {
          setDeadline("");
        }
      } else {
        setDeadline("");
      }
      
      setEstimatedEffortMinutes(initialTask.estimatedEffortMinutes);
      setImportance(initialTask.importance);
    } else {
      setTitle("");
      setDescription("");
      
      // Default deadline: tomorrow at 12:00 PM local
      const tomorrow = new Date();
      tomorrow.setDate(tomorrow.getDate() + 1);
      tomorrow.setHours(12, 0, 0, 0);
      const tzOffset = tomorrow.getTimezoneOffset() * 60000;
      const formatted = new Date(tomorrow.getTime() - tzOffset).toISOString().slice(0, 16);
      setDeadline(formatted);
      setEstimatedEffortMinutes(30);
      setImportance(3);
    }
    setErrorStatus("");
  }, [initialTask]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setErrorStatus("A valid task title is required.");
      return;
    }
    setErrorStatus("");

    // Convert datetime picker string to UTC ISO dynamic string
    let isoDeadline = new Date().toISOString();
    if (deadline) {
      const parsedDate = new Date(deadline);
      if (!isNaN(parsedDate.getTime())) {
        isoDeadline = parsedDate.toISOString();
      }
    }

    onSave({
      title: title.trim(),
      description: description.trim(),
      deadline: isoDeadline,
      estimatedEffortMinutes: Number(estimatedEffortMinutes) || 30,
      importance,
    });
  };

  return (
    <div id="modal-container" className="bg-white rounded-2xl border border-slate-100 shadow-xl overflow-hidden max-w-lg w-full mx-auto">
      {/* Header */}
      <div id="form-header" className="px-6 py-4 bg-slate-50 border-b border-b-slate-100 flex items-center justify-between">
        <div className="flex items-center space-x-2">
          {initialTask ? (
            <PenTool className="h-5 w-5 text-indigo-500 animate-pulse" id="icon-form-edit" />
          ) : (
            <Sparkles className="h-5 w-5 text-indigo-500" id="icon-form-add" />
          )}
          <h2 className="text-base font-semibold text-slate-800" id="form-title">
            {initialTask ? "Modify Guardian Task" : "Enlist New Guardian Task"}
          </h2>
        </div>
        <button
          onClick={onCancel}
          id="btn-close-form"
          className="text-slate-400 hover:text-slate-600 p-1.5 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
          title="Cancel"
          type="button"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <form onSubmit={handleSubmit} className="p-6 space-y-4" id="task-entry-form">
        {errorStatus && (
          <div className="text-xs font-medium text-amber-600 bg-amber-50 p-2.5 rounded-lg border border-amber-100" id="form-validation-error">
            {errorStatus}
          </div>
        )}

        {/* Task Title */}
        <div id="field-title" className="space-y-1">
          <label className="text-xs font-medium text-slate-500 block">Task Identifier / Title</label>
          <div className="relative">
            <ClipboardList className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Audit security keys, finalize build setup..."
              className="w-full pl-9 pr-4 py-2 text-sm border border-slate-200 rounded-xl focus:outline-hidden focus:border-indigo-500 bg-slate-50/50"
              maxLength={120}
              required
              id="input-title"
            />
          </div>
        </div>

        {/* Task Description */}
        <div id="field-description" className="space-y-1">
          <label className="text-xs font-medium text-slate-500 block">Context / Description (Optional)</label>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Add context, subtasks and notes..."
            className="w-full px-4 py-2 text-sm border border-slate-200 rounded-xl focus:outline-hidden focus:border-indigo-500 bg-slate-50/50 min-h-[80px] max-h-[160px]"
            maxLength={500}
            id="input-description"
          />
        </div>

        {/* Column layout for Dates & effort */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {/* Target Deadline */}
          <div id="field-deadline" className="space-y-1">
            <label className="text-xs font-medium text-slate-500 block">Target Deadline</label>
            <div className="relative">
              <CalendarDays className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="datetime-local"
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
                className="w-full pl-9 pr-4 py-2 text-xs border border-slate-200 rounded-xl focus:outline-hidden focus:border-indigo-500 bg-slate-50/50 text-slate-700"
                required
                id="input-deadline"
              />
            </div>
          </div>

          {/* Effort Minutes */}
          <div id="field-effort" className="space-y-1">
            <label className="text-xs font-medium text-slate-500 block">Estimated Effort</label>
            <div className="relative">
              <Clock className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="number"
                min={1}
                max={10080} // 1 week
                value={estimatedEffortMinutes}
                onChange={(e) => setEstimatedEffortMinutes(Math.max(1, Number(e.target.value) || 0))}
                className="w-full pl-9 pr-14 py-2 text-sm border border-slate-200 rounded-xl focus:outline-hidden focus:border-indigo-500 bg-slate-50/50 text-slate-700"
                required
                id="input-effort"
              />
              <span className="absolute right-3 top-2 text-xs text-slate-400 select-none">mins</span>
            </div>
          </div>
        </div>

        {/* Importance selector stars */}
        <div id="field-importance" className="space-y-2">
          <label className="text-xs font-medium text-slate-500 block">
            Guardian Priority Importance: <span className="font-semibold text-slate-700">{importance}/5</span>
          </label>
          <div className="flex items-center space-x-3 bg-slate-50 p-2.5 rounded-xl border border-slate-100 justify-center">
            {[1, 2, 3, 4, 5].map((starValue) => {
              const isFilled = starValue <= importance;
              return (
                <button
                  key={starValue}
                  type="button"
                  id={`btn-importance-star-${starValue}`}
                  onClick={() => setImportance(starValue)}
                  className={`p-1 rounded-md transition-all hover:scale-115 cursor-pointer focus:outline-hidden ${
                    isFilled ? "text-amber-400" : "text-slate-300 hover:text-slate-400"
                  }`}
                  title={`${starValue} out of 5 Stars`}
                >
                  <Star className="h-6 w-6 fill-current" />
                </button>
              );
            })}
          </div>
        </div>

        {/* Footer controls */}
        <div className="flex items-center justify-end space-x-3 pt-3 border-t border-slate-100" id="form-actions">
          <button
            type="button"
            id="btn-form-cancel"
            onClick={onCancel}
            className="px-4 py-2 text-xs font-medium text-slate-500 bg-slate-50 hover:bg-slate-100 rounded-xl border border-slate-200 transition-colors cursor-pointer"
          >
            Go Back
          </button>
          <button
            type="submit"
            id="btn-form-submit"
            disabled={isSaving}
            className="px-5 py-2 text-xs font-medium text-white bg-slate-800 hover:bg-slate-700 disabled:bg-slate-400 rounded-xl transition-colors cursor-pointer shadow-sm shadow-slate-200 flex items-center space-x-1.5"
          >
            {isSaving ? "Syncing..." : initialTask ? "Apply Changes" : "Create Task"}
          </button>
        </div>
      </form>
    </div>
  );
}
