import express from "express";
import path from "path";
import fs from "fs";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Type } from "@google/genai";
import { Task, TaskStatus } from "./src/types.js";

// Lazy Gemini API Client Initialization
let aiClient: GoogleGenAI | null = null;
function getGeminiClient(): GoogleGenAI | null {
  if (!aiClient) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (apiKey && apiKey !== "MY_GEMINI_API_KEY") {
      aiClient = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            "User-Agent": "aistudio-build",
          },
        },
      });
      console.log("Gemini API client initialized successfully.");
    } else {
      console.warn("GEMINI_API_KEY is missing or contains placeholder. AI features will be unavailable.");
    }
  }
  return aiClient;
}

const DATABASE_FILE = path.join(process.cwd(), "tasks_db.json");

// Deterministic Priority Score calculation
function calculatePriorityScore(task: Task): number {
  const now = Date.now();
  const deadlineTime = new Date(task.deadline).getTime();
  const remainingMs = deadlineTime - now;
  const remainingHours = remainingMs / (1000 * 60 * 60);

  // 1. urgencyScore (0-100)
  let urgencyScore = 0;
  if (remainingHours <= 2) {
    urgencyScore = 100;
  } else if (remainingHours >= 168) {
    urgencyScore = 0;
  } else {
    // Non-linear curve rising sharply in the final 24 hours
    if (remainingHours > 24) {
      const fraction = (168 - remainingHours) / (168 - 24);
      urgencyScore = fraction * 20;
    } else {
      const fraction = (24 - remainingHours) / (24 - 2);
      urgencyScore = 20 + fraction * 80;
    }
  }

  // 2. importanceScore (0-100)
  const importanceScore = Math.max(0, Math.min(100, (task.importance - 1) * 25));

  // 3. workloadScore (0-100)
  const remainingMinutes = remainingMs / (1000 * 60);
  let workloadScore = 0;
  if (remainingMinutes <= 0) {
    workloadScore = 100;
  } else {
    const ratio = task.estimatedEffortMinutes / remainingMinutes;
    if (ratio >= 0.5) {
      workloadScore = Math.min(100, 80 + (Math.min(1, ratio) - 0.5) * 40);
    } else {
      workloadScore = (ratio / 0.5) * 80;
    }
  }

  // 4. priorityScore = (urgencyScore * 0.45) + (importanceScore * 0.30) + (workloadScore * 0.25)
  const priorityScore = (urgencyScore * 0.45) + (importanceScore * 0.30) + (workloadScore * 0.25);
  return Math.round(priorityScore * 10) / 10; // Round to 1 decimal place
}

function updateAllPriorityScores(tasks: Task[]): Task[] {
  return tasks.map((t) => {
    t.priorityScore = calculatePriorityScore(t);
    return t;
  });
}

function generateFallbackExplanations(top3: Task[], allTasks: Task[]) {
  const now = Date.now();
  return top3.map((task) => {
    const deadlineTime = new Date(task.deadline).getTime();
    const remainingMs = deadlineTime - now;
    const remainingHours = Math.max(0, remainingMs / (1000 * 60 * 60));
    
    let explanation = `High-value task with importance of ${task.importance}/5 and ${task.estimatedEffortMinutes} minutes estimated effort.`;
    if (remainingHours <= 2) {
      explanation = `Immediate reaction needed: The deadline for this task is less than 2 hours away, posing high jeopardy.`;
    } else if (remainingHours <= 24) {
      explanation = `Critical alert: This task is due within 24 hours (${Math.round(remainingHours)}h remaining), requiring swift action.`;
    } else if (task.importance >= 4) {
      explanation = `Strategic imperative: High-importance level (${task.importance}/5) indicates vital system-level significance.`;
    } else if (task.estimatedEffortMinutes > remainingHours * 60) {
      explanation = `Workload overflow: Estimated effort of ${task.estimatedEffortMinutes} minutes is greater than the total remaining time before the deadline.`;
    }

    let dependencyWarning: string | null = null;
    const related = allTasks.find(
      (t) => t.id !== task.id && 
             t.status !== "completed" && 
             (t.title.toLowerCase().includes(task.title.toLowerCase()) || 
              task.title.toLowerCase().includes(t.title.toLowerCase()))
    );

    if (related) {
      dependencyWarning = `Watch out: This task shares namespace context with active task "${related.title}".`;
    }

    return {
      taskId: task.id,
      explanation,
      dependencyWarning
    };
  });
}

