# Deadline Guardian AI

> An AI-powered productivity companion that proactively prioritizes tasks, plans your day, and helps you beat deadlines — built for the **Vibe2Ship Hackathon** (Coding Ninjas × Google Developers).

**🔗 Live App:** https://deadline-guardian-ai-1081218499332.asia-southeast1.run.app
**📄 Submission Doc:** _link added in hackathon submission_

---

## Problem Statement

**Problem Statement 1 — "The Last-Minute Life Saver."**
Most productivity tools rely on passive reminders that are easy to ignore. Deadline Guardian AI moves beyond reminders: it actively prioritizes, plans, and guides the user toward finishing real work before deadlines hit.

## What It Does

Deadline Guardian AI combines a **deterministic priority engine** with **Google Gemini-powered reasoning** to act less like a to-do list and more like a productivity coach:

- 📊 **Smart Prioritization** — every task gets an explainable Priority Score based on urgency, importance, and workload.
- 🤖 **AI Priority Explanations** — Gemini explains, in plain language, why your top tasks matter right now.
- ⚡ **AI Game Plan Agent** — one click generates your next best action, a realistic focus-block schedule, and a feasibility verdict (on track / tight / overloaded).
- 🗣️ **Natural-Language + Voice Task Creation** — type or speak a sentence like _"Revise DSA before my interview next Friday"_ and Gemini extracts the title, deadline, effort, and importance automatically.
- 📈 **Live Dashboard** — completion rate, remaining effort, and overdue alerts at a glance.

Every Gemini-powered feature has a **deterministic fallback**, so the app stays fully functional even if the AI call fails or is rate-limited.

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | React, TypeScript, Tailwind CSS |
| Backend | Node.js, Express, TypeScript |
| AI | Google Gemini API (`@google/genai`) |
| Voice | Web Speech API (browser-native) |
| Storage | JSON file-based store |
| Build | Vite |
| Deployment | Google Cloud Run (via Google AI Studio) |

## Architecture

The app keeps AI and core logic cleanly separated:

1. **Deterministic core** — priority scoring and feasibility analysis run as plain functions, independent of any AI call, so the ranking logic is transparent and always available.
2. **AI reasoning layer** — Gemini sits on top of the deterministic core to explain, plan, and parse natural language, using structured JSON output (`responseSchema`) for reliable responses.
3. **Graceful degradation** — every AI endpoint falls back to rule-based logic if Gemini is unavailable, so the demo never breaks.

## Running Locally

**Prerequisites:** Node.js

```bash
npm install
# set GEMINI_API_KEY in .env.local
npm run dev
```

View the original AI Studio project: https://ai.studio/apps/86ce8ae7-f9d2-417e-8874-b7aa3d4bdd3a

## Future Scope

- Persistent database (Firestore) in place of the current JSON file store
- Procrastination pattern memory — learns a user's deadline behavior over time
- Two-way Google Calendar integration
- Push notifications for context-aware reminders
- Habit and goal tracking

---

Built by **Divya Bhalani** for the Vibe2Ship Hackathon.
