import React, { useState, useRef } from "react";
import { Wand2, Mic, MicOff, RefreshCw, CornerDownLeft } from "lucide-react";

interface Props {
  onTaskCreated: () => void;
}

export function NaturalLanguageInput({ onTaskCreated }: Props) {
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [listening, setListening] = useState(false);
  const recognitionRef = useRef<any>(null);

  // Browser speech-to-text is built into Chrome/Edge — no library needed.
  const SpeechRecognition =
    typeof window !== "undefined"
      ? (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
      : null;
  const voiceSupported = !!SpeechRecognition;

  const toggleVoice = () => {
    if (!voiceSupported) return;
    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }
    const recognition = new SpeechRecognition();
    recognition.lang = "en-US";
    recognition.interimResults = false;
    recognition.onresult = (e: any) => {
      const transcript = e.results[0][0].transcript;
      setText((prev) => (prev ? prev + " " : "") + transcript);
    };
    recognition.onend = () => setListening(false);
    recognition.onerror = () => setListening(false);
    recognitionRef.current = recognition;
    recognition.start();
    setListening(true);
  };

  const handleSubmit = async () => {
    if (!text.trim()) return;
    try {
      setLoading(true);
      setError("");

      // 1) Ask the AI to turn the sentence into structured task fields.
      const parseRes = await fetch("/api/tasks/parse", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
      });
      if (!parseRes.ok) throw new Error("Could not understand that. Try rephrasing.");
      const fields = await parseRes.json();

      // 2) Create the task from those fields (reuses the normal create endpoint).
      const createRes = await fetch("/api/tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(fields),
      });
      if (!createRes.ok) throw new Error("Understood it, but saving failed.");

      setText("");
      onTaskCreated(); // refresh the board so the new task appears
    } catch (e: any) {
      setError(e.message || "Something went wrong.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-gradient-to-tr from-indigo-600 to-purple-600 rounded-2xl p-5 shadow-sm" id="nl-input">
      <div className="flex items-center gap-2 mb-3">
        <Wand2 className="w-4 h-4 text-white" />
        <h3 className="font-bold text-sm text-white">Add a task in plain English</h3>
      </div>

      <div className="flex items-center gap-2 bg-white rounded-xl p-1.5">
        <input
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") handleSubmit();
          }}
          placeholder='e.g. "Revise DSA before my interview next Friday"'
          className="flex-1 px-3 py-2 text-xs text-slate-700 bg-transparent focus:outline-none"
          disabled={loading}
        />

        {voiceSupported && (
          <button
            onClick={toggleVoice}
            title={listening ? "Stop listening" : "Speak"}
            className={`p-2 rounded-lg transition-all cursor-pointer ${
              listening ? "bg-rose-100 text-rose-600 animate-pulse" : "text-slate-400 hover:bg-slate-100"
            }`}
          >
            {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
          </button>
        )}

        <button
          onClick={handleSubmit}
          disabled={loading || !text.trim()}
          className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-indigo-600 text-white text-[11px] font-semibold hover:bg-indigo-700 disabled:opacity-50 transition-all cursor-pointer"
        >
          {loading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <CornerDownLeft className="w-3.5 h-3.5" />}
          <span>Add</span>
        </button>
      </div>

      {error && <p className="text-[11px] text-white/90 font-medium mt-2">{error}</p>}
      <p className="text-[10px] text-white/70 mt-2">
        The AI reads your sentence, works out the deadline, effort and importance, and creates the task.
      </p>
    </div>
  );
}