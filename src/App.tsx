import React, { useState, useEffect } from "react";
import { Plus, Shield, Search, SlidersHorizontal, RefreshCw, AlertCircle, Info, Sparkles, Calendar, TrendingUp } from "lucide-react";
import { Task, TaskInput, TaskStatus } from "./types";
import { MetricCards } from "./components/MetricCards";
import { TaskCard } from "./components/TaskCard";
import { TaskForm } from "./components/TaskForm";
import { AIActionPlan } from "./components/AIActionPlan";
import { NaturalLanguageInput } from "./components/NaturalLanguageInput";
import { formatHeaderTodayDate } from "./utils/date";

export default function App() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorText, setErrorText] = useState("");
  const [successText, setSuccessText] = useState("");

  // Search & Filter state
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | TaskStatus | "overdue">("all");

  // Sorting and Explanations
  const [sortBy, setSortBy] = useState<"priority" | "deadline">("priority");
  const [explanations, setExplanations] = useState<{ taskId: string; explanation: string; dependencyWarning?: string }[]>([]);
  const [loadingExplanations, setLoadingExplanations] = useState(false);
  const [expandedExplanationIds, setExpandedExplanationIds] = useState<Record<string, boolean>>({});

  // Editing state
  const [editingTask, setEditingTask] = useState<Task | undefined>(undefined);
  const [isFormSaving, setIsFormSaving] = useState(false);

  // Server health data
  const [isGeminiReady, setIsGeminiReady] = useState(false);

  // Fetch priority explanations from Gemini endpoint
  const fetchPriorityExplanations = async (taskList: Task[]) => {
    const active = taskList.filter((t) => t.status !== "completed");
    if (active.length === 0) {
      setExplanations([]);
      return;
    }
    try {
      setLoadingExplanations(true);
      const res = await fetch("/api/tasks/explain-priorities", {
        method: "POST"
      });
      if (res.ok) {
        const data = await res.json();
        setExplanations(Array.isArray(data) ? data : []);
      } else {
        // fail gracefully - hide note, don't break page
        setExplanations([]);
      }
    } catch (err) {
      console.log("Explanations dynamic state completed with fallback.");
      setExplanations([]);
    } finally {
      setLoadingExplanations(false);
    }
  };

  // Load overall board
  const loadTasksData = async () => {
    try {
      setLoading(true);
      const res = await fetch("/api/tasks");
      if (!res.ok) {
        throw new Error("Task database returned non-success response.");
      }
      const data = await res.json();
      setTasks(data);
      setErrorText("");
      // Fetch explanations after we successfully get the tasks
      fetchPriorityExplanations(data);
    } catch (err: any) {
      setErrorText(err.message || "Unable to establish contact with backend.");
    } finally {
      setLoading(false);
    }
  };

  // Inspect Gemini system setup
  const checkServiceStatus = async () => {
    try {
      const res = await fetch("/api/health");
      if (res.ok) {
        const data = await res.json();
        setIsGeminiReady(data.geminiConfigured);
      }
    } catch {
      setIsGeminiReady(false);
    }
  };

  useEffect(() => {
    loadTasksData();
    checkServiceStatus();
  }, []);

  // Quick UI trigger for showing temporary success bubbles
  const triggerSuccessBubble = (msg: string) => {
    setSuccessText(msg);
    setTimeout(() => {
      setSuccessText("");
    }, 4000);
  };

  // Save Task (Add or Update)
  const handleSaveTask = async (taskInput: TaskInput) => {
    try {
      setIsFormSaving(true);
      if (editingTask) {
        // PUT Request (Update)
        const res = await fetch(`/api/tasks/${editingTask.id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(taskInput),
        });
        if (!res.ok) throw new Error("Could not modify existing task.");
        triggerSuccessBubble(`Successfully revised "${taskInput.title}" details.`);
      } else {
        // POST Request (Create)
        const res = await fetch("/api/tasks", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(taskInput),
        });
        if (!res.ok) throw new Error("Could not write new task registry.");
        triggerSuccessBubble(`Successfully registered "${taskInput.title}".`);
      }
      
      // Clear form and refresh list
      setEditingTask(undefined);
      await loadTasksData();
    } catch (err: any) {
      setErrorText(err.message || "An action error occurred inside save handler.");
    } finally {
      setIsFormSaving(false);
    }
  };

  // Delete Task
  const handleDeleteTask = async (id: string) => {
    const taskToDelete = tasks.find((t) => t.id === id);
    if (!taskToDelete) return;

    try {
      const res = await fetch(`/api/tasks/${id}`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error("Deletion update did not complete.");
      triggerSuccessBubble(`Removed "${taskToDelete.title}" from Guardian Database.`);
      await loadTasksData();
    } catch (err: any) {
      setErrorText(err.message || "Unable to complete deletion request.");
    }
  };

  // Change Task Status (Directly from task list cards)
  const handleUpdateStatus = async (id: string, nextStatus: TaskStatus) => {
    try {
      // Optimistic updating to avoid any scroll jitter
      setTasks((prev) =>
        prev.map((t) => (t.id === id ? { ...t, status: nextStatus } : t))
      );

      const res = await fetch(`/api/tasks/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });

      if (!res.ok) {
        throw new Error("Could not update status.");
      }
      
      const data = await res.json();
      triggerSuccessBubble(`Updated status of "${data.title}" to ${nextStatus.replace("_", " ")}.`);
      await loadTasksData();
    } catch (err: any) {
      setErrorText(err.message || "Could not save updated status.");
      await loadTasksData(); // revert mapping on error
    }
  };

  // Filter tasks based on search inputs and filter types
  const nowTime = Date.now();
  const filteredTasks = tasks.filter((task) => {
    // 1. Filter by status
    if (statusFilter !== "all") {
      if (statusFilter === "overdue") {
        const isCompleted = task.status === "completed";
        const isLate = new Date(task.deadline).getTime() < nowTime;
        if (isCompleted || !isLate) return false;
      } else if (task.status !== statusFilter) {
        return false;
      }
    }

    // 2. Filter by search query
    if (searchQuery.trim() !== "") {
      const q = searchQuery.toLowerCase();
      const titleMatch = task.title.toLowerCase().includes(q);
      const descMatch = task.description ? task.description.toLowerCase().includes(q) : false;
      return titleMatch || descMatch;
    }

    return true;
  });

  // Calculate top 3 highest priority active (non-completed) task IDs for AI explanations
  const activeTasksForExplanations = tasks.filter((t) => t.status !== "completed");
  const top3PriorityTaskIds = [...activeTasksForExplanations]
    .sort((a, b) => b.priorityScore - a.priorityScore)
    .slice(0, 3)
    .map((t) => t.id);

  // Apply sorting algorithm to the list according to user-selected 'sortBy' mode
  const sortedAndFilteredTasks = [...filteredTasks].sort((a, b) => {
    if (sortBy === "priority") {
      // Primary: priority score descending. First level tie-breaker: deadline ascending
      if (b.priorityScore !== a.priorityScore) {
        return b.priorityScore - a.priorityScore;
      }
      return new Date(a.deadline).getTime() - new Date(b.deadline).getTime();
    } else {
      // Primary: deadline ascending. First level tie-breaker: priority score descending
      const diff = new Date(a.deadline).getTime() - new Date(b.deadline).getTime();
      if (diff !== 0) return diff;
      return b.priorityScore - a.priorityScore;
    }
  });

  return (
    <div id="app-window" className="flex h-screen w-full bg-slate-50 text-slate-900 font-sans overflow-hidden">
      
      {/* Sidebar Navigation */}
      <aside className="w-64 bg-white border-r border-slate-200 flex flex-col shrink-0" id="sidebar-panel">
        <div className="p-6 flex flex-col flex-1">
          <div className="flex items-center gap-3 mb-8" id="sidebar-logo">
            <div className="w-8 h-8 bg-indigo-600 rounded-lg flex items-center justify-center">
              <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04M12 21.48l3.42-3.42M12 21.48l-3.42-3.42M12 21.48V12.5"></path>
              </svg>
            </div>
            <h1 className="font-bold text-base tracking-tight text-indigo-950">Guardian AI</h1>
          </div>
          
          <nav className="space-y-1 flex-1" id="sidebar-nav">
            <button
              onClick={() => setStatusFilter("all")}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-lg font-medium text-sm transition-all text-left cursor-pointer ${
                statusFilter === "all"
                  ? "bg-indigo-50 text-indigo-700"
                  : "text-slate-500 hover:bg-slate-50"
              }`}
            >
              <span className="flex items-center gap-3">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 6h16M4 10h16M4 14h16M4 18h16"></path>
                </svg>
                <span>Task Board</span>
              </span>
              <span className="text-[11px] font-mono bg-slate-100 text-slate-600 px-1.5 py-0.2 rounded">
                {tasks.length}
              </span>
            </button>

            <button
              onClick={() => setStatusFilter("overdue")}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-lg font-medium text-sm transition-all text-left cursor-pointer ${
                statusFilter === "overdue"
                  ? "bg-rose-50 text-rose-700 font-semibold"
                  : "text-slate-500 hover:bg-slate-50"
              }`}
            >
              <span className="flex items-center gap-3">
                <Shield className="w-5 h-5" />
                <span>Overdue Alert</span>
              </span>
              <span className="text-[11px] font-mono bg-rose-100 text-rose-700 px-1.5 py-0.2 rounded font-bold">
                {tasks.filter((t) => t.status !== "completed" && new Date(t.deadline).getTime() < nowTime).length}
              </span>
            </button>
          </nav>
        </div>

        {/* Bottom Client readiness box */}
        <div className="mt-auto p-6 border-t border-slate-100" id="sidebar-footer">
          <div className="bg-indigo-900 rounded-xl p-4 text-white">
            <p className="text-[10px] font-bold uppercase tracking-widest opacity-70 mb-1">AI Guardian</p>
            <p className="text-xs leading-relaxed">
              {isGeminiReady ? "Gemini Engine initialized & armed." : "Model pending API key provision..."}
            </p>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col overflow-hidden" id="workspace-layout">
        
        {/* Header bar */}
        <header className="h-16 bg-white border-b border-slate-200 px-8 flex items-center justify-between shrink-0" id="main-header">
          <div>
            <h2 className="text-lg font-semibold text-slate-800">Deadline Guardian View</h2>
            <p className="text-[10px] text-slate-400 font-medium">Protect and monitor your critical action vectors</p>
          </div>
          <div className="flex items-center gap-4">
            <span className="text-xs text-slate-500 font-medium">{formatHeaderTodayDate()}</span>
            <div className="w-8 h-8 rounded-full bg-slate-200 overflow-hidden flex items-center justify-center">
              <div className="w-full h-full bg-gradient-to-tr from-indigo-500 to-purple-400 flex items-center justify-center text-white text-[10px] font-bold tracking-wider">
                DG
              </div>
            </div>
          </div>
        </header>

        {/* Main interactive Scroll box */}
        <div className="flex-1 p-8 overflow-y-auto space-y-6" id="dashboard-scroller">
          
          {/* Natural-language quick capture */}
          <NaturalLanguageInput onTaskCreated={loadTasksData} />

          {/* Top Level Metric Indicators */}
          <MetricCards tasks={tasks} />

          {/* AI Game Plan agent panel */}
          <AIActionPlan />

          {/* Alert messages */}
          <div className="space-y-3">
            {successText && (
              <div
                id="success-alert-bubble"
                className="p-3 bg-emerald-50 text-emerald-800 rounded-xl border border-emerald-100 text-xs font-medium flex items-center space-x-2 shadow-xs transition-all animate-fade-in"
              >
                <div className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                <span>{successText}</span>
              </div>
            )}

            {errorText && (
              <div
                id="error-alert-bubble"
                className="p-4 bg-rose-50 text-rose-800 rounded-xl border border-rose-100 text-xs font-medium flex items-start space-x-2 shadow-xs transition-all animate-fade-in"
              >
                <AlertCircle className="h-4 w-4 text-rose-500 mt-0.5 shrink-0" />
                <div>
                  <p className="font-semibold">Guard Logic Error</p>
                  <p className="text-rose-600/90 font-mono mt-0.5 text-[11px]">{errorText}</p>
                </div>
              </div>
            )}
          </div>

          {/* Master Workspace Split Grid */}
          <div className="grid grid-cols-12 gap-8 items-start">
            
            {/* Active Tasks Column (Left) */}
            <section className="col-span-12 lg:col-span-7 flex flex-col space-y-4" id="tasks-left-column">
              
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-white p-4 rounded-xl border border-slate-200 shadow-xs" id="controls-toolbar">
                {/* Search field */}
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Search active deadlines..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-9 pr-4 py-1.8 border border-slate-200 rounded-lg text-xs focus:outline-none focus:border-indigo-500 text-slate-700 bg-slate-50/50"
                    id="search-input-field"
                  />
                </div>

                {/* Sorting and Filters */}
                <div className="flex items-center gap-3 flex-wrap" id="mini-pills-and-sort">
                  {/* Sorting control */}
                  <div className="flex items-center bg-slate-100 p-0.5 rounded-lg border border-slate-200" id="sort-control">
                    <button
                      onClick={() => setSortBy("priority")}
                      className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-all cursor-pointer flex items-center space-x-1 ${
                        sortBy === "priority"
                          ? "bg-white text-indigo-700 shadow-xs"
                          : "text-slate-500 hover:text-slate-800"
                      }`}
                      id="sort-priority"
                      type="button"
                    >
                      <Sparkles className="h-3 w-3 text-indigo-500" />
                      <span>Score</span>
                    </button>
                    <button
                      onClick={() => setSortBy("deadline")}
                      className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-all cursor-pointer flex items-center space-x-1 ${
                        sortBy === "deadline"
                          ? "bg-white text-indigo-700 shadow-xs"
                          : "text-slate-500 hover:text-slate-800"
                      }`}
                      id="sort-deadline"
                      type="button"
                    >
                      <Calendar className="h-3 w-3 text-slate-500" />
                      <span>Deadline</span>
                    </button>
                  </div>

                  {/* Status filter belt */}
                  <div className="flex items-center gap-1.5" id="status-filters">
                    {[
                      { id: "all", label: "All" },
                      { id: "not_started", label: "Pending" },
                      { id: "in_progress", label: "Active" },
                      { id: "completed", label: "Done" },
                    ].map((p) => (
                      <button
                        key={p.id}
                        onClick={() => setStatusFilter(p.id as any)}
                        className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-all cursor-pointer ${
                          statusFilter === p.id
                            ? "bg-slate-800 text-white shadow-xs"
                            : "bg-slate-100 text-slate-500 hover:bg-slate-200/60"
                        }`}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Header count view */}
              <div className="flex items-center justify-between px-1">
                <h3 className="font-bold text-xs uppercase tracking-widest text-slate-400">Guardian Fleet Deadlines</h3>
                <div className="text-[10px] text-indigo-600 font-semibold px-2 py-0.5 bg-indigo-50 rounded" id="sort-indicator-badge">
                  {sortBy === "priority" ? "Sorted Descending by Priority Score" : "Sorted Ascending by Due Date"}
                </div>
              </div>

              {/* Tasks rendering container */}
              {loading && tasks.length === 0 ? (
                <div className="py-20 flex flex-col items-center justify-center space-y-3 text-center bg-white border border-slate-200 rounded-2xl" id="loading-fallback">
                  <RefreshCw className="h-6 w-6 text-indigo-500 animate-spin" />
                  <p className="text-xs font-medium text-slate-400">Accessing local secure loggers...</p>
                </div>
              ) : filteredTasks.length === 0 ? (
                <div className="py-16 px-4 flex flex-col items-center justify-center space-y-3 text-center bg-white border border-slate-200 rounded-2xl" id="empty-fallback">
                  <div className="h-10 w-10 bg-slate-50 rounded-xl flex items-center justify-center text-slate-400">
                    <Plus className="h-5 w-5" />
                  </div>
                  <h4 className="text-xs font-bold text-slate-700">No matching deadlines</h4>
                  <p className="text-[11px] text-slate-400 max-w-xs">
                    Your scheduling parameters have been met. Ready to receive next directive.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4" id="tasks-grid">
                  {sortedAndFilteredTasks.map((task) => {
                    const isTopPriority = top3PriorityTaskIds.includes(task.id);
                    const explanationObj = explanations.find((e) => e.taskId === task.id);

                    return (
                      <TaskCard
                        key={task.id}
                        task={task}
                        onUpdateStatus={handleUpdateStatus}
                        onEdit={(t) => setEditingTask(t)}
                        onDelete={handleDeleteTask}
                        isTopPriority={isTopPriority}
                        explanation={explanationObj?.explanation}
                        dependencyWarning={explanationObj?.dependencyWarning}
                        loadingExplanation={loadingExplanations}
                        explanationExpanded={!!expandedExplanationIds[task.id]}
                        onToggleExplanation={() => {
                          setExpandedExplanationIds((prev) => ({
                            ...prev,
                            [task.id]: !prev[task.id]
                          }));
                        }}
                      />
                    );
                  })}
                </div>
              )}

            </section>

            {/* Task Form Column (Right) */}
            <section className="col-span-12 lg:col-span-5" id="tasks-right-column">
              <div className="sticky top-4">
                <TaskForm
                  initialTask={editingTask}
                  onSave={handleSaveTask}
                  onCancel={() => {
                    setEditingTask(undefined);
                  }}
                  isSaving={isFormSaving}
                />
              </div>
            </section>

          </div>

        </div>

      </main>

    </div>
  );
}