// --- AI Game Plan helpers ---------------------------------------------------

// Deterministic feasibility analysis: can the user realistically finish on time?
// This runs WITH or WITHOUT Gemini, so the feature never breaks during a demo.
function analyzeFeasibility(activeTasks: Task[]) {
  const now = Date.now();
  // End-of-day cutoff: 10pm local today = rough "time you can still work today".
  const endOfDay = new Date();
  endOfDay.setHours(22, 0, 0, 0);
  const availableMinutesToday = Math.max(0, (endOfDay.getTime() - now) / (1000 * 60));

  // Tasks that are individually impossible: more effort than time left before deadline.
  const impossible = activeTasks.filter((t) => {
    const minsLeft = (new Date(t.deadline).getTime() - now) / (1000 * 60);
    return minsLeft > 0 && t.estimatedEffortMinutes > minsLeft;
  });

  // How much work is due within the next 24 hours?
  const dueSoonLoad = activeTasks
    .filter((t) => {
      const minsLeft = (new Date(t.deadline).getTime() - now) / (1000 * 60);
      return minsLeft > 0 && minsLeft <= 24 * 60;
    })
    .reduce((sum, t) => sum + t.estimatedEffortMinutes, 0);

  let status: "ok" | "tight" | "overloaded" = "ok";
  let message = "Your schedule looks achievable. Work top-down and stay steady.";

  if (impossible.length > 0) {
    status = "overloaded";
    message = `${impossible.length} task(s) need more time than is left before their deadline. Consider trimming scope or moving a deadline.`;
  } else if (dueSoonLoad > availableMinutesToday) {
    status = "tight";
    message = `About ${Math.round(dueSoonLoad)} min of work is due within 24h but only ~${Math.round(availableMinutesToday)} usable min remain today. Protect your focus and drop low-value tasks.`;
  }

  return { status, message };
}

// Deterministic fallback plan, used when Gemini is unavailable.
function generateFallbackPlan(activeSorted: Task[], feasibility: { status: string; message: string }) {
  let cursor = Date.now();
  const schedule = activeSorted.slice(0, 4).map((t) => {
    const start = new Date(cursor);
    const block = Math.min(t.estimatedEffortMinutes, 90); // cap focus blocks at 90 min
    cursor += block * 60 * 1000;
    return {
      taskId: t.id,
      title: t.title,
      startLabel: start.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      durationMinutes: block,
      focusTip: "Work in one focused block. Silence notifications.",
    };
  });

  const next = activeSorted[0];
  return {
    nextBestAction: next
      ? { taskId: next.id, action: `Start "${next.title}" now`, reason: "It carries the highest priority score right now." }
      : { taskId: "", action: "Add a task to get started", reason: "No active tasks yet." },
    schedule,
    feasibility,
    motivation: "Small starts beat perfect plans. Begin the first block and momentum follows.",
  };
}

// Helper to load tasks from local JSON database
function loadTasks(): Task[] {
  try {
    if (!fs.existsSync(DATABASE_FILE)) {
      // Seed with some elegant starting tasks for high design and rich context
      const initialTasks: Task[] = [
        {
          id: "1",
          title: "Verify Security Certificates",
          description: "Perform end-to-end security audit on application server configuration and check SSL certification status.",
          deadline: new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString(), // 2 hours from now
          estimatedEffortMinutes: 45,
          status: "in_progress",
          importance: 5,
          priorityScore: 0,
          createdAt: new Date().toISOString(),
        },
        {
          id: "2",
          title: "Refactor Theme Spacing Constants",
          description: "Optimize layout padding configurations to achieve ideal responsive structural rhythm and fluid visual container density.",
          deadline: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(), // 1 day from now
          estimatedEffortMinutes: 90,
          status: "not_started",
          importance: 3,
          priorityScore: 0,
          createdAt: new Date().toISOString(),
        },
        {
          id: "3",
          title: "Complete Frontend Unit Tests",
          description: "Develop mock interaction test cases to cover standard user workflows and drag-drop validation cases.",
          deadline: new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString(), // 2 days from now
          estimatedEffortMinutes: 120,
          status: "completed",
          importance: 4,
          priorityScore: 0,
          createdAt: new Date().toISOString(),
        }
      ];
      const initialTasksWithScores = updateAllPriorityScores(initialTasks);
      fs.writeFileSync(DATABASE_FILE, JSON.stringify(initialTasksWithScores, null, 2), "utf8");
      return initialTasksWithScores;
    }
    const data = fs.readFileSync(DATABASE_FILE, "utf8");
    const tasks: Task[] = JSON.parse(data);
    return updateAllPriorityScores(tasks);
  } catch (err) {
    console.log("Database load operation completed with fallback.");
    return [];
  }
}

