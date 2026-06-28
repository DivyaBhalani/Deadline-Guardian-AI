import React, { useState } from "react";
import { Sparkles, Play, Clock, RefreshCw, Zap } from "lucide-react";

// Shape of the plan returned by POST /api/plan/today
interface ScheduleBlock {
  taskId: string;
  title: string;
  startLabel: string;
  durationMinutes: number;
  focusTip?: string;
}
interface ActionPlan {
  nextBestAction: { taskId: string; action: string; reason: string };
  schedule: ScheduleBlock[];
  feasibility: { status: string; message: string };
  motivation: string;
}

// Visual styling per feasibility status
const statusStyles: Record<string, { dot: string; text: string; label: string }> = {
  ok: { dot: "bg-emerald-500", text: "text-emerald-700", label: "On track" },
  tight: { dot: "bg-amber-500", text: "text-amber-700", label: "Tight" },
  overloaded: { dot: "bg-rose-500", text: "text-rose-700", label: "Overloaded" },
};

export function AIActionPlan() {
  const [plan, setPlan] = useState<ActionPlan | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const generatePlan = async () => {
    try {
      setLoading(true);
      setError("");
      const res = await fetch("/api/plan/today", { method: "POST" });
      if (!res.ok) throw new Error("Could not generate a plan right now.");
      const data = await res.json();
      setPlan(data);
    } catch (e: any) {
      setError(e.message || "Planning failed.");
    } finally {
      setLoading(false);
    }
  };

  const fb = plan ? statusStyles[plan.feasibility.status] || statusStyles.ok : null;

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs" id="ai-action-plan">
      {/* Header + trigger */}
      <div className="flex items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-indigo-600 flex items-center justify-center">
            <Zap className="w-4 h-4 text-white" />
          </div>
          <div>
            <h3 className="font-bold text-sm text-indigo-950">AI Game Plan</h3>
            <p className="text-[10px] text-slate-400 font-medium">What to do next, planned for you</p>
          </div>
        </div>
        <button
          onClick={generatePlan}
          disabled={loading}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-[11px] font-semibold hover:bg-indigo-700 disabled:opacity-60 transition-all cursor-pointer"
        >
          {loading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
          <span>{plan ? "Re-plan" : "Plan my time"}</span>
        </button>
      </div>

      {error && <p className="text-[11px] text-rose-600 font-medium mb-3">{error}</p>}

      {/* Idle state */}
      {!plan && !loading && (
        <p className="text-xs text-slate-400 leading-relaxed">
          Press <span className="font-semibold text-slate-600">Plan my time</span> and the AI picks your single next action,
          builds a focus-block schedule, and warns you if the day is overloaded.
        </p>
      )}

      {/* Loading state */}
      {loading && (
        <div className="py-8 flex flex-col items-center gap-2 text-center">
          <RefreshCw className="w-5 h-5 text-indigo-500 animate-spin" />
          <p className="text-[11px] text-slate-400 font-medium">Thinking through your deadlines...</p>
        </div>
      )}

      {/* Result */}
      {plan && !loading && (
        <div className="space-y-4">
          {/* Feasibility banner */}
          {fb && (
            <div className="flex items-start gap-2 px-3 py-2 rounded-xl bg-slate-50 border border-slate-100">
              <span className={`h-2 w-2 rounded-full mt-1 shrink-0 ${fb.dot}`} />
              <div>
                <p className={`text-[11px] font-bold ${fb.text}`}>{fb.label}</p>
                <p className="text-[11px] text-slate-500 leading-relaxed">{plan.feasibility.message}</p>
              </div>
            </div>
          )}

          {/* Next best action */}
          <div className="rounded-xl bg-indigo-50 border border-indigo-100 p-3">
            <p className="text-[10px] font-bold uppercase tracking-widest text-indigo-500 mb-1 flex items-center gap-1">
              <Play className="w-3 h-3" /> Do this next
            </p>
            <p className="text-sm font-semibold text-indigo-950">{plan.nextBestAction.action}</p>
            <p className="text-[11px] text-indigo-700/80 mt-0.5">{plan.nextBestAction.reason}</p>
          </div>

          {/* Schedule */}
          {plan.schedule.length > 0 && (
            <div>
              <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-2 flex items-center gap-1">
                <Clock className="w-3 h-3" /> Suggested focus blocks
              </p>
              <div className="space-y-2">
                {plan.schedule.map((b, i) => (
                  <div
                    key={`${b.taskId}-${i}`}
                    className="flex items-center gap-3 px-3 py-2 rounded-lg border border-slate-100 hover:border-indigo-200 transition-all"
                  >
                    <span className="text-[11px] font-mono font-bold text-indigo-600 shrink-0 w-16">{b.startLabel}</span>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-semibold text-slate-700 truncate">{b.title}</p>
                      {b.focusTip && <p className="text-[10px] text-slate-400 truncate">{b.focusTip}</p>}
                    </div>
                    <span className="text-[10px] font-semibold text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded shrink-0">
                      {b.durationMinutes}m
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Motivation */}
          <p className="text-[11px] italic text-slate-500 border-l-2 border-indigo-200 pl-3">{plan.motivation}</p>
        </div>
      )}
    </div>
  );
}
