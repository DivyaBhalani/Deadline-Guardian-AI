import React from "react";
import { ShieldCheck, Clock, AlertCircle, CheckCircle2 } from "lucide-react";
import { Task } from "../types";

export interface MetricCardsProps {
  tasks: Task[];
}

export function MetricCards({ tasks }: MetricCardsProps) {
  const total = tasks.length;
  const completed = tasks.filter((t) => t.status === "completed").length;
  const inProgress = tasks.filter((t) => t.status === "in_progress").length;
  const notStarted = tasks.filter((t) => t.status === "not_started").length;

  const now = Date.now();
  const overdueCount = tasks.filter((t) => {
    if (t.status === "completed") return false;
    return new Date(t.deadline).getTime() < now;
  }).length;

  const totalEffortRemaining = tasks
    .filter((t) => t.status !== "completed")
    .reduce((sum, t) => sum + (t.estimatedEffortMinutes || 0), 0);

  const hoursRemaining = Math.floor(totalEffortRemaining / 60);
  const minsRemaining = totalEffortRemaining % 60;

  return (
    <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-8">
      {/* Guardian Shield status */}
      <div id="stat-guardian" className="bg-white rounded-2xl p-5 border border-slate-100 shadow-xs flex items-center space-x-4">
        <div className="p-3 bg-emerald-50 text-emerald-600 rounded-xl">
          <ShieldCheck className="h-6 w-6" id="icon-shield" />
        </div>
        <div>
          <p className="text-xs font-medium text-slate-400 uppercase tracking-wider">Guardian Status</p>
          <p className="text-lg font-semibold text-slate-800">
            {overdueCount === 0 ? "Fully Guarded" : `${overdueCount} Unsecured`}
          </p>
        </div>
      </div>

      {/* Active Tasks Effort */}
      <div id="stat-effort" className="bg-white rounded-2xl p-5 border border-slate-100 shadow-xs flex items-center space-x-4">
        <div className="p-3 bg-indigo-50 text-indigo-600 rounded-xl">
          <Clock className="h-6 w-6" id="icon-clock" />
        </div>
        <div>
          <p className="text-xs font-medium text-slate-400 uppercase tracking-wider">Remaining Effort</p>
          <p className="text-lg font-semibold text-slate-800">
            {hoursRemaining > 0 ? `${hoursRemaining}h ${minsRemaining}m` : `${minsRemaining}m`}
          </p>
        </div>
      </div>

      {/* Critical Overdue alert */}
      <div id="stat-overdue" className="bg-white rounded-2xl p-5 border border-slate-100 shadow-xs flex items-center space-x-4">
        <div className={`p-3 rounded-xl ${overdueCount > 0 ? "bg-amber-50 text-amber-600 animate-pulse" : "bg-slate-50 text-slate-400"}`}>
          <AlertCircle className="h-6 w-6" id="icon-alert" />
        </div>
        <div>
          <p className="text-xs font-medium text-slate-400 uppercase tracking-wider">Overdue Tasks</p>
          <p className={`text-lg font-semibold ${overdueCount > 0 ? "text-amber-700" : "text-slate-800"}`}>
            {overdueCount}
          </p>
        </div>
      </div>

      {/* Completion Rate percent */}
      <div id="stat-completion" className="bg-white rounded-2xl p-5 border border-slate-100 shadow-xs flex items-center space-x-4">
        <div className="p-3 bg-teal-50 text-teal-600 rounded-xl">
          <CheckCircle2 className="h-6 w-6" id="icon-check" />
        </div>
        <div>
          <p className="text-xs font-medium text-slate-400 uppercase tracking-wider">Completion Rate</p>
          <p className="text-lg font-semibold text-slate-800">
            {total > 0 ? `${Math.round((completed / total) * 100)}%` : "0%"}
          </p>
        </div>
      </div>
    </div>
  );
}