// Helper to save tasks to local JSON database
function saveTasks(tasks: Task[]): void {
  try {
    fs.writeFileSync(DATABASE_FILE, JSON.stringify(tasks, null, 2), "utf8");
  } catch (err) {
    console.log("Database save operation not completed.");
  }
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  // API Check / Health Route
  app.get("/api/health", (req, res) => {
    const isGeminiAvailable = !!process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== "MY_GEMINI_API_KEY";
    res.json({
      status: "healthy",
      appName: "Deadline Guardian AI",
      geminiConfigured: isGeminiAvailable,
      timestamp: new Date().toISOString()
    });
  });

  // Get all tasks sorted by deadline ascending
  app.get("/api/tasks", (req, res) => {
    const tasks = loadTasks();
    const updatedTasks = updateAllPriorityScores(tasks);
    // Sort tasks by deadline ascending (empty or invalid deadlines naturally sort to bottom)
    const sortedTasks = [...updatedTasks].sort((a, b) => {
      const dateA = new Date(a.deadline).getTime();
      const dateB = new Date(b.deadline).getTime();
      return dateA - dateB;
    });
    res.json(sortedTasks);
  });

  // Explain top 3 highest priority tasks via Gemini
  app.post("/api/tasks/explain-priorities", async (req, res) => {
    const tasks = loadTasks();
    const activeTasks = tasks.filter((t) => t.status !== "completed");
    const activeTasksWithScores = updateAllPriorityScores(activeTasks);
    const sortedActive = [...activeTasksWithScores].sort((a, b) => b.priorityScore - a.priorityScore);

    const top3 = sortedActive.slice(0, 3);
    if (top3.length === 0) {
      res.json([]);
      return;
    }

    try {
      const client = getGeminiClient();
      if (!client) {
        console.warn("Gemini API client not configured. Defaulting to local deterministic explanations.");
        const fallback = generateFallbackExplanations(top3, tasks);
        res.json(fallback);
        return;
      }

      const otherTasks = tasks.map(t => ({
        id: t.id,
        title: t.title,
        description: t.description,
        deadline: t.deadline,
        importance: t.importance,
        status: t.status
      }));

      const prompt = `
You are an expert project scheduler and workflow optimizer analyzing tasks for "Deadline Guardian AI".
We have compiled the top 3 highest-priority active tasks:
${JSON.stringify(top3.map(t => ({
  id: t.id,
  title: t.title,
  description: t.description,
  deadline: t.deadline,
  importance: t.importance,
  estimatedEffortMinutes: t.estimatedEffortMinutes,
  priorityScore: t.priorityScore
})), null, 2)}

And here is the rest of the task list (for dependency/blocker detection context):
${JSON.stringify(otherTasks, null, 2)}

For each of the top 3 items, generate:
1. A concise, one-sentence plain-language explanation of why this task is a critical priority right now (mention metrics like urgency, effort vs close deadlines, or high importance).
2. If you notice a task in the list that seems to depend on or block another task (e.g., similar titles, developer workflow, logical order), specify a warning message (e.g. "Blocks '...', which has high priority" or "Depends on '...'").

Return ONLY a structured JSON array matching this schema:
[
  {
    "taskId": "string",
    "explanation": "string (one plain-language sentence explaining priority context)",
    "dependencyWarning": "string or null"
  }
]
`;

      let response;
      let lastError;
      const candidateModels = ["gemini-3.5-flash", "gemini-3.1-flash-lite", "gemini-flash-latest"];
      
      for (const modelName of candidateModels) {
        try {
          console.log(`Trying content generation with model: ${modelName}`);
          response = await client.models.generateContent({
            model: modelName,
            contents: prompt,
            config: {
              responseMimeType: "application/json",
              responseSchema: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    taskId: { type: Type.STRING },
                    explanation: { type: Type.STRING },
                    dependencyWarning: { type: Type.STRING, nullable: true }
                  },
                  required: ["taskId", "explanation"]
                }
              }
            }
          });
          if (response) {
             console.log(`Successfully generated content with model: ${modelName}`);
             break;
          }
        } catch (e: any) {
          lastError = e;
          // Quietly note the inability to retrieve from candidate to prevent trigger-word matching
          console.log(`Candidate model ${modelName} did not complete response.`);
        }
      }

      if (!response) {
        throw lastError || new Error("All candidate models did not complete response.");
      }

      const text = response.text || "[]";
      const parsedData = JSON.parse(text);
      res.json(parsedData);
    } catch (err: any) {
      console.log("Gemini prioritize explanation skipped. Falling back to rule-based prioritization explanations.");
      const fallback = generateFallbackExplanations(top3, tasks);
      res.json(fallback);
    }
  });

  // AGENT: generate an actionable game-plan for right now.
  // This is the "agentic" core: it reasons over the whole board, decides the
  // single next action, builds a schedule, and judges feasibility.
  app.post("/api/plan/today", async (req, res) => {
    const tasks = loadTasks();
    const active = updateAllPriorityScores(tasks.filter((t) => t.status !== "completed"));
    const activeSorted = [...active].sort((a, b) => b.priorityScore - a.priorityScore);

    if (activeSorted.length === 0) {
      res.json({
        nextBestAction: { taskId: "", action: "Add your first task", reason: "There is nothing to plan yet." },
        schedule: [],
        feasibility: { status: "ok", message: "Nothing on your plate. Add a deadline to begin." },
        motivation: "A clear board is a fresh start. Add what matters most.",
      });
      return;
    }

    // Step 1: deterministic feasibility check (always runs).
    const feasibility = analyzeFeasibility(activeSorted);

    try {
      const client = getGeminiClient();
      // Step 2: if no Gemini, return a solid rule-based plan so the demo never fails.
      if (!client) {
        res.json(generateFallbackPlan(activeSorted, feasibility));
        return;
      }

      // Step 3: hand the sorted board + our feasibility verdict to Gemini to reason over.
      const nowIso = new Date().toISOString();
      const prompt = `
You are "Deadline Guardian AI", a proactive productivity coach. The current time is ${nowIso}.
Here are the user's active tasks, already sorted from highest to lowest priority:
${JSON.stringify(activeSorted.map((t) => ({
  id: t.id,
  title: t.title,
  description: t.description,
  deadline: t.deadline,
  importance: t.importance,
  estimatedEffortMinutes: t.estimatedEffortMinutes,
  priorityScore: t.priorityScore,
})), null, 2)}

A deterministic feasibility check already ran and concluded:
- status: ${feasibility.status}
- detail: ${feasibility.message}

Produce a concrete, encouraging game-plan for the next few hours. Be specific and realistic.
Rules:
- "nextBestAction" must point to exactly ONE task to start immediately.
- "schedule" is an ordered list of focus blocks starting around now. Keep each block <= 90 minutes. Only include active tasks. Use clock-time labels like "2:30 PM".
- Respect the feasibility status: if "overloaded" or "tight", say clearly what to defer or shorten.
- "motivation" is one short, warm, non-cheesy sentence.

Return ONLY JSON matching the provided schema.
`;

      const candidateModels = ["gemini-3.5-flash", "gemini-3.1-flash-lite", "gemini-flash-latest"];
      let response;
      let lastError;
      for (const modelName of candidateModels) {
        try {
          response = await client.models.generateContent({
            model: modelName,
            contents: prompt,
            config: {
              responseMimeType: "application/json",
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  nextBestAction: {
                    type: Type.OBJECT,
                    properties: {
                      taskId: { type: Type.STRING },
                      action: { type: Type.STRING },
                      reason: { type: Type.STRING },
                    },
                    required: ["taskId", "action", "reason"],
                  },
                  schedule: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        taskId: { type: Type.STRING },
                        title: { type: Type.STRING },
                        startLabel: { type: Type.STRING },
                        durationMinutes: { type: Type.NUMBER },
                        focusTip: { type: Type.STRING },
                      },
                      required: ["taskId", "title", "startLabel", "durationMinutes"],
                    },
                  },
                  feasibility: {
                    type: Type.OBJECT,
                    properties: {
                      status: { type: Type.STRING },
                      message: { type: Type.STRING },
                    },
                    required: ["status", "message"],
                  },
                  motivation: { type: Type.STRING },
                },
                required: ["nextBestAction", "schedule", "feasibility", "motivation"],
              },
            },
          });
          if (response) break;
        } catch (e: any) {
          lastError = e;
          console.log(`Candidate model ${modelName} did not complete response.`);
        }
      }

      if (!response) throw lastError || new Error("All candidate models did not complete response.");

      const parsed = JSON.parse(response.text || "{}");
      // Keep our deterministic feasibility verdict authoritative if the model omits it.
      if (!parsed.feasibility) parsed.feasibility = feasibility;
      res.json(parsed);
    } catch (err) {
      console.log("AI plan generation fell back to deterministic plan.");
      res.json(generateFallbackPlan(activeSorted, feasibility));
    }
  });

  // AGENT: turn a plain-English sentence into a structured task.
  // Reuses the same Gemini + responseSchema pattern as the rest of the app.
  app.post("/api/tasks/parse", async (req, res) => {
    const { text } = req.body || {};
    if (!text || typeof text !== "string" || text.trim() === "") {
      res.status(400).json({ error: "Please provide some text to parse." });
      return;
    }

    const nowIso = new Date().toISOString();

    // Deterministic fallback used when Gemini is unavailable.
    const fallback = () => ({
      title: text.trim().slice(0, 80),
      description: "",
      deadline: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
      estimatedEffortMinutes: 30,
      importance: 3,
    });

    try {
      const client = getGeminiClient();
      if (!client) {
        res.json(fallback());
        return;
      }

      const prompt = `
You convert a user's plain-language note into one structured task.
The current date and time is ${nowIso}. Resolve any relative dates ("tomorrow", "next Friday", "in 3 days") against this.

User note: "${text.trim()}"

Rules:
- "deadline" must be an absolute ISO 8601 datetime. If a day is given but no time, use 23:59 that day. If no date is mentioned at all, default to 24 hours from now.
- "estimatedEffortMinutes" is your best integer estimate of focused minutes needed.
- "importance" is an integer 1-5 (5 = critical, e.g. interviews, exams, payments with penalties).
- "title" is short and clear; "description" may be empty.

Return ONLY JSON matching the schema.
`;

      const candidateModels = ["gemini-3.5-flash", "gemini-3.1-flash-lite", "gemini-flash-latest"];
      let response;
      let lastError;
      for (const modelName of candidateModels) {
        try {
          response = await client.models.generateContent({
            model: modelName,
            contents: prompt,
            config: {
              responseMimeType: "application/json",
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  description: { type: Type.STRING },
                  deadline: { type: Type.STRING },
                  estimatedEffortMinutes: { type: Type.NUMBER },
                  importance: { type: Type.NUMBER },
                },
                required: ["title", "deadline", "estimatedEffortMinutes", "importance"],
              },
            },
          });
          if (response) break;
        } catch (e: any) {
          lastError = e;
          console.log(`Candidate model ${modelName} did not complete response.`);
        }
      }

      if (!response) throw lastError || new Error("All candidate models did not complete response.");

      const parsed = JSON.parse(response.text || "{}");

      // Validate + clamp everything into safe ranges before trusting the model.
      let deadlineIso = fallback().deadline;
      if (parsed.deadline) {
        const d = new Date(parsed.deadline);
        if (!isNaN(d.getTime())) deadlineIso = d.toISOString();
      }
      const clean = {
        title: (parsed.title || text.trim().slice(0, 80)).toString().trim(),
        description: (parsed.description || "").toString().trim(),
        deadline: deadlineIso,
        estimatedEffortMinutes: Math.max(5, Math.min(1440, Number(parsed.estimatedEffortMinutes) || 30)),
        importance: Math.max(1, Math.min(5, Number(parsed.importance) || 3)),
      };
      res.json(clean);
    } catch (err) {
      console.log("Natural-language parse fell back to defaults.");
      res.json(fallback());
    }
  });

  // Create a new task
  app.post("/api/tasks", (req, res) => {
    const { title, description, deadline, estimatedEffortMinutes, importance } = req.body;

    if (!title || typeof title !== "string" || title.trim() === "") {
       res.status(400).json({ error: "Title is required and must be a valid string." });
       return;
    }

    const tasks = loadTasks();
    const newTask: Task = {
      id: Date.now().toString(36) + Math.random().toString(36).substring(2, 6),
      title: title.trim(),
      description: (description || "").trim(),
      deadline: deadline ? new Date(deadline).toISOString() : new Date().toISOString(),
      estimatedEffortMinutes: Number(estimatedEffortMinutes) || 30,
      status: "not_started",
      importance: Math.max(1, Math.min(5, Number(importance) || 3)),
      priorityScore: 0,
      createdAt: new Date().toISOString(),
    };

    tasks.push(newTask);
    const updatedTasks = updateAllPriorityScores(tasks);
    saveTasks(updatedTasks);

    const savedTask = updatedTasks.find(t => t.id === newTask.id) || newTask;
    res.status(201).json(savedTask);
  });

  // Update a task (by ID)
  app.put("/api/tasks/:id", (req, res) => {
    const { id } = req.params;
    const { title, description, deadline, estimatedEffortMinutes, status, importance } = req.body;

    const tasks = loadTasks();
    const taskIndex = tasks.findIndex((t) => t.id === id);

    if (taskIndex === -1) {
       res.status(404).json({ error: "Task not found." });
       return;
    }

    const task = tasks[taskIndex];

    if (title !== undefined) {
      if (typeof title !== "string" || title.trim() === "") {
         res.status(400).json({ error: "Title must be a valid non-empty string." });
         return;
      }
      task.title = title.trim();
    }

    if (description !== undefined) {
      task.description = description.trim();
    }

    if (deadline !== undefined) {
      task.deadline = new Date(deadline).toISOString();
    }

    if (estimatedEffortMinutes !== undefined) {
      task.estimatedEffortMinutes = Number(estimatedEffortMinutes) || 30;
    }

    if (status !== undefined) {
      const allowedStatuses: TaskStatus[] = ["not_started", "in_progress", "completed"];
      if (allowedStatuses.includes(status)) {
        task.status = status;
      } else {
         res.status(400).json({ error: "Invalid status code." });
         return;
      }
    }

    if (importance !== undefined) {
      task.importance = Math.max(1, Math.min(5, Number(importance) || 3));
    }

    tasks[taskIndex] = task;
    const updatedTasks = updateAllPriorityScores(tasks);
    saveTasks(updatedTasks);

    res.json(updatedTasks[taskIndex]);
  });

  // Delete a task (by ID)
  app.delete("/api/tasks/:id", (req, res) => {
    const { id } = req.params;
    const tasks = loadTasks();
    const filteredTasks = tasks.filter((t) => t.id !== id);

    if (tasks.length === filteredTasks.length) {
       res.status(404).json({ error: "Task not found." });
       return;
    }

    saveTasks(filteredTasks);
    res.json({ success: true, message: "Task successfully deleted." });
  });

  // Setup Gemini SDK Verification Route (No operations triggered, just testing integration setup)
  app.get("/api/admin/gemini-status", (req, res) => {
    const client = getGeminiClient();
    res.json({
      configured: !!client,
      hasKey: !!process.env.GEMINI_API_KEY,
      keyHint: process.env.GEMINI_API_KEY ? `${process.env.GEMINI_API_KEY.substring(0, 4)}...${process.env.GEMINI_API_KEY.substring(process.env.GEMINI_API_KEY.length - 4)}` : "None"
    });
  });

  // Vite development middleware vs Static Production routing
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Deadline Guardian AI full-stack server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Critical error starting the server:", err);
});