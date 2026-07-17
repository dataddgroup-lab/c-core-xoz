/**
 * CaraAIPanel.tsx
 *
 * Cara Phase D — Safe Data Boundaries + Voice
 * - Phase C capabilities retained (human gate, approval flows, cancel-anywhere)
 * - Phase B skill pack agency retained
 * - Phase A deep intelligence retained
 *
 * DATA SAFETY: All Cara processing is local. No external API calls.
 * Conversation history is stored in React state only (not sent anywhere).
 * localStorage audit log contains only action metadata — no raw data values.
 * sanitizeCaraResponse() runs on every response before display.
 * enforceRoleScope() is applied before any data is surfaced in responses.
 *
 * VOICE: Web Speech API only — zero external calls, zero token cost.
 * Voice input (STT) via SpeechRecognition — gracefully unavailable on non-Chrome.
 * Voice output (TTS) via SpeechSynthesis — prefers natural female en-US voice.
 * Voice preference persisted to localStorage: cara-voice-enabled.
 *
 * Architecture: Right-side drawer panel. Toggled via AppLayout mode state.
 */

import { useAuth } from "@/contexts/AuthContext";
import type { UserRole } from "@/contexts/AuthContext";
import { useIsMobile } from "@/hooks/use-mobile";
import { useBackendService } from "@/hooks/useBackendService";
import {
  ExpenseCategory,
  ExpenseStatus,
  PTOStatus,
  PTOType,
} from "@/hooks/useBackendService";
import {
  computeFirmHealthSnapshot,
  generatePatternNudge,
  getUserPatterns,
  recordUserAction,
} from "@/hooks/useCaraMemory";
import {
  useAllocationsStore,
  useEmployeesStore,
  useExpensesStore,
  usePTOStore,
  useProjectsStore,
  useScenariosStore,
  useTimeEntriesStore,
} from "@/store/appStore";
import { useBQEDataMart, useBQEScenarios } from "@/store/bqeStore";
import {
  analyzeCapacity,
  analyzeResourceConflicts,
  analyzeSkillGaps,
  buildFirmHealthSnapshot,
  computePredictiveBriefing,
  getDynamicQuickPrompts,
  getTopAlerts,
  parseExpenseCommand,
  parseTimeEntryCommand,
  previewScenarioImpact,
  sanitizeCaraResponse,
  summarizeProjectHealth,
} from "@/utils/caraDataIntelligence";
import {
  buildScenarioPlainLanguageAnalysis,
  detectCancelIntent,
  detectOutOfScope,
  detectSkillIntent,
  executeApprovePTO,
  executeCreateScenario,
  executeCreateScenarioFromWalk,
  executeSubmitExpense,
  executeSubmitPTORequest,
  executeSubmitTimeEntry,
  exportPlannerData,
  getOutOfScopeResponse,
  getScenariosSummary,
  getStep3ConfigForScenario,
  getUnsubmittedEntries,
  submitExpense as skillSubmitExpense,
  submitTimeEntry as skillSubmitTimeEntry,
  walkExpenseFlow,
  walkPTOFlowForContext,
  walkPlannerFlow,
  walkProjectCreationFlow,
  walkResourceAssignmentFlow,
  walkScenarioCreationFlow,
  walkTimeEntryFlow,
} from "@/utils/caraSkillPacks";
import type {
  ApprovalPayload,
  CaraContext,
  Reversibility,
  TaskWalk,
} from "@/utils/caraSkillPacks";
import { useNavigate, useRouterState } from "@tanstack/react-router";
import {
  AlertTriangle,
  BarChart3,
  BookOpen,
  Brain,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CircleDollarSign,
  Clock,
  ExternalLink,
  FolderKanban,
  Layers,
  Lightbulb,
  Loader2,
  Mic,
  MicOff,
  RefreshCw,
  RotateCcw,
  Send,
  ShieldCheck,
  Sparkles,
  Users,
  Volume2,
  VolumeX,
  X,
  XCircle,
  Zap,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type React from "react";

// ── Types ─────────────────────────────────────────────────────────────────────

interface ChatMessage {
  id: string;
  role: "user" | "cara";
  content: string;
  timestamp: number;
  isError?: boolean;
  actions?: ActionSuggestion[];
  isTaskStep?: boolean;
  taskContext?: TaskWalkContext;
  /** When set, renders the approval gate UI */
  approvalPayload?: ApprovalPayload;
  approvalKey?: string;
}

/** Tracks Cara's step-by-step task walking state */
interface TaskWalkContext {
  taskType:
    | "time_entry"
    | "expense"
    | "scenario"
    | "onboarding"
    | "generic"
    | "pto_request"
    | "pto_approve"
    | "resource_assignment"
    | "reconcile_time"
    | "reconcile_expense"
    | "reconcile_approvals"
    | "approval_walk";
  currentStep: number;
  totalSteps: number;
  data: Record<string, unknown>;
  awaitingConfirmation?: boolean;
  /** When Cara asks an open-ended yes/no question, stores intent for continuation */
  pendingQuestion?: string;
  /** When Cara asks a confirmation, stores the pending action label */
  pendingAction?: string;
}

/** Active task walk (guided multi-step form) */
interface ActiveWalk {
  walk: TaskWalk;
  answers: Record<number, string>;
}

/** Active multi-step sequence (approval gate sequence) */
interface ActiveSequence {
  id: string;
  title: string;
  approvalKey: string;
  canCancel: boolean;
}

// Action suggestion chips — serialised to localStorage (NO React elements)
interface ActionSuggestion {
  label: string;
  href?: string;
}

// ── Icon resolver ─────────────────────────────────────────────────────────────

const ICON_MAP: Record<string, React.ReactNode> = {
  AlertTriangle: <AlertTriangle className="size-3" />,
  BarChart3: <BarChart3 className="size-3" />,
  BookOpen: <BookOpen className="size-3" />,
  Brain: <Brain className="size-3" />,
  CheckCircle2: <CheckCircle2 className="size-3" />,
  CircleDollarSign: <CircleDollarSign className="size-3" />,
  Clock: <Clock className="size-3" />,
  ExternalLink: <ExternalLink className="size-3" />,
  FolderKanban: <FolderKanban className="size-3" />,
  Layers: <Layers className="size-3" />,
  Lightbulb: <Lightbulb className="size-3" />,
  Users: <Users className="size-3" />,
  Zap: <Zap className="size-3" />,
};

function resolveIcon(name: string): React.ReactNode {
  return ICON_MAP[name] ?? <Sparkles className="size-3" />;
}

// ── Local storage helpers ─────────────────────────────────────────────────────

const STORAGE_KEY = "ccore-cara-ai-messages-v3";
const MAX_STORED = 40;

function loadMessages(): ChatMessage[] {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (!stored) return [];
    const parsed = JSON.parse(stored) as ChatMessage[];
    return parsed.map((msg) => ({
      ...msg,
      actions: msg.actions?.map(({ label, href }) => ({ label, href })),
      taskContext: undefined,
      approvalPayload: undefined, // never restore approval state
    }));
  } catch {
    return [];
  }
}

function saveMessages(messages: ChatMessage[]): void {
  try {
    const toStore = messages.slice(-MAX_STORED).map((m) => ({
      ...m,
      taskContext: undefined,
      approvalPayload: undefined, // never persist approval payloads
    }));
    localStorage.setItem(STORAGE_KEY, JSON.stringify(toStore));
  } catch {
    /* quota exceeded */
  }
}

// ── Speech Recognition browser API types + Voice hooks ───────────────────────

interface ISpeechRecognitionResult {
  readonly [index: number]: { transcript: string };
  readonly length: number;
}
interface ISpeechRecognitionResultList {
  readonly [index: number]: ISpeechRecognitionResult;
  readonly length: number;
}
interface ISpeechRecognitionEvent {
  readonly results: ISpeechRecognitionResultList;
}
interface ISpeechRecognition extends EventTarget {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: ISpeechRecognitionEvent) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
  start(): void;
  stop(): void;
}
type SpeechRecognitionConstructor = new () => ISpeechRecognition;

// ── Voice input hook (Speech-to-Text) ────────────────────────────────────────

const VOICE_ENABLED_KEY = "cara-voice-enabled";
const VOICE_BANNER_DISMISSED_KEY = "cara-voice-banner-dismissed";

interface SpeechInputHook {
  isListening: boolean;
  isAvailable: boolean;
  transcript: string;
  startListening: () => void;
  stopListening: () => void;
  clearTranscript: () => void;
}

function useSpeechInput(onTranscript: (t: string) => void): SpeechInputHook {
  const [isListening, setIsListening] = useState(false);
  const [transcript, setTranscript] = useState("");
  const recognitionRef = useRef<ISpeechRecognition | null>(null);

  const isAvailable =
    typeof window !== "undefined" &&
    ("webkitSpeechRecognition" in window || "SpeechRecognition" in window);

  const startListening = useCallback(() => {
    if (!isAvailable) return;
    const w = window as Window & {
      webkitSpeechRecognition?: SpeechRecognitionConstructor;
      SpeechRecognition?: SpeechRecognitionConstructor;
    };
    const SR = w.webkitSpeechRecognition ?? w.SpeechRecognition;
    if (!SR) return;
    const recognition = new SR();
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.lang = "en-US";

    recognition.onresult = (event: ISpeechRecognitionEvent) => {
      const current = Array.from(
        { length: event.results.length },
        (_, i) => event.results[i][0].transcript,
      ).join("");
      setTranscript(current);
      onTranscript(current);
    };
    recognition.onend = () => setIsListening(false);
    recognition.onerror = () => setIsListening(false);

    recognition.start();
    setIsListening(true);
    recognitionRef.current = recognition;
  }, [isAvailable, onTranscript]);

  const stopListening = useCallback(() => {
    recognitionRef.current?.stop();
    setIsListening(false);
  }, []);

  const clearTranscript = useCallback(() => setTranscript(""), []);

  return {
    isListening,
    isAvailable,
    transcript,
    startListening,
    stopListening,
    clearTranscript,
  };
}

// ── Voice output (Text-to-Speech) ────────────────────────────────────────────

const TTS_AVAILABLE =
  typeof window !== "undefined" && "speechSynthesis" in window;

/** Strip markdown, emoji and truncate to 200 words before speaking. */
function cleanTextForSpeech(text: string): string {
  let clean = text
    .replace(/\*\*/g, "")
    .replace(/\*/g, "")
    .replace(/#{1,6}\s?/g, "")
    .replace(/•/g, ", ")
    .replace(/[\u{1F300}-\u{1FFFF}]/gu, "")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1") // markdown links
    .trim();

  const words = clean.split(/\s+/);
  if (words.length > 200) {
    clean = `${words.slice(0, 200).join(" ")}... and more in the panel.`;
  }
  return clean;
}

function speakText(text: string): void {
  if (!TTS_AVAILABLE) return;
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(cleanTextForSpeech(text));
  const voices = window.speechSynthesis.getVoices();
  const preferredVoice =
    voices.find(
      (v) =>
        v.lang.startsWith("en") &&
        (v.name.includes("Female") ||
          v.name.includes("Samantha") ||
          v.name.includes("Google UK English Female") ||
          v.name.includes("Zira")),
    ) ?? voices.find((v) => v.lang.startsWith("en"));
  if (preferredVoice) utterance.voice = preferredVoice;
  utterance.rate = 0.95;
  utterance.pitch = 1.05;
  utterance.volume = 0.9;
  window.speechSynthesis.speak(utterance);
}

function stopSpeaking(): void {
  if (TTS_AVAILABLE) window.speechSynthesis.cancel();
}

// ── Reversibility helpers ─────────────────────────────────────────────────────

function reversibilityIcon(r: Reversibility): React.ReactNode {
  if (r === "destructive")
    return <XCircle className="size-3.5 text-destructive shrink-0" />;
  if (r === "significant")
    return <AlertTriangle className="size-3.5 text-amber-500 shrink-0" />;
  return <ShieldCheck className="size-3.5 text-accent shrink-0" />;
}

function reversibilityLabel(r: Reversibility): string {
  if (r === "destructive") return "⚠️ Cannot be undone";
  if (r === "significant") return "Significant change";
  return "Safe — reversible";
}

// ── Approval Gate UI (Phase C) ────────────────────────────────────────────────

function ApprovalGate({
  payload,
  approvalKey,
  onConfirm,
  onCancel,
}: {
  payload: ApprovalPayload;
  approvalKey: string;
  onConfirm: (key: string) => void;
  onCancel: (key: string) => void;
}) {
  const isMultiStep = payload.isMultiStepPlan && payload.steps.length > 1;

  const borderStyle =
    payload.reversibility === "destructive"
      ? {
          borderColor: "rgba(239,68,68,0.3)",
          background: "rgba(254,242,242,0.97)",
        }
      : payload.reversibility === "significant"
        ? {
            borderColor: "rgba(245,158,11,0.3)",
            background: "rgba(255,251,235,0.97)",
          }
        : {
            borderColor: "rgba(16,185,129,0.25)",
            background: "rgba(240,253,244,0.97)",
          };

  const headerStyle =
    payload.reversibility === "destructive"
      ? {
          borderBottomColor: "rgba(239,68,68,0.2)",
          background: "rgba(254,226,226,0.8)",
        }
      : payload.reversibility === "significant"
        ? {
            borderBottomColor: "rgba(245,158,11,0.2)",
            background: "rgba(254,243,199,0.8)",
          }
        : {
            borderBottomColor: "rgba(16,185,129,0.15)",
            background: "rgba(209,250,229,0.8)",
          };

  const titleColor =
    payload.reversibility === "destructive"
      ? "#dc2626"
      : payload.reversibility === "significant"
        ? "#92400e"
        : "oklch(0.42 0.18 162)";

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.97, y: 4 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      className="mt-2 rounded-xl border overflow-hidden"
      style={{ ...borderStyle, border: `1px solid ${borderStyle.borderColor}` }}
      data-ocid={`cara-ai.approval_gate.${approvalKey}`}
    >
      {/* Header */}
      <div
        className="flex items-center gap-2 px-3 py-2.5 border-b"
        style={headerStyle}
      >
        {reversibilityIcon(payload.reversibility)}
        <span
          className="text-[11px] font-bold flex-1"
          style={{ color: titleColor }}
        >
          {payload.title}
        </span>
        <span
          className="text-[9px] font-semibold px-1.5 py-0.5 rounded-full"
          style={{
            background:
              payload.reversibility === "destructive"
                ? "rgba(239,68,68,0.15)"
                : payload.reversibility === "significant"
                  ? "rgba(245,158,11,0.15)"
                  : "rgba(16,185,129,0.15)",
            color: titleColor,
          }}
        >
          {reversibilityLabel(payload.reversibility)}
        </span>
      </div>

      <div className="px-3 py-2.5 space-y-2.5">
        {/* Summary */}
        <p
          className="text-[11px] font-semibold leading-snug"
          style={{ color: "#374151" }}
        >
          {payload.summary}
        </p>

        {/* Full plan steps — shown upfront */}
        {isMultiStep && (
          <div className="space-y-1.5">
            <p
              className="text-[9px] font-bold uppercase tracking-wider"
              style={{ color: "#9ca3af" }}
            >
              Full plan — {payload.totalSteps} steps
            </p>
            {payload.steps.map((step) => (
              <div
                key={step.stepNumber}
                className="flex items-start gap-2 text-[10px]"
              >
                <div
                  className={[
                    "size-4 rounded-full flex items-center justify-center shrink-0 mt-0.5",
                  ].join(" ")}
                  style={{
                    background:
                      step.status === "completed"
                        ? "rgba(16,185,129,0.2)"
                        : step.status === "current"
                          ? "oklch(0.52 0.2 162)"
                          : "rgba(0,0,0,0.08)",
                  }}
                >
                  {step.status === "completed" ? (
                    <CheckCircle2 className="size-2.5 text-accent" />
                  ) : (
                    <span
                      className="font-mono text-[8px] leading-none"
                      style={{
                        color: step.status === "current" ? "#fff" : "#6b7280",
                      }}
                    >
                      {step.stepNumber}
                    </span>
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <span
                    style={{
                      color:
                        step.status === "current"
                          ? "#111827"
                          : step.status === "completed"
                            ? "#9ca3af"
                            : "#6b7280",
                      fontWeight: step.status === "current" ? 600 : 400,
                      textDecoration:
                        step.status === "completed" ? "line-through" : "none",
                    }}
                  >
                    {step.description}
                  </span>
                  {step.isWriteStep && step.status === "pending" && (
                    <span
                      className="ml-1 text-[8px]"
                      style={{ color: "#d1d5db" }}
                    >
                      (will pause)
                    </span>
                  )}
                  {step.status === "current" && (
                    <span
                      className="ml-1.5 inline-flex items-center text-[8px] font-bold px-1 rounded"
                      style={{
                        background: "rgba(16,185,129,0.15)",
                        color: "oklch(0.42 0.18 162)",
                      }}
                    >
                      ← now
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Single step list (non-multi-step) */}
        {!isMultiStep && payload.steps.length > 1 && (
          <div className="space-y-1">
            {payload.steps.map((step) => (
              <div
                key={step.stepNumber}
                className="flex items-center gap-1.5 text-[10px]"
              >
                <div
                  className="size-3.5 rounded-full flex items-center justify-center shrink-0"
                  style={{
                    background: step.isCompleted
                      ? "rgba(16,185,129,0.2)"
                      : step.isCurrent
                        ? "oklch(0.52 0.2 162)"
                        : "rgba(0,0,0,0.08)",
                  }}
                >
                  {step.isCompleted ? (
                    <CheckCircle2 className="size-2.5 text-accent" />
                  ) : (
                    <span
                      className="font-mono"
                      style={{ color: step.isCurrent ? "#fff" : "#6b7280" }}
                    >
                      {step.stepNumber}
                    </span>
                  )}
                </div>
                <span
                  style={{
                    color: step.isCurrent ? "#111827" : "#9ca3af",
                    fontWeight: step.isCurrent ? 600 : 400,
                  }}
                >
                  {step.description}
                </span>
              </div>
            ))}
          </div>
        )}

        {/* Impact preview */}
        {payload.impactPreview && (
          <p
            className="text-[10px] leading-snug rounded-lg px-2 py-1.5"
            style={{ background: "rgba(0,0,0,0.04)", color: "#6b7280" }}
          >
            {payload.impactPreview}
          </p>
        )}

        {/* Warning text */}
        {payload.warningText && (
          <div
            className="flex items-start gap-1.5 rounded-lg px-2 py-1.5"
            style={{
              background: "rgba(245,158,11,0.1)",
              border: "1px solid rgba(245,158,11,0.2)",
            }}
          >
            <AlertTriangle className="size-3 text-amber-500 shrink-0 mt-0.5" />
            <p
              className="text-[10px] leading-snug"
              style={{ color: "#92400e" }}
            >
              {payload.warningText}
            </p>
          </div>
        )}

        {/* Multi-step notice */}
        {isMultiStep && (
          <p className="text-[9px] italic" style={{ color: "#d1d5db" }}>
            I'll pause at each step for your confirmation. You can stop at any
            point.
          </p>
        )}
      </div>

      {/* Action buttons */}
      <div className="flex gap-2 px-3 pb-3">
        <button
          type="button"
          onClick={() => onConfirm(approvalKey)}
          data-ocid={`cara-ai.approval_gate.${approvalKey}.confirm_button`}
          className="flex-1 text-[11px] font-bold py-2.5 rounded-lg transition-all active:scale-95"
          style={{
            background:
              payload.reversibility === "destructive"
                ? "#dc2626"
                : "oklch(0.52 0.2 162)",
            color: "#fff",
            boxShadow: "0 2px 8px rgba(16,185,129,0.3)",
          }}
        >
          ✦ {payload.actionLabel || "Make It So"}
        </button>
        <button
          type="button"
          onClick={() => onCancel(approvalKey)}
          data-ocid={`cara-ai.approval_gate.${approvalKey}.cancel_button`}
          className="flex-1 text-[11px] font-medium py-2.5 rounded-lg transition-all"
          style={{
            background: "rgba(0,0,0,0.05)",
            color: "#6b7280",
            border: "1px solid rgba(0,0,0,0.1)",
          }}
        >
          {payload.cancelLabel}
        </button>
      </div>
    </motion.div>
  );
}

// ── Task Walk UI ──────────────────────────────────────────────────────────────

function TaskWalkPanel({
  activeWalk,
  onAnswer,
  onCancel,
}: {
  activeWalk: ActiveWalk;
  onAnswer: (stepNum: number, answer: string) => void;
  onCancel: () => void;
}) {
  const { walk } = activeWalk;
  const currentStep = walk.steps.find((s) => s.stepNumber === walk.currentStep);
  const [localAnswer, setLocalAnswer] = useState("");

  if (!currentStep) return null;

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="shrink-0 px-3 py-3"
      style={{
        borderTop: "1.5px solid rgba(16,185,129,0.25)",
        background: "rgba(240,253,244,0.95)",
      }}
      data-ocid="cara-ai.task_walk_panel"
    >
      {/* Walk header */}
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-1.5">
          <BookOpen className="size-3 text-accent" />
          <span
            className="text-[10px] font-bold"
            style={{ color: "oklch(0.42 0.18 162)" }}
          >
            {walk.title}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[10px]" style={{ color: "#9ca3af" }}>
            Step {walk.currentStep}/{walk.totalSteps}
          </span>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Cancel walkthrough"
            data-ocid="cara-ai.task_walk_panel.cancel_button"
            className="text-[10px] font-medium transition-colors"
            style={{ color: "#9ca3af" }}
          >
            ✕ cancel
          </button>
        </div>
      </div>

      {/* Progress bar */}
      <div className="flex gap-0.5 mb-2.5">
        {walk.steps.map((s) => (
          <div
            key={s.stepNumber}
            className={[
              "h-1 rounded-full flex-1 transition-all",
              s.stepNumber < walk.currentStep
                ? "bg-accent"
                : s.stepNumber === walk.currentStep
                  ? "bg-accent/60"
                  : "bg-muted/40",
            ].join(" ")}
          />
        ))}
      </div>

      {/* Step message */}
      <p className="text-[11px] leading-snug mb-2" style={{ color: "#374151" }}>
        {currentStep.message}
      </p>

      {/* Input — pills for select, buttons for confirm, text/number/date for others */}
      {currentStep.question && (
        <div className="space-y-2">
          {currentStep.inputType === "select" && currentStep.options ? (
            /* ── Pill-based selection (no dropdown needed) ── */
            <div className="flex flex-wrap gap-1.5">
              {currentStep.options.map((opt) => (
                <button
                  key={opt}
                  type="button"
                  data-ocid={`cara-ai.task_walk_panel.pill.${opt.toLowerCase().replace(/\s+/g, "_")}`}
                  onClick={() => {
                    setLocalAnswer(opt);
                    onAnswer(currentStep.stepNumber, opt);
                    setLocalAnswer("");
                  }}
                  className={[
                    "inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold transition-all active:scale-95",
                    localAnswer === opt ? "" : "",
                  ].join(" ")}
                  style={{
                    background:
                      localAnswer === opt
                        ? "oklch(0.52 0.2 162)"
                        : "rgba(255,255,255,0.95)",
                    border:
                      localAnswer === opt
                        ? "1.5px solid oklch(0.52 0.2 162)"
                        : "1.5px solid rgba(16,185,129,0.4)",
                    color: localAnswer === opt ? "#fff" : "#374151",
                    boxShadow: "0 1px 3px rgba(0,0,0,0.08)",
                  }}
                >
                  {opt}
                </button>
              ))}
            </div>
          ) : currentStep.inputType === "confirm" ? (
            <button
              type="button"
              onClick={() => {
                onAnswer(currentStep.stepNumber, "confirmed");
                setLocalAnswer("");
              }}
              data-ocid="cara-ai.task_walk_panel.confirm_button"
              className="w-full text-[11px] font-bold py-2 rounded-lg transition-all"
              style={{
                background: "oklch(0.52 0.2 162)",
                color: "#fff",
              }}
            >
              Yes, continue ›
            </button>
          ) : (
            <div className="flex gap-2">
              <input
                type={
                  currentStep.inputType === "number"
                    ? "number"
                    : currentStep.inputType === "date"
                      ? "date"
                      : "text"
                }
                value={localAnswer}
                onChange={(e) => setLocalAnswer(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && localAnswer.trim()) {
                    onAnswer(currentStep.stepNumber, localAnswer.trim());
                    setLocalAnswer("");
                  }
                }}
                placeholder={currentStep.placeholder ?? currentStep.question}
                data-ocid="cara-ai.task_walk_panel.input"
                className="flex-1 text-xs px-2 py-1.5 rounded-lg focus:outline-none transition-all"
                style={{
                  background: "rgba(255,255,255,0.97)",
                  border: "1.5px solid rgba(16,185,129,0.35)",
                  color: "#111827",
                  outline: "none",
                  boxShadow: "0 1px 3px rgba(0,0,0,0.06)",
                }}
              />
              <button
                type="button"
                onClick={() => {
                  if (localAnswer.trim()) {
                    onAnswer(currentStep.stepNumber, localAnswer.trim());
                    setLocalAnswer("");
                  }
                }}
                disabled={!localAnswer.trim()}
                data-ocid="cara-ai.task_walk_panel.next_button"
                className="text-[10px] font-semibold px-3 py-1.5 rounded-lg disabled:opacity-40 disabled:cursor-not-allowed transition-all"
                style={{
                  background: "oklch(0.52 0.2 162)",
                  color: "#fff",
                }}
              >
                Next ›
              </button>
            </div>
          )}
        </div>
      )}
    </motion.div>
  );
}

// ── Active Sequence Cancel Banner ─────────────────────────────────────────────

function SequenceCancelBanner({
  sequence,
  onCancel,
}: {
  sequence: ActiveSequence;
  onCancel: () => void;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, height: 0 }}
      animate={{ opacity: 1, height: "auto" }}
      exit={{ opacity: 0, height: 0 }}
      transition={{ duration: 0.15 }}
      className="shrink-0 px-3 py-2 flex items-center justify-between gap-2"
      style={{
        background: "rgba(240,253,244,0.95)",
        borderBottom: "1px solid rgba(16,185,129,0.2)",
      }}
      data-ocid="cara-ai.sequence_cancel_banner"
    >
      <div className="flex items-center gap-1.5 min-w-0">
        <div
          className="size-1.5 rounded-full animate-pulse shrink-0"
          style={{ background: "oklch(0.52 0.2 162)" }}
        />
        <span className="text-[10px] truncate" style={{ color: "#374151" }}>
          Sequence in progress: <strong>{sequence.title}</strong>
        </span>
      </div>
      <button
        type="button"
        onClick={onCancel}
        data-ocid="cara-ai.sequence_cancel_banner.cancel_button"
        className="text-[10px] font-medium shrink-0 flex items-center gap-1 transition-colors"
        style={{ color: "#9ca3af" }}
      >
        <X className="size-2.5" />
        Cancel sequence
      </button>
    </motion.div>
  );
}

// ── Contextual chip builder ───────────────────────────────────────────────────
// Produces data-aware next-step chips. Never includes chips irrelevant to current state.

function buildContextualChips(
  userRole: UserRole,
  screenLabel: string,
  _projects: ReturnType<typeof useProjectsStore>["data"],
  scenarios: ReturnType<typeof useScenariosStore>["data"],
  expenses: ReturnType<typeof useExpensesStore>["data"],
  allocations: ReturnType<typeof useAllocationsStore>["data"],
  employees: ReturnType<typeof useEmployeesStore>["data"],
): ActionSuggestion[] {
  const canSeeFinancials = userRole !== "staff";
  const canApprove = ["admin", "principal", "project_manager"].includes(
    userRole,
  );

  const pendingExpenses = expenses.filter(
    (e) => e.status === "Submitted" || e.status === "ManagerApproved",
  ).length;

  const allocByUser: Record<string, number> = {};
  for (const a of allocations) {
    allocByUser[a.userId] =
      (allocByUser[a.userId] ?? 0) + (a.weeklyCapHours ?? 0);
  }
  const hasOverAllocated = employees.some((e) => {
    const cap = e.weeklyHours ?? 40;
    return (allocByUser[e.id] ?? 0) > cap;
  });

  const screen = screenLabel.toLowerCase();

  if (screen.includes("scenario builder") || screen.includes("scenario")) {
    const chips: ActionSuggestion[] = [
      { label: "Help me create a scenario", href: "/scenario" },
      { label: "What resources are needed?", href: "/scenario" },
    ];
    if (scenarios.length >= 2)
      chips.push({ label: "Compare my scenarios", href: "/scenario" });
    if (scenarios.length > 0)
      chips.push({
        label: "Run analysis on latest scenario",
        href: "/scenario",
      });
    return chips.slice(0, 4);
  }

  if (screen.includes("planner") || screen.includes("importer")) {
    return [
      { label: "Who is over-allocated in my plan?", href: "/bqe-planner" },
      { label: "Show skill gaps in current plan", href: "/bqe-planner" },
      { label: "Walk me through the planner", href: "/bqe-planner" },
      { label: "Export plan for Power BI", href: "/bqe-planner" },
    ];
  }

  if (screen.includes("time entry")) {
    return [
      { label: "Log time for today", href: "/time-entry" },
      { label: "Show my hours this week", href: "/time-entry" },
      { label: "What projects am I on?", href: "/projects" },
    ];
  }

  if (screen.includes("projects")) {
    const chips: ActionSuggestion[] = [
      { label: "Show budget health", href: "/projects" },
      { label: "Who is working on this?", href: "/resources" },
    ];
    if (canSeeFinancials)
      chips.push({ label: "Which project is over budget?", href: "/projects" });
    return chips;
  }

  if (screen.includes("team") || screen.includes("hr")) {
    const chips: ActionSuggestion[] = [];
    if (hasOverAllocated)
      chips.push({ label: "Show over-allocated staff", href: "/resources" });
    chips.push({ label: "Who is available this week?", href: "/resources" });
    if (canApprove && pendingExpenses > 0)
      chips.push({
        label: `Approve ${pendingExpenses} pending expenses`,
        href: "/expenses",
      });
    return chips.slice(0, 4);
  }

  // Dashboard / default
  const chips: ActionSuggestion[] = [];
  chips.push({ label: "What needs my attention?", href: "/dashboard" });
  if (canSeeFinancials)
    chips.push({ label: "Budget health summary", href: "/projects" });
  if (canApprove && pendingExpenses > 0)
    chips.push({
      label: `Approve ${pendingExpenses} expenses`,
      href: "/expenses",
    });
  if (hasOverAllocated)
    chips.push({ label: "Show over-allocated staff", href: "/resources" });
  chips.push({ label: "Help me log time", href: "/time-entry" });
  return chips.slice(0, 4);
}

// ── True fallback intent classifier ──────────────────────────────────────────
// Called when no specific pattern matched. Classifies by semantic signals and
// returns data-aware answers. NEVER returns a canned generic paragraph.

function classifyAndRespond(
  message: string,
  userName: string,
  userRole: UserRole,
  _screenLabel: string,
  projects: ReturnType<typeof useProjectsStore>["data"],
  employees: ReturnType<typeof useEmployeesStore>["data"],
  allocations: ReturnType<typeof useAllocationsStore>["data"],
  expenses: ReturnType<typeof useExpensesStore>["data"],
  ptoRequests: ReturnType<typeof usePTOStore>["data"],
  timeEntries: ReturnType<typeof useTimeEntriesStore>["data"],
  scenarios: ReturnType<typeof useScenariosStore>["data"],
  _bqeMart: ReturnType<typeof useBQEDataMart>["mart"],
): ResponsePayload {
  const msg = message.toLowerCase();
  const canSeeFinancials = userRole !== "staff";
  const isFirmRole = userRole === "admin" || userRole === "principal";

  // ── Phase 5: Firm-wide intelligence (admin/principal only) ────────────────
  if (isFirmRole) {
    // "How are we doing / firm health / overall status / firm overview / team status"
    if (
      /firm health|overall status|how are we doing|firm overview|team status|how is the firm|firm doing/i.test(
        msg,
      )
    ) {
      const snapshot = computeFirmHealthSnapshot(
        projects,
        employees,
        allocations,
        expenses,
        ptoRequests,
        timeEntries,
        "",
      );
      const emoji =
        snapshot.overallHealth === "green"
          ? "🟢"
          : snapshot.overallHealth === "yellow"
            ? "🟡"
            : "🔴";
      const healthLabel =
        snapshot.overallHealth === "green"
          ? "all systems healthy"
          : snapshot.overallHealth === "yellow"
            ? "some attention needed"
            : "needs immediate attention";

      const lines: string[] = [
        `**Overall: ${emoji} ${snapshot.healthScore}/100 — ${healthLabel}**`,
        "",
      ];
      if (snapshot.projectsAtRisk.length > 0) {
        for (const p of snapshot.projectsAtRisk.slice(0, 2)) {
          lines.push(
            `• **${p.name}** is at ${p.budgetUsedPct}% of budget — needs review`,
          );
        }
      }
      if (snapshot.overAllocatedPeople.length > 0) {
        for (const p of snapshot.overAllocatedPeople.slice(0, 2)) {
          lines.push(
            `• **${p.name}** is over-allocated by ${p.allocatedHours - p.capacityHours}h this week`,
          );
        }
      }
      if (snapshot.pendingApprovalsTotal > 0) {
        lines.push(
          `• **${snapshot.pendingApprovalsTotal} approval${snapshot.pendingApprovalsTotal > 1 ? "s" : ""}** waiting (expenses + PTO)`,
        );
      }
      if (snapshot.teamMembersWithoutTimeThisWeek.length > 0) {
        lines.push(
          `• **${snapshot.teamMembersWithoutTimeThisWeek.length} team member${snapshot.teamMembersWithoutTimeThisWeek.length > 1 ? "s haven't" : " hasn't"}** logged time this week`,
        );
      }
      if (
        snapshot.projectsAtRisk.length === 0 &&
        snapshot.overAllocatedPeople.length === 0 &&
        snapshot.pendingApprovalsTotal === 0 &&
        snapshot.teamMembersWithoutTimeThisWeek.length === 0
      ) {
        lines.push("• All projects on budget ✓");
        lines.push("• Team capacity balanced ✓");
        lines.push("• No pending approvals ✓");
      }
      lines.push("", "Want me to walk through any of these?");

      return {
        text: lines.join("\n"),
        actions: [
          { label: "Review at-risk projects", href: "/projects" },
          { label: "See over-allocations", href: "/resources" },
          { label: "Process approvals", href: "/expenses" },
          { label: "Check time sheets", href: "/time-entry" },
        ].slice(0, 4),
        taskContext: {
          taskType: "generic",
          currentStep: 1,
          totalSteps: 1,
          data: { context: "firm_health_walkthrough" },
          awaitingConfirmation: true,
          pendingQuestion: "firm_health_deep_dive",
        },
      };
    }

    // "Who hasn't logged time / missing time / team time sheets"
    if (
      /who hasn.?t logged|missing time|team time|time sheet status|who.?s missing|haven.?t submitted time/i.test(
        msg,
      )
    ) {
      const now = new Date();
      const dayOfWeek = now.getDay() === 0 ? 7 : now.getDay();
      const monday = new Date(now);
      monday.setDate(now.getDate() - (dayOfWeek - 1));
      monday.setHours(0, 0, 0, 0);
      const sunday = new Date(monday);
      sunday.setDate(monday.getDate() + 6);
      sunday.setHours(23, 59, 59, 999);

      const usersWithTime = new Set(
        timeEntries
          .filter((te) => {
            const d = new Date(te.date);
            return d >= monday && d <= sunday;
          })
          .map((te) => te.userId),
      );
      const missing = employees.filter((e) => !usersWithTime.has(e.id));

      if (missing.length === 0) {
        return {
          text: `Great news — all ${employees.length} team members have logged time this week! Everyone's submitted for the current period.`,
          actions: [{ label: "View Time Entries", href: "/time-entry" }],
        };
      }

      const names = missing
        .slice(0, 5)
        .map((e) => `• **${e.name}**`)
        .join("\n");
      const extra =
        missing.length > 5 ? `\n...and ${missing.length - 5} more` : "";
      return {
        text: `**${missing.length} team member${missing.length > 1 ? "s haven't" : " hasn't"} logged time this week:**\n\n${names}${extra}\n\nWant me to list their project assignments so you can follow up?`,
        actions: [
          { label: "Time Entry", href: "/time-entry" },
          { label: "Team", href: "/team" },
        ],
      };
    }

    // "Over-allocated / capacity issues / resource conflicts"
    if (
      /over.?allocated|capacity issues|resource conflicts|too many hours|over capacity/i.test(
        msg,
      )
    ) {
      const allocByUser: Record<string, number> = {};
      for (const a of allocations) {
        allocByUser[a.userId] =
          (allocByUser[a.userId] ?? 0) + (a.weeklyCapHours ?? 0);
      }
      const overAllocated = employees.filter((e) => {
        const cap = e.weeklyHours ?? 40;
        return (allocByUser[e.id] ?? 0) > cap;
      });

      if (overAllocated.length === 0) {
        return {
          text: `No one on your team is over-allocated right now — capacity looks balanced across all ${employees.length} staff members. Want me to show the full utilisation breakdown?`,
          actions: [{ label: "Resource Planning", href: "/resources" }],
        };
      }

      const lines = overAllocated.slice(0, 4).map((e) => {
        const cap = e.weeklyHours ?? 40;
        const alloc = allocByUser[e.id] ?? 0;
        const over = alloc - cap;
        const projs = allocations
          .filter((a) => a.userId === e.id)
          .map((a) => projects.find((p) => p.id === a.projectId)?.name ?? "")
          .filter(Boolean)
          .slice(0, 2)
          .join(", ");
        return `• **${e.name}** — ${over}h over capacity (${alloc}h of ${cap}h/week)${projs ? ` on ${projs}` : ""}`;
      });

      return {
        text: `**${overAllocated.length} over-allocated staff member${overAllocated.length > 1 ? "s" : ""}:**\n\n${lines.join("\n")}\n\nWant me to create a rebalancing scenario in the Scenario Builder?`,
        actions: [
          { label: "Resource Planning", href: "/resources" },
          { label: "Scenario Builder", href: "/scenario" },
        ],
        taskContext: {
          taskType: "generic",
          currentStep: 1,
          totalSteps: 1,
          data: { context: "rebalance_scenario" },
          awaitingConfirmation: true,
          pendingQuestion: "create_rebalance_scenario",
        },
      };
    }

    // "Pending approvals / approval queue / what needs approval"
    // Count is loaded from canister at walk time — no store-based counts here
    if (
      /pending approvals|approval queue|what needs approval|items for approval|needs my review/i.test(
        msg,
      )
    ) {
      return {
        text: `I'll pull your live approval queue from the backend right now. Want me to walk through them one by one?`,
        actions: [
          { label: "Walk me through them", href: "" },
          { label: "Review Expenses", href: "/expenses" },
          { label: "Review PTO", href: "/pto" },
        ],
        taskContext: {
          taskType: "generic",
          currentStep: 1,
          totalSteps: 1,
          data: {
            context: "approval_walkthrough",
          },
          awaitingConfirmation: true,
          pendingQuestion: "walk_approvals",
        },
      };
    }
  }

  // Resource / allocation queries
  if (
    /resource|allocat|available|capacity|who can|who is|staffing|headcount|bandwidth/i.test(
      msg,
    )
  ) {
    // Compute per-employee allocation
    const allocByUser: Record<string, number> = {};
    for (const a of allocations) {
      allocByUser[a.userId] =
        (allocByUser[a.userId] ?? 0) + (a.weeklyCapHours ?? 0);
    }
    const overAllocated = employees.filter((e) => {
      const cap = e.weeklyHours ?? 40;
      return (allocByUser[e.id] ?? 0) > cap;
    });
    const underUtilised = employees.filter((e) => {
      const cap = e.weeklyHours ?? 40;
      const alloc = allocByUser[e.id] ?? 0;
      return alloc < cap * 0.5 && alloc >= 0;
    });
    const activeProjects = projects.filter((p) => p.status === "active");
    const unresourced = activeProjects.filter(
      (p) => !allocations.some((a) => a.projectId === p.id),
    );

    const lines: string[] = [];
    if (overAllocated.length > 0) {
      lines.push("**Over-allocated (need relief):**");
      for (const e of overAllocated.slice(0, 3)) {
        const cap = e.weeklyHours ?? 40;
        const alloc = allocByUser[e.id] ?? 0;
        const pct = Math.round((alloc / cap) * 100);
        const projs = allocations
          .filter((a) => a.userId === e.id)
          .map((a) => projects.find((p) => p.id === a.projectId)?.name ?? "")
          .filter(Boolean)
          .slice(0, 2)
          .join(", ");
        lines.push(
          `• **${e.name}** is at ${pct}% capacity (${alloc}h of ${cap}h/week)${projs ? ` — on ${projs}` : ""}`,
        );
      }
    }
    if (underUtilised.length > 0) {
      lines.push("\n**Available capacity:**");
      for (const e of underUtilised.slice(0, 3)) {
        const cap = e.weeklyHours ?? 40;
        const free = cap - (allocByUser[e.id] ?? 0);
        lines.push(`• **${e.name}** has ${free}h/week available`);
      }
    }
    if (unresourced.length > 0) {
      lines.push("\n**Projects with no resources assigned:**");
      for (const p of unresourced.slice(0, 2)) {
        lines.push(`• **${p.name}**`);
      }
    }

    if (lines.length === 0) {
      return {
        text: `Your team of **${employees.length}** looks well-matched to the current ${activeProjects.length} active projects — no obvious over-allocation or gaps. Want me to run a deeper conflict analysis, or help you model a change in the Scenario Builder?`,
        actions: [
          { label: "Resource Planning", href: "/resources" },
          { label: "Scenario Builder", href: "/scenario" },
        ],
        taskContext: {
          taskType: "generic",
          currentStep: 1,
          totalSteps: 1,
          data: {},
          awaitingConfirmation: true,
          pendingQuestion: "resource_deep_dive",
          pendingAction: "Open Resource Planning",
        },
      };
    }

    const suggestion =
      overAllocated.length > 0 && underUtilised.length > 0
        ? `\n\n**Best move:** Shift some hours from **${overAllocated[0]?.name}** to **${underUtilised[0]?.name}** (${underUtilised[0] ? (underUtilised[0].weeklyHours ?? 40) - (allocByUser[underUtilised[0].id] ?? 0) : 0}h free). Use the Scenario Builder to model it safely first. Want me to walk you through that?`
        : overAllocated.length > 0
          ? "\n\nBest fix: use the **Scenario Builder** to model a resource rebalance before making it live. Want me to create a scenario for this?"
          : "";

    return {
      text: `Here's the resource picture right now:\n\n${lines.join("\n")}${suggestion}`,
      actions: [
        { label: "Resource Planning", href: "/resources" },
        { label: "Model in Scenario Builder", href: "/scenario" },
      ],
      taskContext: suggestion
        ? {
            taskType: "generic",
            currentStep: 1,
            totalSteps: 1,
            data: { context: "resource_rebalance" },
            awaitingConfirmation: true,
            pendingQuestion: "create_rebalance_scenario",
          }
        : undefined,
    };
  }

  // Budget / financial queries
  if (
    canSeeFinancials &&
    /budget|cost|spent|financial|invoice|billing|burn rate|overrun|money/i.test(
      msg,
    )
  ) {
    const activeProjects = projects.filter((p) => p.status === "active");
    if (activeProjects.length === 0) {
      return {
        text: "No active projects found yet — start by creating a project in the Projects section, then budget tracking will kick in automatically.",
        actions: [{ label: "Projects", href: "/projects" }],
      };
    }
    const projectHealth = activeProjects.map((p) => {
      const pct = p.budget > 0 ? Math.round((p.spent / p.budget) * 100) : 0;
      return { ...p, pct, overBy: p.spent > p.budget ? p.spent - p.budget : 0 };
    });
    const overBudget = projectHealth.filter((p) => p.pct >= 100);
    const nearBudget = projectHealth.filter((p) => p.pct >= 80 && p.pct < 100);
    const healthy = projectHealth.filter((p) => p.pct < 80);

    const lines: string[] = [];
    for (const p of overBudget) {
      lines.push(
        `• **${p.name}** is over budget by $${p.overBy.toLocaleString()} (${p.pct}% of $${p.budget.toLocaleString()})`,
      );
    }
    for (const p of nearBudget) {
      lines.push(
        `• **${p.name}** is at ${p.pct}% — $${(p.budget - p.spent).toLocaleString()} remaining`,
      );
    }

    if (overBudget.length === 0 && nearBudget.length === 0) {
      return {
        text: `All ${healthy.length} active projects are within budget. The tightest is at **${Math.max(...healthy.map((p) => p.pct))}%** of budget. Want me to walk you through the Projects detail view to see the phase-level breakdown?`,
        actions: [{ label: "View Projects", href: "/projects" }],
        taskContext: {
          taskType: "generic",
          currentStep: 1,
          totalSteps: 1,
          data: { context: "budget_walk" },
          awaitingConfirmation: true,
          pendingQuestion: "walk_budget_detail",
        },
      };
    }

    const intro =
      overBudget.length > 0
        ? `**${overBudget.length} project${overBudget.length > 1 ? "s are" : " is"} over budget:**\n${lines.join("\n")}`
        : `**${nearBudget.length} project${nearBudget.length > 1 ? "s are" : " is"} approaching budget limits:**\n${lines.join("\n")}`;

    return {
      text: `${intro}\n\nFor each: open the Project Detail → check which phase is burning fastest → verify time entries are submitted. Want me to walk you through the recovery options for the most critical project?`,
      actions: [
        { label: "View Projects", href: "/projects" },
        { label: "Scenario Builder", href: "/scenario" },
      ],
      taskContext: {
        taskType: "generic",
        currentStep: 1,
        totalSteps: 1,
        data: {
          context: "budget_recovery",
          project: overBudget[0]?.name ?? nearBudget[0]?.name,
        },
        awaitingConfirmation: true,
        pendingQuestion: "walk_budget_recovery",
      },
    };
  }

  // Priority / focus queries
  if (
    /focus|priorit|what should|what do i|today|attention|important|first|urgent|critical/i.test(
      msg,
    )
  ) {
    const canApprove = ["admin", "principal", "project_manager"].includes(
      userRole,
    );
    const pendingExpenses = expenses.filter(
      (e) => e.status === "Submitted" || e.status === "ManagerApproved",
    );
    const pendingPTO = ptoRequests.filter((r) => r.status === "Submitted");
    const draftEntries = timeEntries.filter((e) => e.status === "draft");
    const overBudgetProjects = projects.filter(
      (p) => p.status === "active" && p.budget > 0 && p.spent > p.budget * 0.9,
    );

    const items: string[] = [];

    if (userRole === "staff") {
      if (draftEntries.length > 0)
        items.push(
          `Log and submit your **${draftEntries.length} unsubmitted time ${draftEntries.length === 1 ? "entry" : "entries"}**`,
        );
      const myPending = expenses.filter(
        (e) => e.status === "Draft" || e.status === "Submitted",
      );
      if (myPending.length > 0)
        items.push(
          `Review your **${myPending.length} pending expense${myPending.length > 1 ? "s" : ""}**`,
        );
      if (items.length === 0)
        items.push("Everything looks caught up — nothing urgently pending");
    } else {
      if (overBudgetProjects.length > 0)
        items.push(
          `**${overBudgetProjects.length} project${overBudgetProjects.length > 1 ? "s are" : " is"} over 90% budget** — ${overBudgetProjects
            .slice(0, 2)
            .map((p) => p.name)
            .join(", ")}`,
        );
      if (canApprove && pendingExpenses.length > 0)
        items.push(
          `**${pendingExpenses.length} expense${pendingExpenses.length > 1 ? "s" : ""} awaiting your approval**`,
        );
      if (canApprove && pendingPTO.length > 0)
        items.push(
          `**${pendingPTO.length} PTO request${pendingPTO.length > 1 ? "s" : ""} to review**`,
        );
      if (draftEntries.length > 0 && userRole === "project_manager")
        items.push(
          `**${draftEntries.length} unsubmitted time entries** across your projects`,
        );
      if (items.length === 0)
        items.push(
          "No critical items — good shape. Consider reviewing Scenario Builder drafts",
        );
    }

    const listText = items.map((it, i) => `${i + 1}. ${it}`).join("\n");
    const topItem = items[0] ?? "";

    const actions: ActionSuggestion[] = [];
    if (overBudgetProjects.length > 0)
      actions.push({ label: "View Projects", href: "/projects" });
    if (canApprove && pendingExpenses.length > 0)
      actions.push({ label: "Review Expenses", href: "/expenses" });
    if (canApprove && pendingPTO.length > 0)
      actions.push({ label: "Review PTO", href: "/pto" });
    if (draftEntries.length > 0)
      actions.push({ label: "Time Entry", href: "/time-entry" });

    const followUp =
      items.length > 0
        ? `\n\nWant me to walk you through the first one — **${topItem.replace(/\*\*/g, "")}**?`
        : "";

    return {
      text: `Here are your top priorities right now, ${userName}:\n\n${listText}${followUp}`,
      actions: actions.slice(0, 3),
      taskContext: followUp
        ? {
            taskType: "generic",
            currentStep: 1,
            totalSteps: 1,
            data: { context: "priority_walkthrough", topItem },
            awaitingConfirmation: true,
            pendingQuestion: "walk_top_priority",
          }
        : undefined,
    };
  }

  // Approval queries
  if (/approv|pending|waiting|review.*request|need.*my.*ok/i.test(msg)) {
    const canApprove = ["admin", "principal", "project_manager"].includes(
      userRole,
    );
    if (!canApprove) {
      return {
        text: "Your role doesn't have approval permissions. If you're waiting on an approval, reach out to your Project Manager or Admin — they'll get a notification once they log in.",
        actions: [{ label: "Dashboard", href: "/dashboard" }],
      };
    }
    const pendingExpenses = expenses.filter(
      (e) => e.status === "Submitted" || e.status === "ManagerApproved",
    );
    const pendingPTO = ptoRequests.filter((r) => r.status === "Submitted");

    if (pendingExpenses.length === 0 && pendingPTO.length === 0) {
      return {
        text: "Nothing pending approval right now — you're caught up! I'll surface items here as soon as team members submit them.",
        actions: [
          { label: "Expenses", href: "/expenses" },
          { label: "PTO", href: "/pto" },
        ],
      };
    }

    const expLines = pendingExpenses.slice(0, 3).map((e) => {
      const who =
        employees.find((em) => em.id === e.employeeId)?.name ??
        e.employeeName ??
        "a team member";
      return `• **${who}** — $${(e.amount ?? 0).toLocaleString()} for ${e.description ?? "expense"} (${e.status})`;
    });
    const ptoLines = pendingPTO.slice(0, 2).map((r) => {
      const who =
        employees.find((em) => em.id === r.employeeId)?.name ??
        r.employeeName ??
        "a team member";
      return `• **${who}** — ${r.startDate ?? "?"} to ${r.endDate ?? "?"}`;
    });

    const parts: string[] = [];
    if (expLines.length > 0)
      parts.push(
        `**${pendingExpenses.length} expense${pendingExpenses.length > 1 ? "s" : ""} waiting:**\n${expLines.join("\n")}`,
      );
    if (ptoLines.length > 0)
      parts.push(
        `**${pendingPTO.length} PTO request${pendingPTO.length > 1 ? "s" : ""} to review:**\n${ptoLines.join("\n")}`,
      );

    return {
      text: `${parts.join("\n\n")}\n\nWant me to take you through them one by one?`,
      actions: [
        { label: "Walk me through them", href: "" },
        { label: "Review Expenses", href: "/expenses" },
        { label: "Review PTO", href: "/pto" },
      ],
      taskContext: {
        taskType: "generic",
        currentStep: 1,
        totalSteps: 1,
        data: { context: "approval_review" },
        awaitingConfirmation: true,
        pendingQuestion: "walk_approvals",
      },
    };
  }

  // Scenario-related queries
  if (
    /scenario|what.if|model|forecast|plan.*ahead|simulate|staffing plan/i.test(
      msg,
    )
  ) {
    if (scenarios.length === 0) {
      return {
        text: `You don't have any scenarios yet, ${userName}. The Scenario Builder lets you model what-if changes — staffing moves, budget adjustments, new project wins — before committing for real. Want me to walk you through creating your first one?`,
        actions: [{ label: "Scenario Builder", href: "/scenario" }],
        taskContext: {
          taskType: "generic",
          currentStep: 1,
          totalSteps: 1,
          data: { context: "scenario_create_prompt" },
          awaitingConfirmation: true,
          pendingQuestion: "create_first_scenario",
        },
      };
    }
    const recent = scenarios[0];
    const analyzed = scenarios.filter((s) => s.analyzed);
    return {
      text: `You have **${scenarios.length} scenario${scenarios.length > 1 ? "s" : ""} saved**${analyzed.length > 0 ? ` (${analyzed.length} analysed)` : ""}. Your most recent is **"${recent?.name ?? "Unnamed"}"** — ${recent?.status ?? "Draft"}.\n\nWant me to create a new one, walk you through analysing an existing one, or help you compare two scenarios?`,
      actions: [
        { label: "Create new scenario", href: "/scenario" },
        { label: "Open Scenario Builder", href: "/scenario" },
      ],
      taskContext: {
        taskType: "generic",
        currentStep: 1,
        totalSteps: 1,
        data: { context: "scenario_choice" },
        awaitingConfirmation: true,
        pendingQuestion: "scenario_next_step",
      },
    };
  }

  // Specific project mention
  const userWords = msg.split(/\s+/).filter((w) => w.length > 2);
  const mentionsProject = projects.find((p) =>
    userWords.some(
      (w) =>
        p.name.toLowerCase().includes(w) ||
        w.includes(p.name.toLowerCase().split(" ")[0]),
    ),
  );
  if (mentionsProject) {
    const pct =
      mentionsProject.budget > 0
        ? Math.round((mentionsProject.spent / mentionsProject.budget) * 100)
        : 0;
    const projAllocs = allocations.filter(
      (a) => a.projectId === mentionsProject.id,
    );
    const assignedNames = projAllocs
      .map((a) => employees.find((e) => e.id === a.userId)?.name ?? "")
      .filter(Boolean)
      .slice(0, 4)
      .join(", ");

    const budgetText =
      mentionsProject.budget > 0
        ? `It's at **${pct}% of its $${mentionsProject.budget.toLocaleString()} budget** ($${mentionsProject.spent.toLocaleString()} spent).`
        : "No budget has been set yet.";

    return {
      text: `**${mentionsProject.name}** — status: ${mentionsProject.status}. ${budgetText}${assignedNames ? ` Assigned: ${assignedNames}.` : " No resource allocations yet."}\n\nWant me to check resource conflicts, run a budget analysis, or model a what-if scenario for this project?`,
      actions: [
        { label: "View Projects", href: "/projects" },
        { label: "Scenario Builder", href: "/scenario" },
      ],
      taskContext: {
        taskType: "generic",
        currentStep: 1,
        totalSteps: 1,
        data: {
          context: "project_detail",
          projectId: mentionsProject.id,
          projectName: mentionsProject.name,
        },
        awaitingConfirmation: true,
        pendingQuestion: "project_deep_action",
      },
    };
  }

  // Specific employee mention
  const mentionsEmployee = employees.find((e) =>
    userWords.some((w) => e.name.toLowerCase().includes(w)),
  );
  if (mentionsEmployee) {
    const allocByUser: Record<string, number> = {};
    for (const a of allocations) {
      allocByUser[a.userId] =
        (allocByUser[a.userId] ?? 0) + (a.weeklyCapHours ?? 0);
    }
    const totalHours = allocByUser[mentionsEmployee.id] ?? 0;
    const cap = mentionsEmployee.weeklyHours ?? 40;
    const pct = Math.round((totalHours / cap) * 100);
    const projNames = allocations
      .filter((a) => a.userId === mentionsEmployee.id)
      .map((a) => projects.find((p) => p.id === a.projectId)?.name ?? "")
      .filter(Boolean);

    return {
      text: `**${mentionsEmployee.name}** is at **${pct}% utilisation** — ${totalHours}h allocated of ${cap}h/week${projNames.length > 0 ? ` across ${projNames.join(", ")}` : " (no active allocations)"}.\n\n${pct > 90 ? "⚠️ Over 90% — burnout risk. Want me to model a rebalance in the Scenario Builder?" : pct < 50 ? `They have significant capacity available (${cap - totalHours}h/week free). Want me to find a project that needs support?` : "Utilisation looks healthy. Want to see their full allocation breakdown?"}\n\nWhat would you like to do?`,
      actions: [
        { label: "Resource Planning", href: "/resources" },
        { label: "Scenario Builder", href: "/scenario" },
      ],
      taskContext: {
        taskType: "generic",
        currentStep: 1,
        totalSteps: 1,
        data: {
          context: "employee_detail",
          employeeId: mentionsEmployee.id,
          employeeName: mentionsEmployee.name,
        },
        awaitingConfirmation: true,
        pendingQuestion: "employee_action",
      },
    };
  }

  // True last resort — ask a clarifying question, never dump the canned intro
  return {
    text: `I didn't quite catch that — could you tell me more? For example, are you looking to:\n\n• Check on a **project or budget**?\n• **Log time** or an expense?\n• Understand your **resource allocation**?\n• **Create or analyse a scenario**?\n\nJust say what you need and I'll help right away.`,
    actions: [
      { label: "What needs attention?", href: "/dashboard" },
      { label: "Help me create a scenario", href: "/scenario" },
      { label: "Log time for today", href: "/time-entry" },
    ],
  };
}

// ── Pending-question continuation handler ────────────────────────────────────
// Handles the case where Cara asked a yes/no question via pendingQuestion,
// and the user responded with an affirmative. Returns the continuation response.

function continuePendingQuestion(
  pendingQuestion: string,
  contextData: Record<string, unknown>,
  _userName: string,
  _userRole: UserRole,
  _screenLabel: string,
  _projects: ReturnType<typeof useProjectsStore>["data"],
  _employees: ReturnType<typeof useEmployeesStore>["data"],
  _allocations: ReturnType<typeof useAllocationsStore>["data"],
  _expenses: ReturnType<typeof useExpensesStore>["data"],
  _ptoRequests: ReturnType<typeof usePTOStore>["data"],
  _timeEntries: ReturnType<typeof useTimeEntriesStore>["data"],
  _scenarios: ReturnType<typeof useScenariosStore>["data"],
  _bqeMart: ReturnType<typeof useBQEDataMart>["mart"],
): ResponsePayload {
  switch (pendingQuestion) {
    case "resource_deep_dive":
      return {
        text: `Sure — let me walk you through resource planning step by step. I'll start with who is over-allocated and who has capacity right now.\n\nWould you like me to:\n• **Model a rebalance** — create a Scenario Builder entry to safely test reassignments\n• **Show the full breakdown** — utilisation for every team member\n\nJust say which you'd prefer or I'll start the full breakdown now.`,
        actions: [
          { label: "Model a rebalance", href: "" },
          { label: "Show full breakdown", href: "" },
          { label: "Resource Planning", href: "/resources" },
        ],
        taskContext: {
          taskType: "generic",
          currentStep: 1,
          totalSteps: 1,
          data: { context: "resource_rebalance_choice" },
          awaitingConfirmation: false,
          pendingQuestion: "create_rebalance_scenario",
        },
      };

    case "create_rebalance_scenario":
      return {
        text: `Let's build a scenario for that. What would you like to call it? For example: "Resource Rebalance Q2" or "Reduce ${(contextData.overAllocatedName as string) ?? "Team"} Overload".`,
        taskContext: {
          taskType: "scenario",
          currentStep: 1,
          totalSteps: 5,
          data: { creationMode: true, prefilledGoal: "Resource rebalancing" },
        },
      };

    case "walk_budget_detail":
      return {
        text: `Got it — let me walk you through how to read your project budgets.\n\n**Budget columns explained:**\n• **Budget** — total approved budget for the project\n• **Spent** — actuals from submitted time entries + approved expenses\n• **Remaining** — what's left (Budget − Spent)\n• **% bar** — 🟢 under 75% healthy · 🟡 75–90% watch · 🔴 over 90% act now\n\nThe most common surprise: **unsubmitted time entries** aren't counted as Spent yet — so the project looks cheaper than it is until you submit the week.\n\nWant me to check if you have any unsubmitted time that could be affecting your budget numbers?`,
        actions: [
          { label: "View Projects", href: "/projects" },
          { label: "Check my time entries", href: "/time-entry" },
        ],
        taskContext: {
          taskType: "generic",
          currentStep: 1,
          totalSteps: 1,
          data: { context: "budget_detail_explained" },
          awaitingConfirmation: true,
          pendingQuestion: "check_unsubmitted_time",
        },
      };

    case "walk_budget_recovery":
      return {
        text: "For the over-budget project — the fastest recovery paths are:\n\n1. **Check un-submitted time entries** — they may be artificially inflating the burn\n2. **Scope reduction** — use the Scenario Builder to model cutting lower-priority phases\n3. **Rate review** — verify billing rates are applied correctly\n\nWant me to create a Scenario Builder entry to model the recovery options?",
        actions: [
          { label: "View Projects", href: "/projects" },
          { label: "Scenario Builder", href: "/scenario" },
        ],
        taskContext: {
          taskType: "generic",
          currentStep: 1,
          totalSteps: 1,
          data: { context: "budget_scenario_create" },
          awaitingConfirmation: true,
          pendingQuestion: "create_budget_scenario",
        },
      };

    case "create_budget_scenario":
      return {
        text: `Let's model it. What would you like to call this budget recovery scenario?`,
        taskContext: {
          taskType: "scenario",
          currentStep: 1,
          totalSteps: 5,
          data: { creationMode: true, prefilledGoal: "Budget recovery" },
        },
      };

    case "walk_top_priority":
      return {
        text: `Absolutely — let's tackle the top item. Tell me which one you'd like to handle first and I'll walk you through it step by step right here, no navigating required.\n\nFor example, say:\n• "approve expenses" — I'll pull them up one at a time\n• "review PTO requests" — I'll walk through each request\n• "submit my time" — I'll help you catch up any missing entries\n\nWhat's it going to be?`,
        actions: [
          { label: "Approve expenses", href: "" },
          { label: "Review PTO", href: "" },
          { label: "Submit my time", href: "" },
        ],
      };

    case "walk_approvals": {
      // Always route through the canister-first async path (handled at the
      // message-handler level before this function is reached). If this
      // synchronous branch is ever hit as a fallback, return a pending
      // question marker so the async canister handler picks it up on the
      // next turn instead of building the queue from stale local store data.
      return {
        text: "Pulling your pending approvals from the server — one moment…",
        actions: [],
        taskContext: {
          taskType: "generic" as const,
          currentStep: 1,
          totalSteps: 1,
          data: {},
          awaitingConfirmation: false,
          pendingQuestion: "walk_approvals",
        },
      };
    }

    case "create_first_scenario":
      return {
        text: `Let's create your first scenario! What would you like to call it? Give it a clear name — something like "Q3 Staffing Plan", "New Client Win", or "Coverage for Emma's Leave".`,
        taskContext: {
          taskType: "scenario",
          currentStep: 1,
          totalSteps: 5,
          data: { creationMode: true },
        },
      };

    case "scenario_next_step":
      return {
        text: 'What would you like to do? Just say one of these and I\'ll get started:\n\n• **"Create a new scenario"** — I\'ll ask you the details and build it\n• **"Analyse [scenario name]"** — I\'ll guide you through running the analysis\n• **"Compare my scenarios"** — side-by-side risk score breakdown\n\nWhich one?',
        actions: [
          { label: "Create a new scenario", href: "" },
          { label: "Analyse latest scenario", href: "" },
          { label: "Open Scenario Builder", href: "/scenario" },
        ],
      };

    case "project_deep_action": {
      const projectName = contextData.projectName as string;
      return {
        text: `For **${projectName ?? "that project"}**, I can:\n\n• Show you the full **budget breakdown** by phase\n• Check **resource conflicts** — who is over-allocated on it\n• **Create a scenario** to model a change\n\nWhich would be most useful?`,
        actions: [
          { label: "View Projects", href: "/projects" },
          { label: "Scenario Builder", href: "/scenario" },
          { label: "Resource Planning", href: "/resources" },
        ],
      };
    }

    case "employee_action": {
      const employeeName = contextData.employeeName as string;
      return {
        text: `For **${employeeName ?? "them"}**, I can model a rebalance in the Scenario Builder, or show you their full allocation in Resource Planning. Which would you prefer?`,
        actions: [
          { label: "Resource Planning", href: "/resources" },
          { label: "Scenario Builder", href: "/scenario" },
        ],
      };
    }

    case "walk_budget_project_detail": {
      const projectName = contextData.projectName as string | undefined;
      // Find the project inline so we can show real data right here
      const proj =
        _projects.find((p) =>
          projectName
            ? p.name.toLowerCase().includes(projectName.toLowerCase())
            : false,
        ) ?? _projects[0];
      if (proj) {
        const spend = proj.spent ?? 0;
        const remaining = proj.budget ? proj.budget - spend : null;
        const budgetPct = proj.budget
          ? Math.round((spend / proj.budget) * 100)
          : null;
        const budgetLine =
          budgetPct !== null
            ? `**${budgetPct}%** of budget used ($${spend.toLocaleString()} of $${proj.budget?.toLocaleString()})`
            : `Spend: $${spend.toLocaleString()} (no budget set)`;
        const remainingLine =
          remaining !== null
            ? remaining >= 0
              ? `$${remaining.toLocaleString()} remaining`
              : `⚠️ Over budget by $${Math.abs(remaining).toLocaleString()}`
            : "";
        return {
          text: `Here's the summary for **${proj.name}**:\n\n• Budget: ${budgetLine}\n• ${remainingLine}\n• Status: **${proj.status ?? "Active"}**\n\nWhat would you like to do with this?`,
          actions: [
            { label: "Flag as at-risk", href: "" },
            { label: "See full budget breakdown", href: "/projects" },
            { label: "Walk me through next steps", href: "" },
          ],
        };
      }
      return {
        text: "I'll pull up that project right now. Which project are you looking at?",
        actions: [{ label: "View Projects", href: "/projects" }],
      };
    }

    case "initiate_time_catchup":
      return {
        text: "Great — let's catch up your time. I'll ask you day by day so we don't miss anything. Just say which project and how many hours for each day.",
        taskContext: {
          taskType: "reconcile_time",
          currentStep: 1,
          totalSteps: 3,
          data: {
            missingDates: [],
            currentDayIndex: 0,
            completedDays: [],
            awaitingStep: "project",
          },
          pendingQuestion: "start_reconcile_time",
        },
      };

    case "initiate_expense_submit":
      return {
        text: "Let's get those expenses submitted. I'll show you each draft one at a time — you just confirm or skip, and I'll handle the rest.",
        taskContext: {
          taskType: "reconcile_expense",
          currentStep: 1,
          totalSteps: 1,
          data: {
            draftExpenseIds: [],
            currentIndex: 0,
            awaitingStep: "choice",
          },
          pendingQuestion: "start_reconcile_expense",
        },
      };

    case "initiate_approval_review":
      return {
        text: "Pulling up your approval queue now...",
        taskContext: {
          taskType: "reconcile_approvals",
          currentStep: 0,
          totalSteps: 1,
          data: { approvalItems: [], currentIndex: 0, awaitingStep: "choice" },
        },
      };

    case "check_unsubmitted_time":
      return {
        text: "I'll check your unsubmitted time entries right now. Head to **Time Entry** — look for weeks with an amber indicator (⚠️). These are weeks with draft entries that haven't been submitted for PM approval.\n\nUntil they're submitted, the hours don't show as actuals, so your project budget looks artificially lower (and then spikes when you do submit). Submit weekly, preferably by Friday, to keep budget health accurate.\n\nWant me to log a reminder, or help you catch up on any missing time entries?",
        actions: [
          { label: "Time Entry", href: "/time-entry" },
          { label: "Catch up my time entries", href: "" },
        ],
        taskContext: {
          taskType: "generic",
          currentStep: 1,
          totalSteps: 1,
          data: { context: "time_catchup_offer" },
          awaitingConfirmation: true,
          pendingQuestion: "initiate_time_catchup",
        },
      };

    case "scenario_planner_step2":
      return {
        text: "Once your data is imported, click **Plan View** in the top toolbar. You'll see:\n\n• **Utilisation Heatmap** — red cells = over-allocated resources by week\n• **Capacity vs Demand chart** — total supply vs planned work\n• **Skill Coverage Map** — activities with no qualified resource\n\nAre you seeing any red cells in the heatmap, or do you need help with the import step first?",
        actions: [{ label: "Open Scenario Planner", href: "/bqe-planner" }],
        taskContext: {
          taskType: "scenario",
          currentStep: 2,
          totalSteps: 7,
          data: { module: "planner" },
          pendingQuestion: "planner_step3",
        },
      };

    case "budget_walkthrough_offer":
      return {
        text: "**Reading the budget columns in Projects:**\n\nEach project row shows: **Budget** (total), **Spent** (actuals), **Remaining**, and a **% bar**.\n\n• 🟢 Under 75% — healthy\n• 🟡 75–90% — watch closely\n• 🔴 Over 90% — act now\n\nClick any project row to open the **Project Detail Drawer** — it breaks down spend by phase, shows recent time entries, and surfaces the top cost drivers.\n\nThe most common culprit for unexpected budget burn: **un-submitted time entries** that haven't been counted as actuals yet. Want me to help you check for those?",
        actions: [
          { label: "View Projects", href: "/projects" },
          { label: "Scenario Builder", href: "/scenario" },
        ],
        taskContext: {
          taskType: "generic",
          currentStep: 1,
          totalSteps: 1,
          data: { context: "budget_detail_explained" },
          awaitingConfirmation: true,
          pendingQuestion: "check_unsubmitted_time",
        },
      };

    case "predictive_action": {
      // User affirmed the predictive briefing action — route to the relevant handler
      const pendingAct = contextData.pendingAction as string | undefined;
      if (pendingAct) {
        // Re-route through classifyAndRespond using the pending action as the message
        return classifyAndRespond(
          pendingAct,
          _userName,
          _userRole,
          _screenLabel,
          _projects,
          _employees,
          _allocations,
          _expenses,
          _ptoRequests,
          _timeEntries,
          _scenarios,
          _bqeMart,
        );
      }
      return {
        text: "Sure — let me know what you'd like to do first and I'll get started right away.",
        actions: [
          { label: "What needs attention?", href: "/dashboard" },
          { label: "Help me log time", href: "/time-entry" },
        ],
      };
    }

    default:
      return {
        text: "Sure — what would you like to do? I can walk you through any part of the app, answer questions about your data, or take an action on your behalf.",
        actions: [
          { label: "What needs attention?", href: "/dashboard" },
          { label: "Help me log time", href: "/time-entry" },
        ],
      };
  }
}

// ── Intelligence engine ───────────────────────────────────────────────────────

interface ResponsePayload {
  text: string;
  actions?: ActionSuggestion[];
  taskContext?: TaskWalkContext | null;
  approvalPayload?: ApprovalPayload;
  approvalKey?: string;
}

function generateResponse(
  message: string,
  userName: string,
  userRole: UserRole,
  userId: string,
  screenLabel: string,
  route: string,
  projects: ReturnType<typeof useProjectsStore>["data"],
  employees: ReturnType<typeof useEmployeesStore>["data"],
  allocations: ReturnType<typeof useAllocationsStore>["data"],
  expenses: ReturnType<typeof useExpensesStore>["data"],
  ptoRequests: ReturnType<typeof usePTOStore>["data"],
  timeEntries: ReturnType<typeof useTimeEntriesStore>["data"],
  scenarios: ReturnType<typeof useScenariosStore>["data"],
  bqeMart: ReturnType<typeof useBQEDataMart>["mart"],
  prevTaskContext: TaskWalkContext | null | undefined,
): ResponsePayload {
  const msg = message.toLowerCase().trim();

  // ── Cara Constitution: out-of-scope detection (FIRST check) ──────────────
  if (detectOutOfScope(message)) {
    return { text: getOutOfScopeResponse(message) };
  }

  // ── Cancel intent detection ───────────────────────────────────────────────
  if (detectCancelIntent(message)) {
    return {
      text: "No problem — I've cancelled that. Is there anything else I can help you with?",
    };
  }

  // ── Pure affirmative with no context — handle gracefully ─────────────────
  // If the user sends ONLY an affirmative word and there's no pending task,
  // don't fall through to the canned help response. Ask what they meant.
  if (
    /^(?:yes|yep|yup|sure|ok|okay|go ahead|do it|confirmed?|ready|proceed|sounds good|great|perfect|let's do it|let's go)\.?$/i.test(
      msg.trim(),
    ) &&
    !prevTaskContext
  ) {
    return {
      text: `Go ahead with what? Tell me what you'd like to do — or pick one of the suggested prompts above and I'll get started right away.`,
    };
  }

  // ── Task walk: confirmation handling ─────────────────────────────────────
  // NOTE: Real confirmations (time_entry, expense, scenario, pto) are executed
  // directly in sendMessage Case 1 BEFORE generateResponse is called.
  // This handler only catches the "no/cancel/change" path for corrections.
  if (
    prevTaskContext?.awaitingConfirmation &&
    !prevTaskContext.pendingQuestion
  ) {
    if (/no|cancel|wrong|different|change/i.test(msg)) {
      return {
        text: "No problem — let me know the correct details and I'll update it. For example, you can say \"post 3 hours to Project Alpha on Friday\" and I'll re-parse it.",
      };
    }
  }

  // ── Natural language time entry ───────────────────────────────────────────
  const parsedTime = parseTimeEntryCommand(message, projects);
  if (parsedTime) {
    const skillResult = skillSubmitTimeEntry(
      parsedTime,
      "current-user",
      [],
      () => undefined,
    );
    return {
      text: `${parsedTime.confirmMessage}\n\n${parsedTime.confidence === "low" ? "⚠️ I couldn't match the project name exactly — you may want to check. " : ""}Just say "yes" to confirm or "cancel" to start over.`,
      taskContext: {
        taskType: "time_entry",
        currentStep: 1,
        totalSteps: 1,
        awaitingConfirmation: true,
        data: {
          hours: parsedTime.hours,
          date: parsedTime.date,
          projectName: parsedTime.projectName,
          projectId: parsedTime.projectId,
          activity: parsedTime.activity,
          approvalPayload: skillResult.approvalPayload,
        },
      },
    };
  }

  // ── Natural language expense ──────────────────────────────────────────────
  const parsedExpense = parseExpenseCommand(message, projects);
  if (parsedExpense) {
    const skillResult = skillSubmitExpense(
      parsedExpense,
      "current-user",
      userName,
    );
    return {
      text: `${parsedExpense.confirmMessage}\n\n${parsedExpense.confidence === "low" ? "⚠️ No project matched — it will be saved without a project link. " : ""}Say "yes" to confirm or give me the corrected details.`,
      taskContext: {
        taskType: "expense",
        currentStep: 1,
        totalSteps: 1,
        awaitingConfirmation: true,
        data: {
          amount: parsedExpense.amount,
          description: parsedExpense.description,
          projectName: parsedExpense.projectName,
          projectId: parsedExpense.projectId,
          category: parsedExpense.category,
          approvalPayload: skillResult.approvalPayload,
        },
      },
    };
  }

  // ── "Walk me through" time entry — NOTE: primary routing handled via detectSkillIntent ─────
  // This is a safety fallback only. Most of these phrases now return "walk_time_entry"
  // from detectSkillIntent and launch the TaskWalk panel BEFORE generateResponse is called.
  // This handler catches any edge cases that slip through.
  if (
    /walk.*through.*time|guide.*time entry|how.*log.*hours|submit.*hours.*step|help.*log.*hours|help.*me.*log|log.*time.*today|log.*hours.*today|log.*time\b|add.*hours\b|record.*hours\b|enter.*time\b|help.*time.*entry|how.*do.*i.*log|how.*time.*entry/i.test(
      msg,
    )
  ) {
    return {
      text: "Of course! Let me walk you through logging hours step by step. Use the guided panel below to answer each question — I'll log it for you when we're done.",
      taskContext: {
        taskType: "time_entry",
        currentStep: 1,
        totalSteps: 5,
        awaitingConfirmation: false,
        data: {},
      },
    };
  }

  // ── "Help me create a scenario" — full guided interactive walk ──────────
  // This is the PRIMARY handler for the user's stated use case.
  // It starts a conversational state machine that collects info then creates.
  if (
    /help.*(?:me\s+)?(?:create|build|make|start).*scenario|(?:create|build|make|start).*new.*scenario|new scenario.*(?:in|on|with)?.*builder|i want.*(?:create|build|start).*scenario|walk.*through.*scenario|build.*scenario.*step|how.*create.*scenario/i.test(
      msg,
    )
  ) {
    const projectList = projects
      .filter((p) => p.status === "active")
      .slice(0, 6)
      .map((p) => `• ${p.name}`)
      .join("\n");
    const projectNames =
      projects.filter((p) => p.status === "active").length > 0
        ? `\n\nI can see you have these active projects:\n${projectList}`
        : "";

    return {
      text: `Let's create a new scenario together — I'll ask you a few quick questions and then build it for you.${projectNames}\n\n**Step 1 of 5 — What's the name?**\nGive your scenario a clear, descriptive name. For example: "Q3 Staffing Plan", "Sofia Leave Coverage", or "New Client Win — River St".\n\nWhat would you like to call it?`,
      actions: [{ label: "Open Scenario Builder", href: "/scenario" }],
      taskContext: {
        taskType: "scenario",
        currentStep: 1,
        totalSteps: 5,
        data: { creationMode: true },
      },
    };
  }

  // ── Scenario creation state machine (collecting answers) ─────────────────
  if (
    prevTaskContext?.taskType === "scenario" &&
    prevTaskContext.data?.creationMode
  ) {
    const step = prevTaskContext.currentStep;
    const prevData = prevTaskContext.data as Record<string, string>;

    if (step === 1) {
      // Got the name — ask for goal
      const scenarioName = message.trim();
      return {
        text: `Great name: **"${scenarioName}"** ✓\n\n**Step 2 of 5 — What's the goal?**\nWhat are you trying to model with this scenario? Pick the best match:\n\n1. Test a hiring or staffing plan\n2. Model a budget change or cost reduction\n3. Plan resource coverage for a departure or leave\n4. Analyse a new project win\n5. Optimise team utilisation\n6. Something else — just tell me\n\nWhich fits best?`,
        taskContext: {
          taskType: "scenario",
          currentStep: 2,
          totalSteps: 5,
          data: { ...prevData, scenarioName },
        },
      };
    }

    if (step === 2) {
      // Got the goal — ask which projects
      const goal = message.trim();
      const activeProjects = projects.filter((p) => p.status === "active");
      const projList =
        activeProjects.length > 0
          ? activeProjects
              .slice(0, 8)
              .map((p) => `• ${p.name}`)
              .join("\n")
          : "• No active projects found — you can still create the scenario";

      return {
        text: `Got it — **${goal}** ✓\n\n**Step 3 of 5 — Which projects?**\nWhich projects should this scenario cover? Your active projects are:\n\n${projList}\n\nType the project names (comma-separated) or say **"all of them"**.`,
        taskContext: {
          taskType: "scenario",
          currentStep: 3,
          totalSteps: 5,
          data: { ...prevData, goal },
        },
      };
    }

    if (step === 3) {
      // Got the projects — ask which resources to focus on
      const projectScope = message.trim();
      const conflicts = analyzeResourceConflicts(
        employees,
        allocations,
        projects,
      );
      const overAllocNames = conflicts.slice(0, 3).map((c) => c.name);
      const resourceHint =
        overAllocNames.length > 0
          ? `\n\n💡 FYI: **${overAllocNames.join(", ")}** are currently over-allocated — they might be worth including in this scenario.`
          : "";

      const empList =
        employees.length > 0
          ? employees
              .slice(0, 8)
              .map((e) => `• ${e.name}`)
              .join("\n")
          : "• No team members found";

      return {
        text: `Projects scoped: **${projectScope}** ✓${resourceHint}\n\n**Step 4 of 5 — Which team members?**\nAny specific resources this scenario should focus on?\n\n${empList}\n\nName them (comma-separated) or say **"all resources"**.`,
        taskContext: {
          taskType: "scenario",
          currentStep: 4,
          totalSteps: 5,
          data: { ...prevData, projectScope },
        },
      };
    }

    if (step === 4) {
      // Got the resources — show confirmation card
      const resourceScope = message.trim();
      const scenarioName = prevData.scenarioName ?? "New Scenario";
      const goal = prevData.goal ?? "General planning";
      const projectScope = prevData.projectScope ?? "all projects";

      return {
        text: `Perfect. Here's what I'll create:\n\n📋 **Name:** ${scenarioName}\n🎯 **Goal:** ${goal}\n📁 **Projects:** ${projectScope}\n👥 **Resources:** ${resourceScope}\n\nThis will be created as a **Draft** — no changes are applied until you explicitly run **Analyse** and then **Apply**. Ready to create it?`,
        actions: [{ label: "Open Scenario Builder", href: "/scenario" }],
        taskContext: {
          taskType: "scenario",
          currentStep: 5,
          totalSteps: 5,
          awaitingConfirmation: true,
          data: {
            ...prevData,
            resourceScope,
            scenarioName,
            goal,
            projectScope,
          },
        },
      };
    }
  }

  // ── Scenario creation confirmation ────────────────────────────────────────
  if (
    prevTaskContext?.taskType === "scenario" &&
    prevTaskContext.awaitingConfirmation &&
    prevTaskContext.data?.creationMode
  ) {
    if (/yes|yep|confirm|go ahead|do it|ok|sure|create|ready/i.test(msg)) {
      const d = prevTaskContext.data as Record<string, string>;
      const name = d.scenarioName ?? "New Scenario";
      // Bug 2 fix: after scenario creation, ask ONE conversational question
      // instead of handing back a numbered step list.
      return {
        text: `Done! ✅ **"${name}"** is ready in the Scenario Builder as a Draft.\n\nNow let's make it useful — what do you want to model first? You can:\n\n• Move a resource from one project to another\n• Simulate PTO or leave coverage\n• Add a new hire or contractor\n• Change a project timeline\n• Reduce hours on a lower-priority project\n\nWhat direction do you want to explore?`,
        actions: [{ label: "Open Scenario Builder", href: "/scenario" }],
        taskContext: {
          taskType: "scenario",
          currentStep: 6,
          totalSteps: 10,
          data: { ...d, createdName: name, changeMode: true },
        },
      };
    }
    if (/no|cancel|wrong|change|adjust|different/i.test(msg)) {
      return {
        text: `No problem — what would you like to adjust? You can tell me a new name, a different goal, or different projects/resources, and I'll update the plan.`,
        taskContext: {
          ...prevTaskContext,
          awaitingConfirmation: false,
          currentStep: 1,
        },
      };
    }
  }

  // ── Scenario change mode: conversational what-if collection ──────────────
  // After scenario is created, guide through adding the first change
  if (
    prevTaskContext?.taskType === "scenario" &&
    prevTaskContext.data?.changeMode &&
    !prevTaskContext.awaitingConfirmation
  ) {
    const step = prevTaskContext.currentStep;
    const prevData = prevTaskContext.data as Record<string, string>;

    if (step === 6) {
      // Got what to model — ask who/what resource
      const changeType = message.trim();
      const isMove =
        /move|reassign|transfer|shift/i.test(changeType) ||
        /pto|leave|cover/i.test(changeType);
      const isHire = /hire|add|new|contractor/i.test(changeType);

      if (isMove) {
        const empList =
          employees.length > 0
            ? employees
                .slice(0, 6)
                .map((e) => `• ${e.name}`)
                .join("\n")
            : "• No team members found";
        return {
          text: `Good choice. Which team member are we working with?\n\n${empList}\n\nJust say their name (or type it).`,
          taskContext: {
            taskType: "scenario",
            currentStep: 7,
            totalSteps: 10,
            data: { ...prevData, changeType: "move_resource" },
          },
        };
      }
      if (isHire) {
        return {
          text: `Adding a new hire — smart way to model capacity. What role would this person fill? For example: "Senior Engineer", "Project Architect", or "Site Manager".`,
          taskContext: {
            taskType: "scenario",
            currentStep: 7,
            totalSteps: 10,
            data: { ...prevData, changeType: "add_hire" },
          },
        };
      }
      // Generic change
      return {
        text: `Got it — "${changeType}". Which project is this change for?`,
        taskContext: {
          taskType: "scenario",
          currentStep: 7,
          totalSteps: 10,
          data: { ...prevData, changeType: changeType },
        },
      };
    }

    if (step === 7) {
      // Got the resource name — ask where/what project
      const resourceOrRole = message.trim();
      const changeType = prevData.changeType ?? "";
      const activeProjects = projects
        .filter((p) => p.status === "active")
        .slice(0, 6);
      const projList =
        activeProjects.length > 0
          ? activeProjects.map((p) => `• ${p.name}`).join("\n")
          : "• No active projects";

      if (changeType === "add_hire") {
        return {
          text: `A **${resourceOrRole}** — great. Which project would they be assigned to?\n\n${projList}`,
          taskContext: {
            taskType: "scenario",
            currentStep: 8,
            totalSteps: 10,
            data: { ...prevData, resourceOrRole },
          },
        };
      }
      return {
        text: `Got it — **${resourceOrRole}**. Which project should they move to?\n\n${projList}\n\nOr tell me both: "from Project A to Project B".`,
        taskContext: {
          taskType: "scenario",
          currentStep: 8,
          totalSteps: 10,
          data: { ...prevData, resourceOrRole },
        },
      };
    }

    if (step === 8) {
      // Got the project — ask for hours/timeframe
      const projectTarget = message.trim();
      return {
        text: `**${projectTarget}** — noted. For how many hours per week, or over what time period? For example: "20 hours/week for the next 8 weeks" or "full-time until end of July".`,
        taskContext: {
          taskType: "scenario",
          currentStep: 9,
          totalSteps: 10,
          data: { ...prevData, projectTarget },
        },
      };
    }

    if (step === 9) {
      // Got the hours — show confirmation and ask to commit or analyse
      const hoursOrPeriod = message.trim();
      const name = prevData.createdName ?? prevData.scenarioName ?? "Scenario";
      const resourceOrRole = prevData.resourceOrRole ?? "the resource";
      const projectTarget = prevData.projectTarget ?? "the project";
      const changeType = prevData.changeType ?? "change";

      return {
        text: `Here's what I'm about to add to **"${name}"**:\n\n📋 **Change:** ${changeType === "move_resource" ? `Move **${resourceOrRole}** to **${projectTarget}**` : `Add a **${resourceOrRole}** to **${projectTarget}**`}\n⏱ **Duration:** ${hoursOrPeriod}\n\nThis will be added as a draft change. Nothing is live until you run **Analyse** and then **Apply**.\n\nReady to add this change? (yes / adjust)`,
        actions: [{ label: "Open Scenario Builder", href: "/scenario" }],
        taskContext: {
          taskType: "scenario",
          currentStep: 10,
          totalSteps: 10,
          awaitingConfirmation: true,
          data: { ...prevData, hoursOrPeriod },
        },
      };
    }

    if (step === 10 && prevTaskContext.awaitingConfirmation) {
      if (/yes|yep|go ahead|do it|ok|sure|add|ready/i.test(msg)) {
        const name =
          prevData.createdName ?? prevData.scenarioName ?? "Scenario";
        return {
          text: `✅ Change added to **"${name}"**!\n\nWant me to run the analysis now? I'll compute the risk score, utilisation heatmap, and surface any conflicts or recommendations — usually takes about 2 seconds in the Scenario Builder.\n\nJust say "run analysis" or "yes" to continue, or "add another change" if you want to model more first.`,
          actions: [{ label: "Open Scenario Builder", href: "/scenario" }],
          taskContext: {
            taskType: "scenario",
            currentStep: 10,
            totalSteps: 10,
            data: {
              ...prevData,
              changeAdded: "true",
              awaitingAnalysis: "true",
            },
          },
        };
      }
      if (/no|adjust|change|different/i.test(msg)) {
        return {
          text: `No problem — what should I adjust? Tell me the corrected resource, project, or hours and I'll update it.`,
          taskContext: {
            ...prevTaskContext,
            awaitingConfirmation: false,
            currentStep: 8,
          },
        };
      }
    }

    // Analysis follow-up
    if (
      prevData.awaitingAnalysis === "true" &&
      /yes|run|analys|proceed|go|sure/i.test(msg)
    ) {
      const name = prevData.createdName ?? prevData.scenarioName ?? "Scenario";
      const conflicts = analyzeResourceConflicts(
        employees,
        allocations,
        projects,
      );
      const topConflict = conflicts[0];
      const riskNote = topConflict
        ? `One thing to watch: **${topConflict.name}** is currently at **${topConflict.utilizationPct}%** utilisation — your scenario change may push that higher. The heatmap will show you exactly where.`
        : "Your current team allocation looks relatively balanced — the analysis will confirm.";

      return {
        text: `Click **Analyse** on the Scenario Builder toolbar for **"${name}"** and the risk engine will run automatically.\n\nWhile you do that — ${riskNote}\n\nOnce you see the risk score, come back and tell me the number. I'll explain what's driving it and give you the top 2 recommendations to act on first.`,
        actions: [{ label: "Open Scenario Builder", href: "/scenario" }],
      };
    }

    // "Add another change"
    if (/add another|another change|more changes?|add more/i.test(msg)) {
      return {
        text: `Sure — what's the next change you want to model? You can move another resource, adjust a timeline, add a hire, or model PTO coverage. Just describe it in plain English.`,
        taskContext: {
          taskType: "scenario",
          currentStep: 6,
          totalSteps: 10,
          data: { ...prevData },
        },
      };
    }
  }

  // Continue generic scenario walk steps (for "walk me through" walkthrough mode)
  if (
    prevTaskContext?.taskType === "scenario" &&
    !prevTaskContext.data?.creationMode &&
    /(?:done|ready|next|step|continue|ok|got it)/i.test(msg)
  ) {
    const step = prevTaskContext.currentStep + 1;
    const steps: string[] = [
      "",
      "✅ Scenario created!\n\n**Step 2 of 6 — Add a change**\nIn the sidebar on the left, click **+ Add Change**. You can model:\n- Reassigning a resource between projects\n- Adding a new hire\n- Simulating PTO coverage\n- Changing a project's timeline\n\nAdd your first change, then tell me you're ready for step 3.",
      "**Step 3 of 6 — Run the analysis**\nOnce you've added your changes, click the **Analyse** button at the top. This runs the risk scoring engine — it takes about 2 seconds.\n\nAfter analysis, you'll see a risk score, utilisation heatmap, and skill coverage map. Tell me when you see the risk score and I'll walk you through reading it.",
      "**Step 4 of 6 — Review the risk score**\nThe radar chart shows 5 dimensions: over-allocation, deadline pressure, skill gaps, budget burn, and single points of failure. Lower = better. A score under 30 is healthy.\n\nClick the **Recommendations** tab — this is the most valuable part. It tells you exactly what to fix. Ready for step 5?",
      "**Step 5 of 6 — Compare scenarios (optional)**\nIf you have more than one scenario, click **Comparison View** in the toolbar to see them side by side. Compare risk scores, utilisation, and recommendations.\n\nReady for the final step?",
      "**Step 6 of 6 — Apply the scenario**\nWhen you're confident, click **Apply This Scenario**. You'll see a full impact preview — which resources are affected, how budgets change, and which team members get briefed.\n\nConfirm and the scenario goes live. All impacted team members see a login briefing with context about the changes.\n\n🎉 That's it! You've successfully built and applied a scenario.",
    ];
    const text = steps[Math.min(step, steps.length - 1)];
    const isDone = step >= steps.length;
    return {
      text,
      actions: isDone
        ? [{ label: "Scenario Builder", href: "/scenario" }]
        : undefined,
      taskContext: isDone
        ? undefined
        : { ...prevTaskContext, currentStep: step },
    };
  }

  // ── "Walk me through" scenario planner — conversational ─────────────────
  if (
    /walk.*through.*planner|how.*use.*planner|guide.*planning.*process/i.test(
      msg,
    )
  ) {
    const hasData = !!bqeMart && bqeMart.resources.length > 0;
    if (hasData) {
      const capacity = analyzeCapacity(bqeMart!);
      return {
        text: `You already have data imported — great. Your plan is at **${capacity.utilizationPct}% utilisation** with **${bqeMart!.resources.length} resources** and **${bqeMart!.projects.length} projects** loaded.\n\nWant to start by reviewing your imported resources, or jump straight to the Plan View to see the capacity and skill gap analysis?`,
        actions: [{ label: "Open Scenario Planner", href: "/bqe-planner" }],
        taskContext: {
          taskType: "scenario",
          currentStep: 2,
          totalSteps: 7,
          data: { module: "planner", hasData: "true" },
        },
      };
    }
    return {
      text: `Let's set up the Scenario Planner. First — do you have CSV files to import (resources, activities, allocations, projects), or would you like to try it with the built-in demo data first?`,
      actions: [{ label: "Open Scenario Planner", href: "/bqe-planner" }],
      taskContext: {
        taskType: "scenario",
        currentStep: 1,
        totalSteps: 7,
        data: { module: "planner" },
      },
    };
  }

  // ── Planner walkthrough continuation ─────────────────────────────────────
  if (
    prevTaskContext?.taskType === "scenario" &&
    prevTaskContext.data?.module === "planner" &&
    !prevTaskContext.data?.changeMode
  ) {
    const step = prevTaskContext.currentStep;
    const prevData = prevTaskContext.data as Record<string, string>;

    if (step === 1) {
      const useDemo = /demo|sample|try|test|example|just|first|see how/i.test(
        msg,
      );
      if (useDemo) {
        return {
          text: `Perfect — click **Load Demo Data** in the Scenario Planner toolbar. It'll load a sample firm with 8 resources, 4 projects, and a full set of allocations. Once it's loaded, come back and tell me — I'll walk you through what you're seeing.`,
          actions: [{ label: "Open Scenario Planner", href: "/bqe-planner" }],
          taskContext: {
            taskType: "scenario",
            currentStep: 2,
            totalSteps: 7,
            data: { ...prevData },
          },
        };
      }
      return {
        text: "Got it — real data. Click **Import Data** in the Scenario Planner toolbar. The wizard accepts CSV files for:\n\n• Resources (employees)\n• Activities (work types)\n• Allocations\n• Time entries\n• Projects\n\nYou can upload them one at a time. Fields auto-map and any issues are flagged before you commit. Which file are you starting with?",
        actions: [{ label: "Open Scenario Planner", href: "/bqe-planner" }],
        taskContext: {
          taskType: "scenario",
          currentStep: 2,
          totalSteps: 7,
          data: { ...prevData },
        },
      };
    }

    if (step === 2) {
      return {
        text: "Once your data is imported, click **Plan View** in the top toolbar. This gives you:\n\n• **Utilisation Heatmap** — red cells = over-allocated resources by week\n• **Capacity vs Demand chart** — total supply vs planned work\n• **Skill Coverage Map** — activities with no qualified resource\n\nAre you seeing any red cells in the heatmap?",
        actions: [{ label: "Open Scenario Planner", href: "/bqe-planner" }],
        taskContext: {
          taskType: "scenario",
          currentStep: 3,
          totalSteps: 7,
          data: { ...prevData },
        },
      };
    }

    if (step === 3) {
      const hasConflicts = /yes|red|over|conflict|issue|problem/i.test(msg);
      if (hasConflicts) {
        return {
          text: `Good — let's fix that. Click on a red cell in the heatmap. You'll see which specific allocation is causing the overload. Then open the **What-If editor** (sidebar) and either:\n\n• Reduce that resource's hours on a lower-priority project, or\n• Move part of their work to a team member with available capacity\n\nAfter you make the change, the heatmap updates instantly. Which resource has the worst overload?`,
          taskContext: {
            taskType: "scenario",
            currentStep: 4,
            totalSteps: 7,
            data: { ...prevData },
          },
        };
      }
      return {
        text: `All green — great start. Now check the **Skill Coverage Map** (also in Plan View). This shows activities that have no qualified resource assigned. Any activities showing as "Unmatched"?`,
        taskContext: {
          taskType: "scenario",
          currentStep: 4,
          totalSteps: 7,
          data: { ...prevData },
        },
      };
    }

    if (step >= 4) {
      return {
        text: `You're making great progress. When your plan looks solid, create a **scenario** to lock it in — click **+ New Scenario**, give it a name, and save. This preserves all your what-if edits.\n\nThen export when ready: **Export for Power BI** gives you 5 normalised CSVs, or **Export for Re-Import** saves the full scenario as JSON.\n\nWhat do you want to do next — create a scenario, or export the current plan?`,
        actions: [{ label: "Open Scenario Planner", href: "/bqe-planner" }],
      };
    }
  }

  // ── Multi-day time reconciliation state machine ────────────────────────────
  // Triggered by: "catch up my time", "log missing time", briefing walk_time nudge
  if (
    /catch.?up.*time|log.*missing.*time|reconcile.*time|help.*log.*time.*days|haven't logged|missing.*time.*entries/i.test(
      msg,
    ) ||
    prevTaskContext?.taskType === "reconcile_time"
  ) {
    // If we are mid-reconciliation, handle continuation
    if (prevTaskContext?.taskType === "reconcile_time") {
      const d = prevTaskContext.data as {
        missingDates?: string[];
        currentDayIndex?: number;
        currentDayProject?: string;
        currentDayHours?: number;
        currentDayBillable?: boolean;
        multiProjectMode?: boolean;
        pendingEntry?: string;
        completedDays?: Array<{
          date: string;
          projectName: string;
          hours: number;
          billable: boolean;
        }>;
        awaitingStep?:
          | "project"
          | "hours"
          | "billable"
          | "more_projects"
          | "confirm";
      };

      const missingDates = d.missingDates ?? [];
      const currentDayIndex = d.currentDayIndex ?? 0;
      const completedDays = d.completedDays ?? [];
      const awaitingStep = d.awaitingStep ?? "project";

      const currentDate = missingDates[currentDayIndex];
      const isLastDay = currentDayIndex >= missingDates.length - 1;

      // Format date nicely
      function fmtDate(iso: string): string {
        try {
          return new Date(iso).toLocaleDateString("en-US", {
            weekday: "long",
            month: "short",
            day: "numeric",
          });
        } catch {
          return iso;
        }
      }
      const dayLabel = currentDate ? fmtDate(currentDate) : "today";

      if (awaitingStep === "project") {
        const projectName = message.trim();
        // Check if "same" - carry forward last project
        const lastProject =
          completedDays.length > 0
            ? completedDays[completedDays.length - 1].projectName
            : null;
        const resolvedProject =
          /^same$/i.test(projectName) && lastProject
            ? lastProject
            : projectName;
        return {
          text: `Got it — **${resolvedProject}** on **${dayLabel}**. How many hours?`,
          actions: [{ label: "That's all for this day", href: "" }],
          taskContext: {
            taskType: "reconcile_time",
            currentStep: prevTaskContext.currentStep,
            totalSteps: prevTaskContext.totalSteps,
            data: {
              ...d,
              currentDayProject: resolvedProject,
              awaitingStep: "hours",
            },
          },
        };
      }

      if (awaitingStep === "hours") {
        const hoursRaw = Number.parseFloat(message.replace(/[^\d.]/g, ""));
        const hours = Number.isNaN(hoursRaw) ? 8 : hoursRaw;
        return {
          text: `**${hours}h** on **${dayLabel}** for **${d.currentDayProject}**. Was that billable?`,
          actions: [
            { label: "Yes, billable", href: "" },
            { label: "No, non-billable", href: "" },
          ],
          taskContext: {
            taskType: "reconcile_time",
            currentStep: prevTaskContext.currentStep,
            totalSteps: prevTaskContext.totalSteps,
            data: { ...d, currentDayHours: hours, awaitingStep: "billable" },
          },
        };
      }

      if (awaitingStep === "billable") {
        const isBillable = /yes|billable|bill/i.test(msg);
        const newEntry = {
          date: currentDate ?? new Date().toISOString().split("T")[0],
          projectName: d.currentDayProject ?? "General",
          hours: d.currentDayHours ?? 8,
          billable: isBillable,
        };
        return {
          text: `${isBillable ? "Billable ✓" : "Non-billable ✓"}. Any other project on **${dayLabel}**, or was that the whole day?`,
          actions: [
            { label: "That's the whole day", href: "" },
            { label: "Add another project", href: "" },
          ],
          taskContext: {
            taskType: "reconcile_time",
            currentStep: prevTaskContext.currentStep,
            totalSteps: prevTaskContext.totalSteps,
            data: {
              ...d,
              currentDayBillable: isBillable,
              pendingEntry: JSON.stringify(newEntry),
              awaitingStep: "more_projects",
            },
          },
        };
      }

      if (awaitingStep === "more_projects") {
        const addMore =
          /add|another|more|yes/i.test(msg) &&
          !/whole|done|no|that.?s it|that.?s all/i.test(msg);
        const pendingEntry = d.pendingEntry
          ? JSON.parse(d.pendingEntry as string)
          : null;
        const updatedCompleted = pendingEntry
          ? [...completedDays, pendingEntry]
          : completedDays;

        if (addMore) {
          return {
            text: "What project — and how many hours?",
            taskContext: {
              taskType: "reconcile_time",
              currentStep: prevTaskContext.currentStep,
              totalSteps: prevTaskContext.totalSteps,
              data: {
                ...d,
                completedDays: updatedCompleted,
                currentDayProject: "",
                currentDayHours: 0,
                pendingEntry: undefined,
                awaitingStep: "project",
              },
            },
          };
        }

        // Day done — show running summary and move to next day or confirm
        const doneLines = updatedCompleted
          .map(
            (e) =>
              `• ${fmtDate(e.date)}: ${e.hours}h ${e.projectName} (${e.billable ? "billable" : "non-billable"})`,
          )
          .join("\n");

        if (isLastDay) {
          // All days done — ask for final confirmation
          return {
            text: `All caught up! Here's what I'm about to save:\n\n${doneLines}\n\nReady to save all ${updatedCompleted.length} entr${updatedCompleted.length === 1 ? "y" : "ies"}?`,
            actions: [
              { label: "Yes, save all", href: "" },
              { label: "Make a change", href: "" },
            ],
            taskContext: {
              taskType: "reconcile_time",
              currentStep: missingDates.length,
              totalSteps: missingDates.length,
              awaitingConfirmation: true,
              data: {
                ...d,
                completedDays: updatedCompleted,
                pendingEntry: undefined,
                awaitingStep: "confirm",
              },
            },
          };
        }

        // Move to next day
        const nextIndex = currentDayIndex + 1;
        const nextDate = missingDates[nextIndex];
        const nextDayLabel = nextDate ? fmtDate(nextDate) : "next day";
        const lastDoneProject =
          updatedCompleted[updatedCompleted.length - 1]?.projectName;
        return {
          text: `${fmtDate(currentDate ?? "")} ✓\n\nNow **${nextDayLabel}** — same project as ${fmtDate(currentDate ?? "")} (${lastDoneProject}), or different?`,
          actions: [
            { label: `Same — ${lastDoneProject}`, href: "" },
            { label: "Different project", href: "" },
          ],
          taskContext: {
            taskType: "reconcile_time",
            currentStep: nextIndex + 1,
            totalSteps: missingDates.length,
            data: {
              ...d,
              completedDays: updatedCompleted,
              currentDayIndex: nextIndex,
              currentDayProject: "",
              pendingEntry: undefined,
              awaitingStep: "project",
            },
          },
        };
      }

      if (awaitingStep === "confirm" && prevTaskContext.awaitingConfirmation) {
        if (/yes|save|confirm|go|sure|ok/i.test(msg)) {
          const entriesToSave = (d.completedDays ?? []) as Array<{
            date: string;
            projectName: string;
            hours: number;
            billable: boolean;
          }>;
          // Return a special payload that the sendMessage handler will execute
          return {
            text: `✅ **Saved ${entriesToSave.length} time entr${entriesToSave.length === 1 ? "y" : "ies"}!**\n\n${entriesToSave.map((e) => `• ${fmtDate(e.date)}: ${e.hours}h ${e.projectName} (${e.billable ? "billable" : "non-billable"})`).join("\n")}\n\nAll logged as draft — head to **Time Entry** to submit them for approval, or ask me to submit them all now.`,
            actions: [
              { label: "Submit all for approval", href: "/time-entry" },
              { label: "View Time Entry", href: "/time-entry" },
            ],
            taskContext: {
              taskType: "time_entry",
              currentStep: 1,
              totalSteps: 1,
              awaitingConfirmation: false,
              data: {
                saveEntries: JSON.stringify(entriesToSave),
                reconcileSave: "true",
              },
            },
          };
        }
        return {
          text: "No problem — what would you like to adjust? Tell me the day and what to change.",
          taskContext: {
            ...prevTaskContext,
            awaitingConfirmation: false,
            data: { ...d, awaitingStep: "project", currentDayIndex: 0 },
          },
        };
      }
    }

    // Initiate reconciliation — compute missing days from timeEntries
    const myEntries = timeEntries.filter((e) => e.userId === userId);
    const loggedDates = new Set(
      myEntries.map((e) => e.date?.split("T")[0]).filter(Boolean),
    );

    // Find last 5 business days that have no time entry
    const missingDates: string[] = [];
    const checkDate = new Date();
    checkDate.setDate(checkDate.getDate() - 1); // start from yesterday
    let checked = 0;
    while (missingDates.length < 5 && checked < 14) {
      const dow = checkDate.getDay();
      if (dow !== 0 && dow !== 6) {
        const iso = checkDate.toISOString().split("T")[0];
        if (!loggedDates.has(iso)) missingDates.push(iso);
      }
      checkDate.setDate(checkDate.getDate() - 1);
      checked++;
    }

    if (missingDates.length === 0) {
      return {
        text: "You're all caught up — I don't see any missing time entries for recent business days. Your time entries are up to date. 🎉",
        actions: [{ label: "View Time Entry", href: "/time-entry" }],
      };
    }

    function fmtDateSimple(iso: string): string {
      try {
        return new Date(iso).toLocaleDateString("en-US", {
          weekday: "long",
          month: "short",
          day: "numeric",
        });
      } catch {
        return iso;
      }
    }

    const activeProjects = projects.filter((p) => p.status === "active");
    const projList = activeProjects
      .slice(0, 5)
      .map((p) => `• ${p.name}`)
      .join("\n");
    const firstDate = missingDates[missingDates.length - 1]; // oldest first
    const reorderedDates = [...missingDates].reverse(); // oldest first

    return {
      text: `Let's catch up your time. You're missing entries for **${missingDates.length} day${missingDates.length > 1 ? "s" : ""}**: ${reorderedDates.map(fmtDateSimple).join(", ")}.\n\nStart with **${fmtDateSimple(firstDate)}** — which project was most of your day?\n\n${projList || "• No active projects found"}`,
      taskContext: {
        taskType: "reconcile_time",
        currentStep: 1,
        totalSteps: missingDates.length,
        data: {
          missingDates: reorderedDates,
          currentDayIndex: 0,
          completedDays: [],
          awaitingStep: "project",
        },
      },
    };
  }

  // ── Draft expense submission flow ──────────────────────────────────────────
  // Triggered by: "help me submit my expenses", briefing walk_expense nudge
  if (
    /help.*submit.*expense|submit.*draft.*expense|submit.*my.*expense|expense.*catch.?up|reconcile.*expense/i.test(
      msg,
    ) ||
    prevTaskContext?.taskType === "reconcile_expense"
  ) {
    const myDraftExpenses = expenses.filter(
      (e) =>
        (e.employeeId === userId || e.employeeName === userName) &&
        e.status === "Draft",
    );

    if (prevTaskContext?.taskType === "reconcile_expense") {
      const d = prevTaskContext.data as {
        draftExpenseIds?: string[];
        currentIndex?: number;
        awaitingStep?: "choice" | "review_one" | "confirm_all" | "confirm_one";
      };
      const draftIds = d.draftExpenseIds ?? [];
      const currentIndex = d.currentIndex ?? 0;
      const awaitingStep = d.awaitingStep ?? "choice";
      const currentExpense = expenses.find(
        (e) => e.id === draftIds[currentIndex],
      );

      if (awaitingStep === "choice") {
        const submitAll = /both|all|submit all|yes|go ahead/i.test(msg);
        const reviewOne = /review|one.*time|one by one|check/i.test(msg);

        if (submitAll || (!reviewOne && /^(yes|sure|ok|go)$/i.test(msg))) {
          // Submit all
          return {
            text: `All ${draftIds.length} expense${draftIds.length > 1 ? "s" : ""} will be submitted for approval. Ready to confirm?`,
            actions: [
              { label: "Confirm — submit all", href: "" },
              { label: "Cancel", href: "" },
            ],
            taskContext: {
              taskType: "reconcile_expense",
              currentStep: 1,
              totalSteps: 1,
              awaitingConfirmation: true,
              data: { ...d, awaitingStep: "confirm_all" },
            },
          };
        }

        // Review one at a time
        if (currentExpense) {
          return {
            text: `Let's go through them one at a time.\n\n**${currentExpense.description ?? "Expense"} — $${(currentExpense.amount ?? 0).toLocaleString()}** (${currentExpense.submittedAt ? new Date(Number(currentExpense.submittedAt) / 1_000_000).toLocaleDateString() : currentExpense.createdAt ? new Date(Number(currentExpense.createdAt) / 1_000_000).toLocaleDateString() : "?"})\nCategory: ${currentExpense.category ?? "General"}${currentExpense.projectId ? "" : " — no project assigned"}\n\nIs the description accurate?`,
            actions: [
              { label: "Yes, submit this one", href: "" },
              { label: "Skip for now", href: "" },
            ],
            taskContext: {
              taskType: "reconcile_expense",
              currentStep: currentIndex + 1,
              totalSteps: draftIds.length,
              data: { ...d, awaitingStep: "review_one" },
            },
          };
        }
      }

      if (
        awaitingStep === "confirm_all" &&
        prevTaskContext.awaitingConfirmation
      ) {
        if (/yes|confirm|submit|go|sure|ok/i.test(msg)) {
          return {
            text: `✅ All ${draftIds.length} expense${draftIds.length > 1 ? "s" : ""} submitted for approval! They'll show up as "Submitted" and your approver will be notified.`,
            actions: [
              { label: "View Expenses", href: "/expenses" },
              { label: "Add new expense", href: "/expenses" },
            ],
            taskContext: {
              taskType: "reconcile_expense",
              currentStep: 1,
              totalSteps: 1,
              data: {
                ...d,
                submitAllIds: JSON.stringify(draftIds),
                doSubmit: "true",
              },
            },
          };
        }
        return {
          text: "No problem — nothing submitted. Let me know when you're ready.",
          actions: [{ label: "View Expenses", href: "/expenses" }],
        };
      }

      if (awaitingStep === "review_one") {
        const skip = /skip|no|later|not now/i.test(msg);
        const isLast = currentIndex >= draftIds.length - 1;
        const nextIndex = currentIndex + 1;
        const nextExpense = expenses.find((e) => e.id === draftIds[nextIndex]);

        if (skip) {
          if (isLast) {
            return {
              text: "Done reviewing. Any that weren't skipped have been submitted.",
              actions: [{ label: "View Expenses", href: "/expenses" }],
            };
          }
          if (nextExpense) {
            return {
              text: `Skipped. Next: **${nextExpense.description ?? "Expense"} — $${(nextExpense.amount ?? 0).toLocaleString()}** (${nextExpense.createdAt ? new Date(Number(nextExpense.createdAt) / 1_000_000).toLocaleDateString() : "?"})\n\nIs the description accurate?`,
              actions: [
                { label: "Yes, submit this one", href: "" },
                { label: "Skip for now", href: "" },
              ],
              taskContext: {
                taskType: "reconcile_expense",
                currentStep: nextIndex + 1,
                totalSteps: draftIds.length,
                data: {
                  ...d,
                  currentIndex: nextIndex,
                  awaitingStep: "review_one",
                },
              },
            };
          }
        }

        // Submit this one and continue
        if (isLast) {
          return {
            text: `✅ Submitted! That's all your draft expenses reviewed. Head to **Expenses** to see their status.`,
            actions: [
              { label: "View Expenses", href: "/expenses" },
              { label: "Check approval status", href: "/expenses" },
            ],
            taskContext: {
              taskType: "reconcile_expense",
              currentStep: 1,
              totalSteps: 1,
              data: {
                ...d,
                submitId: currentExpense?.id ?? "",
                doSubmit: "true",
              },
            },
          };
        }
        if (nextExpense) {
          return {
            text: `✅ Submitted! Next: **${nextExpense.description ?? "Expense"} — $${(nextExpense.amount ?? 0).toLocaleString()}** (${nextExpense.createdAt ? new Date(Number(nextExpense.createdAt) / 1_000_000).toLocaleDateString() : "?"})\n\nIs the description accurate?`,
            actions: [
              { label: "Yes, submit this one", href: "" },
              { label: "Skip for now", href: "" },
            ],
            taskContext: {
              taskType: "reconcile_expense",
              currentStep: nextIndex + 1,
              totalSteps: draftIds.length,
              data: {
                ...d,
                currentIndex: nextIndex,
                awaitingStep: "review_one",
                submitId: currentExpense?.id ?? "",
              },
            },
          };
        }
      }
    }

    // Initiate expense reconciliation
    if (myDraftExpenses.length === 0) {
      return {
        text: "No draft expenses right now — you're all caught up! If you need to add a new expense, just tell me \"add $[amount] [description] expense\" and I'll set it up.",
        actions: [
          { label: "View Expenses", href: "/expenses" },
          { label: "Add new expense", href: "/expenses" },
        ],
      };
    }

    const expLines = myDraftExpenses
      .slice(0, 4)
      .map(
        (e, i) =>
          `${i + 1}. **${e.description ?? "Expense"}** — $${(e.amount ?? 0).toLocaleString()} (${e.createdAt ? new Date(Number(e.createdAt) / 1_000_000).toLocaleDateString() : "?"})`,
      )
      .join("\n");

    return {
      text: `You have ${myDraftExpenses.length} draft expense${myDraftExpenses.length > 1 ? "s" : ""}:\n\n${expLines}\n\nWant to submit them all at once, or review them one at a time?`,
      actions: [
        { label: "Submit all", href: "" },
        { label: "Review one at a time", href: "" },
      ],
      taskContext: {
        taskType: "reconcile_expense",
        currentStep: 1,
        totalSteps: myDraftExpenses.length,
        data: {
          draftExpenseIds: myDraftExpenses.map((e) => e.id),
          currentIndex: 0,
          awaitingStep: "choice",
        },
      },
    };
  }

  // ── Approval walk state machine (approval_walk taskType) ─────────────────
  // Handles inline approve/decline/skip for each item in the approval queue.
  if (
    prevTaskContext?.taskType === "approval_walk" ||
    prevTaskContext?.taskType === "reconcile_approvals"
  ) {
    const d = prevTaskContext.data as {
      approvalItems?: Array<{
        id: string;
        type: "expense" | "pto";
        label: string;
      }>;
      currentIndex?: number;
      awaitingStep?: string;
      approved?: number;
      declined?: number;
      skipped?: number;
    };

    const items = d.approvalItems ?? [];
    const currentIndex = d.currentIndex ?? 0;
    const approved = d.approved ?? 0;
    const declined = d.declined ?? 0;
    const skipped = d.skipped ?? 0;
    const currentItem = items[currentIndex];
    const isLast = currentIndex >= items.length - 1;

    const isApprove =
      /^(approve|yes|ok|good|looks good|go ahead|approve it|do it|approve all)\b/i.test(
        msg,
      );
    const isDecline = /^(decline|no|reject|deny|no thanks)\b/i.test(msg);
    const isSkip = /^(skip|later|not now|skip for now|move on|next)\b/i.test(
      msg,
    );

    if ((isApprove || isDecline || isSkip) && currentItem) {
      const action = isApprove
        ? "✅ Approved"
        : isDecline
          ? "❌ Declined"
          : "⏭ Skipped";
      const newApproved = approved + (isApprove ? 1 : 0);
      const newDeclined = declined + (isDecline ? 1 : 0);
      const newSkipped = skipped + (isSkip ? 1 : 0);

      if (isLast) {
        const total = newApproved + newDeclined + newSkipped;
        return {
          text: `${action}! That's all ${total} item${total > 1 ? "s" : ""} reviewed.\n\n✅ Approved: ${newApproved}\n❌ Declined: ${newDeclined}\n⏭ Skipped: ${newSkipped}\n\nAll done — head to Expenses or PTO to see updated statuses.`,
          actions: [
            { label: "View Expenses", href: "/expenses" },
            { label: "View PTO", href: "/pto" },
            { label: "What needs attention?", href: "/dashboard" },
          ],
          taskContext: {
            taskType: "approval_walk" as const,
            currentStep: items.length,
            totalSteps: items.length,
            data: {
              ...d,
              currentIndex: currentIndex + 1,
              approved: newApproved,
              declined: newDeclined,
              skipped: newSkipped,
              // Signal to execute: set the action for current item
              executeAction: isApprove
                ? "approve"
                : isDecline
                  ? "decline"
                  : "skip",
              executeItemId: currentItem.id,
              executeItemType: currentItem.type,
              walkComplete: "true",
            },
          },
        };
      }

      const nextIndex = currentIndex + 1;
      const nextItem = items[nextIndex];
      return {
        text: `${action}! Next up (${nextIndex + 1} of ${items.length}):\n\n${nextItem?.label ?? ""}\n\n**Approve**, **decline**, or **skip**?`,
        actions: [
          { label: "Approve", href: "" },
          { label: "Decline", href: "" },
          { label: "Skip for now", href: "" },
        ],
        taskContext: {
          taskType: "approval_walk" as const,
          currentStep: nextIndex + 1,
          totalSteps: items.length,
          data: {
            ...d,
            currentIndex: nextIndex,
            approved: newApproved,
            declined: newDeclined,
            skipped: newSkipped,
            executeAction: isApprove
              ? "approve"
              : isDecline
                ? "decline"
                : "skip",
            executeItemId: currentItem.id,
            executeItemType: currentItem.type,
          },
          awaitingConfirmation: false,
          pendingQuestion: undefined,
        },
      };
    }

    // If we're in the walk but got something else (like a question), respond helpfully
    if (currentItem) {
      return {
        text: `We're reviewing: ${currentItem.label}\n\nJust say **approve**, **decline**, or **skip** to continue.`,
        actions: [
          { label: "Approve", href: "" },
          { label: "Decline", href: "" },
          { label: "Skip for now", href: "" },
        ],
        taskContext: prevTaskContext as TaskWalkContext,
      };
    }
  }

  // ── Approval catch-up flow (managers / admins) ─────────────────────────────
  if (
    /what.*needs.*approval|what.*my.*approval|go through.*approval|review.*approval.*one|approval.*catch.?up/i.test(
      msg,
    ) ||
    prevTaskContext?.taskType === "reconcile_approvals"
  ) {
    const canApprove = ["admin", "principal", "project_manager"].includes(
      userRole,
    );
    if (!canApprove) {
      return {
        text: "Approval permissions are for Project Managers, Principals, and Admins. If you're waiting on something to be approved, reach out to your PM.",
        actions: [{ label: "Dashboard", href: "/dashboard" }],
      };
    }

    const pendingExpenses = expenses.filter(
      (e) => e.status === "Submitted" || e.status === "ManagerApproved",
    );
    const pendingPTO = ptoRequests.filter((r) => r.status === "Submitted");

    if (prevTaskContext?.taskType === "reconcile_approvals") {
      const d = prevTaskContext.data as {
        approvalItems?: Array<{
          id: string;
          type: "expense" | "pto";
          label: string;
        }>;
        currentIndex?: number;
        awaitingStep?: "choice" | "approve_item";
      };
      const items = d.approvalItems ?? [];
      const currentIndex = d.currentIndex ?? 0;
      const awaitingStep = d.awaitingStep ?? "choice";
      const currentItem = items[currentIndex];
      const isLast = currentIndex >= items.length - 1;

      if (awaitingStep === "choice") {
        if (/yes|go|one.*time|sure|ok|proceed/i.test(msg)) {
          if (!currentItem) {
            return {
              text: "All approvals are cleared — you're caught up! 🎉",
              actions: [{ label: "Dashboard", href: "/dashboard" }],
            };
          }
          return {
            text: `Let's go through them. First up:\n\n${currentItem.label}\n\n**Approve or decline?**`,
            actions: [
              { label: "Approve", href: "" },
              { label: "Decline", href: "" },
              { label: "Skip for now", href: "" },
            ],
            taskContext: {
              taskType: "reconcile_approvals",
              currentStep: 1,
              totalSteps: items.length,
              data: { ...d, awaitingStep: "approve_item" },
            },
          };
        }
      }

      if (awaitingStep === "approve_item" && currentItem) {
        const approved = /approve|yes|ok|good|looks good/i.test(msg);
        const declined = /decline|no|reject/i.test(msg);
        const skipped = /skip|later|not now/i.test(msg);

        const action = approved
          ? "✅ Approved"
          : declined
            ? "❌ Declined"
            : "⏭ Skipped";
        const nextIndex = currentIndex + 1;
        const nextItem = items[nextIndex];

        if (isLast) {
          return {
            text: `${action}. That's all ${items.length} approval item${items.length > 1 ? "s" : ""} — you're caught up! Head to **Expenses** or **PTO** to see the updated statuses.`,
            actions: [
              { label: "View Expenses", href: "/expenses" },
              { label: "View PTO", href: "/pto" },
            ],
            taskContext: {
              taskType: "reconcile_approvals",
              currentStep: 1,
              totalSteps: 1,
              data: {
                ...d,
                approveAction: skipped
                  ? "skip"
                  : approved
                    ? "approve"
                    : "decline",
                approveItemId: currentItem.id,
                approveItemType: currentItem.type,
              },
            },
          };
        }

        return {
          text: `${action}! Next:\n\n${nextItem?.label ?? ""}\n\n**Approve or decline?**`,
          actions: [
            { label: "Approve", href: "" },
            { label: "Decline", href: "" },
            { label: "Skip for now", href: "" },
          ],
          taskContext: {
            taskType: "reconcile_approvals",
            currentStep: nextIndex + 1,
            totalSteps: items.length,
            data: {
              ...d,
              currentIndex: nextIndex,
              approveAction: skipped
                ? "skip"
                : approved
                  ? "approve"
                  : "decline",
              approveItemId: currentItem.id,
              approveItemType: currentItem.type,
            },
          },
        };
      }
    }

    // Initiate approval review
    if (pendingExpenses.length === 0 && pendingPTO.length === 0) {
      return {
        text: "Nothing needs approval right now — you're caught up! I'll let you know when something comes in.",
        actions: [
          { label: "Expenses", href: "/expenses" },
          { label: "PTO", href: "/pto" },
        ],
      };
    }

    const approvalItems: Array<{
      id: string;
      type: "expense" | "pto";
      label: string;
    }> = [
      ...pendingExpenses.slice(0, 5).map((e) => {
        const who =
          employees.find((em) => em.id === e.employeeId)?.name ??
          e.employeeName ??
          "a team member";
        return {
          id: e.id,
          type: "expense" as const,
          label: `**${who}** — Expense $${(e.amount ?? 0).toLocaleString()} for ${e.description ?? "expense"} (${e.createdAt ? new Date(Number(e.createdAt) / 1_000_000).toLocaleDateString() : "?"})`,
        };
      }),
      ...pendingPTO.slice(0, 3).map((r) => {
        const who =
          employees.find((em) => em.id === r.employeeId)?.name ??
          r.employeeName ??
          "a team member";
        return {
          id: r.id,
          type: "pto" as const,
          label: `**${who}** — PTO request ${r.startDate ?? "?"} to ${r.endDate ?? "?"}`,
        };
      }),
    ];

    const listLines = approvalItems
      .map((item, i) => `${i + 1}. ${item.label}`)
      .join("\n");
    const total = pendingExpenses.length + pendingPTO.length;

    return {
      text: `You have **${total} item${total > 1 ? "s" : ""} waiting for your approval**:\n\n${listLines}\n\nWant to go through them one at a time?`,
      actions: [
        { label: "Yes, let's go", href: "" },
        { label: "View Expenses", href: "/expenses" },
        { label: "View PTO", href: "/pto" },
      ],
      taskContext: {
        taskType: "reconcile_approvals",
        currentStep: 0,
        totalSteps: approvalItems.length,
        data: {
          approvalItems,
          currentIndex: 0,
          awaitingStep: "choice",
        },
      },
    };
  }

  // ── Pattern / habits awareness ────────────────────────────────────────────
  // Responds when user asks about their work rhythm, patterns, or habits
  if (
    /pattern|habit|usual|typical|history|how often|when do i|my rhythm|work rhythm|consistently|streak/i.test(
      msg,
    )
  ) {
    const patterns = getUserPatterns(userId);
    if (!patterns || patterns.actions.length < 3) {
      return {
        text: `Not enough history yet, ${userName} — I need a few more data points before I can spot your patterns. Ask me again in a few days after you've logged some time and expenses. The more you use the app, the smarter I get about your rhythm! 📈`,
        actions: [{ label: "Log time now", href: "/time-entry" }],
      };
    }

    const cp = patterns.computedPatterns;
    const dayNames = [
      "Sunday",
      "Monday",
      "Tuesday",
      "Wednesday",
      "Thursday",
      "Friday",
      "Saturday",
    ];

    const lines: string[] = [];

    if (cp.timeEntryDayMode !== null) {
      lines.push(
        `**Time logging:** You most often log time on **${dayNames[cp.timeEntryDayMode]}**${cp.timeEntryHourMode !== null ? ` around **${cp.timeEntryHourMode}:00**` : ""}.`,
      );
    }

    if (cp.avgDaysBetweenEntries !== null) {
      lines.push(
        `**Frequency:** Your average gap between time entries is **${cp.avgDaysBetweenEntries} days**.${cp.avgDaysBetweenEntries > 5 ? " That's on the longer side — daily logging is more accurate." : cp.avgDaysBetweenEntries <= 2 ? " Great — you're logging regularly! 🎉" : ""}`,
      );
    }

    if (cp.timeEntryStreak > 0) {
      lines.push(
        `**Consistency streak:** You've logged time ${cp.timeEntryStreak === 1 ? "at least once" : `consistently for **${cp.timeEntryStreak} consecutive weeks**`}. ${cp.timeEntryStreak >= 4 ? "That's a solid streak — keep it going! 🏆" : "Building a habit takes about 4 weeks — you're on your way."}`,
      );
    }

    if (cp.lastTimeEntry !== null) {
      const daysSince = (Date.now() - cp.lastTimeEntry) / (1000 * 60 * 60 * 24);
      const daysRounded = Math.floor(daysSince);
      if (daysRounded === 0) {
        lines.push("**Last time entry:** Today ✅");
      } else if (daysRounded === 1) {
        lines.push("**Last time entry:** Yesterday");
      } else {
        lines.push(
          `**Last time entry:** **${daysRounded} days ago**${daysRounded >= 3 ? " — you might want to catch up" : ""}`,
        );
      }
    }

    if (cp.expenseDayMode !== null) {
      lines.push(
        `**Expenses:** You typically submit expenses on **${dayNames[cp.expenseDayMode]}**.`,
      );
    }

    if (lines.length === 0) {
      return {
        text: `I can see ${patterns.actions.length} actions in your history but the patterns aren't clear yet — keep using the app and I'll have better insights shortly.`,
      };
    }

    return {
      text: `Here's your work rhythm based on your history:\n\n${lines.join("\n\n")}\n\nWant me to help you build a better habit, or catch up on anything that's overdue?`,
      actions: [
        { label: "Log time now", href: "/time-entry" },
        { label: "View Time Entry", href: "/time-entry" },
      ],
    };
  }

  // ── Greetings ─────────────────────────────────────────────────────────────
  if (/^(?:hi|hello|hey|good (?:morning|afternoon|evening))/i.test(msg)) {
    const snapshot = buildFirmHealthSnapshot(
      projects,
      employees,
      allocations,
      expenses,
      ptoRequests,
      timeEntries,
      scenarios,
    );
    const urgencies: string[] = [];
    if (snapshot.overBudgetProjects > 0)
      urgencies.push(
        `${snapshot.overBudgetProjects} project${snapshot.overBudgetProjects > 1 ? "s need" : " needs"} budget attention`,
      );
    if (snapshot.pendingExpenses > 0)
      urgencies.push(
        `${snapshot.pendingExpenses} expense${snapshot.pendingExpenses > 1 ? "s are" : " is"} waiting for approval`,
      );
    if (snapshot.unsubmittedHours > 0)
      urgencies.push(
        `${snapshot.unsubmittedHours} time entr${snapshot.unsubmittedHours === 1 ? "y" : "ies"} to review`,
      );

    const urgencyText =
      urgencies.length > 0
        ? ` I'm seeing ${urgencies.join(" and ")} right now — worth a look.`
        : " Everything looks fairly calm right now — no critical alerts.";

    return {
      text: `Hey ${userName}! Good to see you.${urgencyText} What can I help you with today?`,
    };
  }

  // ── "What needs my attention" ─────────────────────────────────────────────
  if (
    /attention|priorit|focus|important|critical|urgent|first today|do first/i.test(
      msg,
    )
  ) {
    const alerts = getTopAlerts(userRole, {
      projects,
      employees,
      allocations,
      expenses,
      ptoRequests,
      timeEntries,
      scenarios,
    });
    if (alerts.length === 0) {
      const snapshot = buildFirmHealthSnapshot(
        projects,
        employees,
        allocations,
        expenses,
        ptoRequests,
        timeEntries,
        scenarios,
      );
      return {
        text: `Good news, ${userName} — nothing is critically urgent right now. Your **${snapshot.activeProjects} active projects** are running, expenses are clear, and the team looks well-allocated.\n\nThis is a great time to get ahead: review your Scenario Builder drafts or check Analytics to spot trends before they become problems.`,
        actions: [
          { label: "Scenario Builder", href: "/scenario" },
          { label: "Analytics", href: "/analytics" },
        ],
      };
    }
    const items = alerts.map(
      (a, i) => `${i + 1}. ${a.message}${a.detail ? ` — ${a.detail}` : ""}`,
    );
    const actionSuggestions: ActionSuggestion[] = alerts
      .filter((a) => a.route)
      .slice(0, 3)
      .map((a) => ({ label: a.actionLabel ?? "View", href: a.route }));
    return {
      text: `Here's what I'd prioritise right now, ${userName}:\n\n${items.join("\n\n")}\n\nStart from the top — the budget and expense items tend to have the most immediate business impact. Want me to walk you through any of these?`,
      actions: actionSuggestions,
    };
  }

  // ── Firm health check ─────────────────────────────────────────────────────
  if (
    /how is the firm|firm performance|performing|overall|health check|firm health/i.test(
      msg,
    )
  ) {
    const snapshot = buildFirmHealthSnapshot(
      projects,
      employees,
      allocations,
      expenses,
      ptoRequests,
      timeEntries,
      scenarios,
    );
    return {
      text: `${snapshot.narrative}\n\n**Current snapshot:**\n- ${snapshot.activeProjects} active projects, ${snapshot.overBudgetProjects > 0 ? `**${snapshot.overBudgetProjects} over budget**` : "all within budget"}\n- ${snapshot.totalEmployees} team members, ${snapshot.overAllocated > 0 ? `**${snapshot.overAllocated} over-allocated**` : "allocation looks balanced"}\n- ${snapshot.billableHoursThisWeek}h billable hours logged this week\n- ${snapshot.scenarioCount} scenarios saved${snapshot.draftScenarios > 0 ? `, ${snapshot.draftScenarios} in draft` : ""}\n\n${snapshot.status === "healthy" ? "Overall health looks strong. Check Analytics for trend data over time." : "A few things need attention — ask me about any of the concerns above and I'll walk you through fixing them."}`,
      actions: [
        { label: "Projects", href: "/projects" },
        { label: "Analytics", href: "/analytics" },
      ],
    };
  }

  // ── Project health ────────────────────────────────────────────────────────
  if (/budget|project health|over budget|burn rate|project status/i.test(msg)) {
    const summaries = summarizeProjectHealth(projects);
    const critical = summaries.filter((s) => s.status === "critical");
    const warning = summaries.filter((s) => s.status === "warning");
    const healthy = summaries.filter((s) => s.status === "on_track");

    if (critical.length === 0 && warning.length === 0) {
      const tightestPct =
        healthy.length > 0 ? Math.max(...healthy.map((s) => s.budgetPct)) : 0;
      const tightestProject = healthy.find((s) => s.budgetPct === tightestPct);
      return {
        text: `All **${healthy.length} active project${healthy.length !== 1 ? "s" : ""}** are within budget — great shape! The tightest one is **${tightestProject?.name ?? "a project"}** at **${tightestPct}%** of budget used. Keep doing weekly check-ins to catch any creep early.\n\nWant me to walk you through reading the budget columns in the Projects view, or show you how to use the Scenario Builder to model potential overruns before they happen?`,
        actions: [
          { label: "View Projects", href: "/projects" },
          { label: "Scenario Builder", href: "/scenario" },
        ],
        taskContext: {
          taskType: "generic",
          currentStep: 1,
          totalSteps: 2,
          pendingQuestion: "budget_walkthrough_offer",
          data: {},
        },
      };
    }

    const lines: string[] = [];
    for (const s of [...critical, ...warning]) {
      lines.push(
        `**${s.name}** — ${s.budgetPct}% budget used ($${s.spent.toLocaleString()} of $${s.budget.toLocaleString()})${s.overBudgetBy ? ` — **$${s.overBudgetBy.toLocaleString()} over**` : ""}`,
      );
    }

    return {
      text: `I'm seeing **${critical.length + warning.length} project${critical.length + warning.length > 1 ? "s" : ""} with budget pressure**:\n\n${lines.join("\n")}\n\nFor each one: open the Project Detail Drawer, check which phase is burning fastest, and verify all time entries are submitted (un-submitted hours inflate apparent burn). If scope is the issue, the Scenario Builder can model different recovery paths.`,
      actions: [
        { label: "View Projects", href: "/projects" },
        { label: "Scenario Builder", href: "/scenario" },
      ],
    };
  }

  // ── "What resources are needed right now?" — specific data-aware answer ──
  if (
    /what.*resource.*needed|resource.*needed.*right now|who.*needed.*right now|resource.*demand|what.*staff.*need|staff.*needed|who.*do.*we need|resources.*needed/i.test(
      msg,
    )
  ) {
    // If we have Scenario Planner data loaded, give a planner-specific answer
    if (bqeMart && bqeMart.resources.length > 0) {
      const capacity = analyzeCapacity(bqeMart);
      const gaps = analyzeSkillGaps(bqeMart);
      const lines: string[] = [];
      if (capacity.overAllocatedResources.length > 0) {
        lines.push("**Over-allocated (need relief or support):**");
        for (const r of capacity.overAllocatedResources.slice(0, 3)) {
          lines.push(`• **${r.name}** — ${r.excessHours}h over capacity`);
        }
      }
      if (gaps.activitiesWithGaps > 0) {
        lines.push(
          `\n**Activities with no qualified resource (${gaps.activitiesWithGaps} gaps):**`,
        );
        for (const g of gaps.gaps.slice(0, 3)) {
          lines.push(
            `• **${g.activityName}** — needs: ${g.requiredSkills.slice(0, 2).join(", ")}`,
          );
        }
      }
      if (lines.length === 0) {
        return {
          text: `Good news — the Scenario Planner shows all resources are matched to activities and within capacity. Utilisation is at **${capacity.utilizationPct}%** — ${capacity.status === "healthy" ? "healthy range ✅" : capacity.status === "at_risk" ? "approaching the ceiling ⚠️" : "over capacity 🔴"}.\n\nCheck the **Utilisation Heatmap** in Plan View for week-by-week peaks that averages might hide.`,
          actions: [{ label: "View Plan", href: "/bqe-planner" }],
        };
      }
      const bestFix = capacity.overAllocatedResources[0]
        ? `Best immediate action: use the **What-If editor** to shift some of **${capacity.overAllocatedResources[0].name}'s** allocations to a resource with available capacity.`
        : (gaps.gaps[0]?.suggestion ?? "");
      return {
        text: `Here's what the Scenario Planner data shows:\n\n${lines.join("\n")}\n\n${bestFix}\n\nWant me to walk you through using the What-If tools to fix the most critical issue?`,
        actions: [{ label: "Plan View", href: "/bqe-planner" }],
      };
    }

    const conflicts = analyzeResourceConflicts(
      employees,
      allocations,
      projects,
    );
    const activeProjects = projects.filter((p) => p.status === "active");
    const allocByUser: Record<string, number> = {};
    for (const a of allocations) {
      allocByUser[a.userId] =
        (allocByUser[a.userId] ?? 0) + (a.weeklyCapHours ?? 0);
    }
    // Find under-allocated (capacity available)
    const available = employees
      .filter((e) => {
        const allocated = allocByUser[e.id] ?? 0;
        const cap = e.weeklyHours ?? 40;
        return allocated < cap * 0.8 && allocated < cap;
      })
      .slice(0, 3);

    // Projects with no allocations
    const unresourced = activeProjects.filter(
      (p) => !allocations.some((a) => a.projectId === p.id),
    );

    const lines: string[] = [];

    if (conflicts.length > 0) {
      lines.push("**Over-allocated (need relief):**");
      for (const c of conflicts.slice(0, 3)) {
        const projs = c.affectedProjects.slice(0, 2).join(", ");
        lines.push(
          `• **${c.name}** — ${c.utilizationPct}% utilised, ${c.allocatedHours - c.capacityHours}h over on: ${projs}`,
        );
      }
    }

    if (available.length > 0) {
      lines.push("\n**Available capacity:**");
      for (const e of available) {
        const allocated = allocByUser[e.id] ?? 0;
        const cap = e.weeklyHours ?? 40;
        const freeHours = cap - allocated;
        lines.push(`• **${e.name}** — ${freeHours}h/week available`);
      }
    }

    if (unresourced.length > 0) {
      lines.push("\n**Unresourced projects:**");
      for (const p of unresourced.slice(0, 3)) {
        lines.push(`• **${p.name}** — no resource allocations yet`);
      }
    }

    if (lines.length === 0) {
      return {
        text: `Good news — your team looks well-matched to current demand. ${employees.length} team members are allocated across ${activeProjects.length} active projects with no conflicts detected.\n\nTarget utilisation is **65–80%** for healthy AEC operations. Check **Resource Planning** to see the live breakdown per person, or use the **Scenario Builder** to model upcoming capacity changes.`,
        actions: [
          { label: "Resource Planning", href: "/resources" },
          { label: "Scenario Builder", href: "/scenario" },
        ],
      };
    }

    const summary = lines.join("\n");
    const suggestion = conflicts[0]
      ? `\n\n**Quick fix:** ${conflicts[0].suggestion}`
      : "";
    const hasConflicts = conflicts.length > 0;
    const hasAvailable = available.length > 0;

    let recommendation = "";
    if (hasConflicts && hasAvailable) {
      recommendation = `\n\nBest move: shift some hours from **${conflicts[0]?.name}** to **${available[0]?.name}** (who has ${employees.find((e) => e.id === available[0]?.id) ? (employees.find((e) => e.id === available[0]?.id)!.weeklyHours ?? 40) - (allocByUser[available[0]?.id ?? ""] ?? 0) : 0}h free). Use the **Scenario Builder** to model this before making it live.`;
    }

    return {
      text: `Here's the resource picture right now:\n\n${summary}${suggestion}${recommendation}`,
      actions: [
        { label: "Resource Planning", href: "/resources" },
        { label: "Model in Scenario Builder", href: "/scenario" },
      ],
    };
  }

  // ── Resource conflicts ────────────────────────────────────────────────────
  if (
    /over.?allocat|resource conflict|who.*over|team.*load|utiliz/i.test(msg)
  ) {
    const conflicts = analyzeResourceConflicts(
      employees,
      allocations,
      projects,
    );
    if (conflicts.length === 0) {
      return {
        text: "Your team's allocation looks balanced — nobody is over-allocated. Healthy AEC utilisation is **65–80%**. Below 60% means revenue left on the table; above 90% means burnout risk.\n\nThe **Resources** page shows each person's live utilisation bar. **Analytics** shows the trend over time — useful for spotting seasonal crunches before they hit.",
        actions: [
          { label: "Resources", href: "/resources" },
          { label: "Analytics", href: "/analytics" },
        ],
      };
    }
    const names = conflicts
      .slice(0, 3)
      .map(
        (c) =>
          `**${c.name}** (${c.utilizationPct}% utilised — ${c.allocatedHours}h allocated vs ${c.capacityHours}h capacity)`,
      )
      .join("\n");
    const suggestion = conflicts[0]?.suggestion ?? "";
    return {
      text: `I'm seeing **${conflicts.length} resource conflict${conflicts.length > 1 ? "s" : ""}**:\n\n${names}\n\n**Recommended fix:** ${suggestion}\n\nThe Scenario Builder is the safest way to model reassignments before making them live — especially for critical-path resources.`,
      actions: [
        { label: "Resources", href: "/resources" },
        { label: "Scenario Builder", href: "/scenario" },
      ],
    };
  }

  // ── Scenario Builder ──────────────────────────────────────────────────────
  if (
    /which scenario should i apply|best scenario|recommend.*scenario/i.test(msg)
  ) {
    if (scenarios.length === 0) {
      return {
        text: `No scenarios yet, ${userName}. The **Scenario Builder** lets you model what-if changes to your firm — staffing shifts, new projects, resource moves — before committing for real. Want me to walk you through creating your first one?`,
        actions: [{ label: "Scenario Builder", href: "/scenario" }],
      };
    }
    const finalised = scenarios.filter(
      (s) => s.status === "Finalized" && s.analyzed,
    );
    const drafts = scenarios.filter((s) => s.status === "Draft");
    if (finalised.length === 0) {
      return {
        text: `You have **${scenarios.length} scenarios** but ${drafts.length > 0 ? `${drafts.length} still in Draft` : "none have been Analysed yet"}. Before I can recommend which to apply, you need to run **Analyse** on at least one — that generates the risk score and recommendations.\n\n1. Open Scenario Builder → select a scenario\n2. Click **Analyse**\n3. Come back and ask me again — I'll tell you exactly which one to apply.`,
        actions: [{ label: "Scenario Builder", href: "/scenario" }],
      };
    }

    const summaries = getScenariosSummary(scenarios);
    const bestScenario = summaries
      .filter((s) => s.analyzed)
      .sort((a, b) => a.riskScore - b.riskScore)[0];

    return {
      text: `You have **${scenarios.length} scenarios** saved (${finalised.length} analysed). ${bestScenario ? `Based on risk scores, **"${bestScenario.name}"** is your strongest candidate with a risk score of ${bestScenario.riskScore}.` : ""}\n\nTo confirm the best choice:\n1. Open **Scenario Builder** → click **Comparison View**\n2. Look for the **lowest risk score** with the fewest critical recommendations\n3. Check the **utilisation distribution** — avoid anyone consistently over 90%\n\nTell me if you want me to compare two specific scenarios by name.`,
      actions: [{ label: "Scenario Builder", href: "/scenario" }],
    };
  }

  if (/compare.*scenario|scenario.*compare/i.test(msg)) {
    if (scenarios.length < 2) {
      return {
        text: `You need at least 2 scenarios to compare. You currently have **${scenarios.length}**. Create another in the Scenario Builder — try modelling a different staffing approach or timeline shift.`,
        actions: [{ label: "Scenario Builder", href: "/scenario" }],
      };
    }
    const topTwo = scenarios.slice(0, 2);
    return {
      text: `You have **${scenarios.length} scenarios**. Your two most recent are **${topTwo[0]?.name}** and **${topTwo[1]?.name}**.\n\nTo compare them:\n1. Open **Scenario Builder** → **Comparison View**\n2. Select each from the dropdowns\n3. Look at: **risk score delta** (lower = better), **utilisation distribution** (fewer red cells = better), **recommendation count** (fewer = cleaner)\n4. The narrative summary at the bottom explains the key trade-offs in plain language\n\nThe better scenario is the one with a lower risk score AND better skill coverage, even if utilisation looks similar.`,
      actions: [{ label: "Comparison View", href: "/scenario" }],
    };
  }

  if (
    /what.*applying.*change|apply.*scenario.*change|firm.?wide impact/i.test(
      msg,
    )
  ) {
    const sc = scenarios.find((s) => s.analyzed && s.status === "Finalized");
    if (sc) {
      const impact = previewScenarioImpact(sc);
      return {
        text: `Here's the firm-wide impact picture for applying **"${impact.scenarioName}"**:\n\n${impact.narrative}\n\nThe **Apply This Scenario** modal will show you the exact before/after for every resource and project before you confirm. Nothing changes until you click the final Confirm button.`,
        actions: [{ label: "Scenario Builder", href: "/scenario" }],
      };
    }
    return {
      text: "Applying a scenario is a major, firm-wide change. The **Apply This Scenario** modal shows full impact first:\n\n- **Resources** — who changes, with before/after hours\n- **Projects** — budget recalculation and phase timeline shifts\n- **Risk delta** — whether the new plan is safer than the current one\n- **Team briefings** — impacted employees see a login notification\n\nMy recommendation: address any critical flags in the Recommendations tab before applying.",
      actions: [{ label: "Scenario Builder", href: "/scenario" }],
    };
  }

  if (/risk.*score|risk.*breakdown|risk.*factor/i.test(msg)) {
    return {
      text: "The **risk score** (0–100, lower is better) combines five dimensions:\n\n1. **Over-allocation severity** — how far over 100% your worst-affected people are\n2. **Deadline pressure** — projects with tight end dates relative to remaining work\n3. **Skill gap coverage** — activities with no qualified resource assigned\n4. **Budget burn rate** — projects already over 80% budget with significant work remaining\n5. **Single points of failure** — critical-path activities with only one qualified person\n\nThe radar chart in the Scenario Builder shows each dimension visually. Click any spike to jump to the specific resource or project driving it.\n\n**Healthy benchmark:** under 30 is clean, 30–60 is manageable, above 60 means act before applying.",
      actions: [{ label: "Scenario Builder", href: "/scenario" }],
    };
  }

  // ── Scenario Planner ──────────────────────────────────────────────────────
  if (
    /who.*over.?allocat.*planner|planner.*over.?alloc|over.?alloc.*plan/i.test(
      msg,
    )
  ) {
    if (!bqeMart) {
      return {
        text: "No data in the Scenario Planner yet. Use **Import Data** to load resources and allocations — then I can give you a precise over-allocation analysis.",
        actions: [{ label: "Scenario Planner", href: "/bqe-planner" }],
      };
    }
    const capacity = analyzeCapacity(bqeMart);
    if (capacity.overAllocatedResources.length === 0) {
      return {
        text: `Good news — nobody in the Scenario Planner data is over-allocated. ${capacity.narrative}\n\nUse the **Utilisation Heatmap** in the Plan View to see week-by-week load distribution, since peaks can be hidden in healthy averages.`,
        actions: [{ label: "View Plan", href: "/bqe-planner" }],
      };
    }
    const names = capacity.overAllocatedResources
      .map((r) => `**${r.name}** (${r.excessHours}h over)`)
      .join(", ");
    return {
      text: `${capacity.narrative}\n\nOver-allocated resources: ${names}\n\nFix: open the **Plan View → Utilisation Heatmap** → click a red cell to see the specific allocation causing the overload → use the **What-If** tools to shift hours to a resource with available capacity.`,
      actions: [{ label: "Plan View", href: "/bqe-planner" }],
    };
  }

  if (/skill gap.*plan|planner.*skill|find.*skill/i.test(msg)) {
    if (!bqeMart) {
      return {
        text: "No data imported yet. Load your resources and activities through the **Import Wizard** first, and I'll map skills against each activity to find the gaps.",
        actions: [{ label: "Scenario Planner", href: "/bqe-planner" }],
      };
    }
    const gaps = analyzeSkillGaps(bqeMart);
    return {
      text: `${gaps.narrative}\n\n${
        gaps.activitiesWithGaps > 0
          ? `**Activities with gaps:**\n${gaps.gaps
              .slice(0, 3)
              .map(
                (g) =>
                  `• **${g.activityName}** — needs: ${g.requiredSkills.join(", ")}`,
              )
              .join("\n")}\n\n${gaps.gaps[0]?.suggestion ?? ""}`
          : "Review the Skill Coverage Map in Plan View for the full picture."
      }`,
      actions: [{ label: "Plan View", href: "/bqe-planner" }],
    };
  }

  if (/capacity.*demand.*planner|planner.*capacity|total capacity/i.test(msg)) {
    if (!bqeMart) {
      return {
        text: "No data in the Scenario Planner yet. Import your resources and allocations first, and I'll compute the full capacity vs demand picture.",
        actions: [{ label: "Import Data", href: "/bqe-planner" }],
      };
    }
    const capacity = analyzeCapacity(bqeMart);
    return {
      text: `**Scenario Planner capacity picture:**\n\n- Total available capacity: **${capacity.totalCapacityHours.toLocaleString()} hours**\n- Total allocated demand: **${capacity.totalDemandHours.toLocaleString()} hours**\n- Overall utilisation: **${capacity.utilizationPct}%** — ${capacity.status === "healthy" ? "healthy ✅" : capacity.status === "at_risk" ? "at risk ⚠️" : "over-committed 🔴"}\n- ${capacity.surplusOrDeficit >= 0 ? `Surplus: +${capacity.surplusOrDeficit.toLocaleString()} hours available` : `Deficit: ${Math.abs(capacity.surplusOrDeficit).toLocaleString()} hours short`}\n\n${capacity.narrative}`,
      actions: [{ label: "View Capacity Chart", href: "/bqe-planner" }],
    };
  }

  // ── Export plan ───────────────────────────────────────────────────────────
  if (/export.*plan|power bi|export.*powerbi|download.*plan/i.test(msg)) {
    const exportResult = exportPlannerData("csv", bqeMart, null, userName);
    if (!exportResult.success) {
      return {
        text: exportResult.message,
        actions: [{ label: "Scenario Planner", href: "/bqe-planner" }],
      };
    }
    return {
      text: "**Export workflow (Scenario Planner):**\n1. Go to Scenario Planner → click **Import Data**\n2. Upload CSV files for Resources, Activities, Allocations, Time Entries, Projects\n3. Auto-mapping handles most fields — review and fix any flagged issues\n4. Confirm the import — nothing commits until you do\n\n**Export options:**\n- **Power BI export**: From Plan View → **Export for Power BI** — 5 normalised CSVs with shared ID keys\n- **Re-import JSON**: **Export for Re-Import** — full round-trip JSON restores the exact scenario with all edits",
      actions: [{ label: "Scenario Planner", href: "/bqe-planner" }],
    };
  }

  // ── Expenses ──────────────────────────────────────────────────────────────
  if (/expense|reimburse/i.test(msg)) {
    const pending = expenses.filter(
      (e) => e.status === "Submitted" || e.status === "ManagerApproved",
    ).length;
    if (userRole === "staff") {
      return {
        text: "To submit an expense:\n\n1. Click **+ New Expense** on the Expenses page\n2. Fill in: amount, category, project, and a brief description\n3. Attach your receipt photo\n4. Select your approver (usually your PM)\n5. Click **Submit**\n\nYour expense goes: Draft → Submitted → Manager Approved → Finance Recorded. You'll get an email at each step.\n\nOr just tell me \"add $X [description] expense to Project Y\" and I'll set it up for you to confirm.",
        actions: [{ label: "Expenses", href: "/expenses" }],
      };
    }
    if (pending === 0) {
      return {
        text: "No expenses pending approval right now — you're caught up. The pipeline is: Draft → Submitted → Manager Approved → Finance Recorded. Finance can export any date range for accounting reconciliation.",
        actions: [{ label: "Expenses", href: "/expenses" }],
      };
    }
    return {
      text: `**${pending} expense${pending > 1 ? "s" : ""} waiting for your approval.** Head to Expenses, filter by "Pending", and work through them — each approval triggers an immediate email notification to the employee.\n\nQuick tip: approving expenses promptly keeps project cost tracking accurate and your team's trust high.`,
      actions: [{ label: "Review Expenses", href: "/expenses" }],
    };
  }

  // ── Time entries ──────────────────────────────────────────────────────────
  if (/time|hours|timesheet|unsubmitted|log.*time|submit.*time/i.test(msg)) {
    const unsubmitted = timeEntries.filter((e) => e.status === "draft").length;
    if (unsubmitted === 0) {
      return {
        text: "Your time entries look current — nothing sitting in draft. Keep submitting by end of day Friday so your PM can approve by Monday.\n\nPro tip: the day detail panel (click any day in the grid) shows exactly what's logged per category. Locked cells 🔒 are approved — contact your PM to unlock.\n\nOr tell me \"post X hours to Project Y for [date]\" and I'll set it up to confirm.",
        actions: [{ label: "Time Entry", href: "/time-entry" }],
      };
    }
    return {
      text: `You have **${unsubmitted} time entr${unsubmitted === 1 ? "y" : "ies"} in draft**. To submit:\n\n1. Go to **Time Entry**\n2. Find weeks with pending entries (amber indicator)\n3. Review each cell — click any to adjust\n4. Click **Submit Week**\n\nLate submissions cause billing delays and make project budget health look artificially off. Finance calculates WIP from approved hours — until you submit, that revenue isn't visible.\n\nOr say "post X hours to [project] for [date]" and I'll help you log them right now.`,
      actions: [{ label: "Time Entry", href: "/time-entry" }],
    };
  }

  // ── PTO ───────────────────────────────────────────────────────────────────
  if (/pto|vacation|leave|time off/i.test(msg)) {
    const pending = ptoRequests.filter((r) => r.status === "Submitted").length;
    if (pending === 0) {
      return {
        text: "No PTO requests pending approval right now. When a team member submits one, you'll see it here and get an email notification.\n\nReminder: approved PTO feeds into the Scenario Builder's capacity model — when planning resources, their approved leave is automatically accounted for.",
        actions: [{ label: "PTO", href: "/pto" }],
      };
    }
    return {
      text: `**${pending} PTO request${pending > 1 ? "s" : ""} waiting for approval.** Before approving, check:\n\n1. Do the dates conflict with any critical project milestones?\n2. The Scenario Builder can model the staffing impact of a long leave before you commit\n3. Once approved, the person's PTO balance updates automatically and their capacity is marked unavailable in Resource Planning`,
      actions: [
        { label: "Review PTO", href: "/pto" },
        { label: "Scenario Builder", href: "/scenario" },
      ],
    };
  }

  // ── Screen explanation ────────────────────────────────────────────────────
  if (
    /what can i do|this screen|this page|explain|how does.*work|guide me through|walkthrough/i.test(
      msg,
    )
  ) {
    const guides: Record<string, string> = {
      Dashboard:
        "The **Dashboard** is your firm's command centre.\n\n- **KPI cards** — active projects, billable hours, budget health, team utilisation at a glance\n- **Budget Health chart** — all active projects colour-coded by risk level\n- **Recent Activity** — time entries and approvals in the last 48h\n- **Critical Alerts** — anything needing action today\n\nClick any KPI card to drill into the detail. Budget health bars are your best early-warning signal.",
      Projects:
        "The **Projects page** shows your full portfolio. Each row: name, client, budget, spent, remaining, and % utilisation.\n\n- Click any row → **Project Detail Drawer** — phase breakdown, allocations, recent time entries\n- Colour bar: amber at 75%, red at 90%\n- Use **+ New Project** to wire a project directly to your resource plan\n- Dollar amounts are hidden from Staff roles",
      "Time Entry":
        "The **Time Entry grid** shows your week across the top and projects/categories down the left.\n\n- **Click any cell** to enter or edit hours\n- **Click a day header** → Day Detail panel with full breakdown\n- **Locked cells 🔒** are approved — contact your PM to unlock\n- **Submit Week** locks the week and sends it for PM review\n- Tip: log daily, not weekly — more accurate, less Friday panic\n\nOr just tell me 'post X hours to Project Y' and I'll set it up.",
      "Scenario Builder":
        "The **Scenario Builder** lets you model firm-wide what-ifs before committing.\n\n- Create a scenario, add changes (resources, allocations, timelines)\n- Click **Analyse** → risk score, utilisation heatmap, skill gap map\n- Use **Comparison View** to stack two scenarios side by side\n- The **Recommendations** tab tells you exactly what to fix and why\n- Click **Apply This Scenario** → see full impact preview before confirming",
      "Scenario Planner":
        "The **Scenario Planner** is for external data import and capacity modelling.\n\n- Import CSV files for Resources, Activities, Allocations, Time Entries, Projects\n- Auto-maps fields and flags validation errors\n- Create a scenario → **Plan View** for capacity analysis and recommendations\n- What-if tools: shift allocations, reassign resources, change skill requirements\n- Export to **Power BI** or as **JSON** for re-import",
    };
    const guide = guides[screenLabel];
    if (guide) {
      return {
        text: guide,
        actions: route.includes("scenario")
          ? [{ label: screenLabel, href: route.split("?")[0] }]
          : undefined,
      };
    }
    return {
      text: `You're on the **${screenLabel}** screen. Ask me "how do I [specific thing]" and I'll walk you through it step by step. Or ask "what's the most important thing to do here" for a priority-based guide.`,
    };
  }

  // ── Navigation ────────────────────────────────────────────────────────────
  if (/where|navigate|find|go to|how do i get/i.test(msg)) {
    return {
      text: "Navigation is role-scoped — you only see modules your Admin has enabled.\n\n- **Desktop**: Left sidebar\n- **Mobile**: Hamburger menu or bottom tab bar\n- **Quick jump**: Search bar in the header\n\nIf you can't see a module you expect, check with your Admin — they may need to enable it in Admin → Modules.",
    };
  }

  // ── Unsubmitted hours shorthand ───────────────────────────────────────────
  if (/unsubmitted|my entries|my hours/i.test(msg)) {
    const unsubmitted = getUnsubmittedEntries("current", timeEntries);
    if (unsubmitted.length === 0) {
      return {
        text: "You're all caught up — no unsubmitted time entries. Keep it up!",
        actions: [{ label: "Time Entry", href: "/time-entry" }],
      };
    }
    return {
      text: `You have **${unsubmitted.length} draft time entr${unsubmitted.length === 1 ? "y" : "ies"}** waiting to be submitted. The oldest is from **${unsubmitted[unsubmitted.length - 1]?.date ?? "this week"}**.\n\nHead to Time Entry, review each draft row, and click **Submit Week** to send them for PM approval.`,
      actions: [{ label: "Time Entry", href: "/time-entry" }],
    };
  }

  // ── True fallback intent classifier ─────────────────────────────────────
  // Delegates to classifyAndRespond() which uses semantic signal matching
  // against live data. NEVER returns the canned generic paragraph.
  const fallbackResult = classifyAndRespond(
    message,
    userName,
    userRole,
    screenLabel,
    projects,
    employees,
    allocations,
    expenses,
    ptoRequests,
    timeEntries,
    scenarios,
    bqeMart,
  );

  // Ensure every fallback response has contextual chips if it has no actions
  if (!fallbackResult.actions || fallbackResult.actions.length === 0) {
    fallbackResult.actions = buildContextualChips(
      userRole,
      screenLabel,
      projects,
      scenarios,
      expenses,
      allocations,
      employees,
    );
  }

  return fallbackResult;
}

// ── Typing indicator ─────────────────────────────────────────────────────────

function TypingIndicator() {
  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 6 }}
      className="flex items-end gap-2"
    >
      <div className="flex items-center justify-center size-6 rounded-full bg-accent/20 shrink-0">
        <Sparkles className="size-3 text-accent" />
      </div>
      <div className="bg-card border border-border rounded-2xl rounded-bl-sm px-3 py-2 shadow-sm flex gap-1 items-center">
        {[0, 1, 2].map((i) => (
          <motion.div
            key={i}
            className="size-1.5 rounded-full bg-accent/60"
            animate={{ scale: [1, 1.5, 1], opacity: [0.5, 1, 0.5] }}
            transition={{
              duration: 1,
              delay: i * 0.2,
              repeat: Number.POSITIVE_INFINITY,
            }}
          />
        ))}
      </div>
    </motion.div>
  );
}

// ── formatContent ─────────────────────────────────────────────────────────────

function formatContent(text: string): React.ReactNode {
  const paragraphs = text.split("\n\n");
  return (
    <>
      {paragraphs.map((para, pi) => {
        const paraKey = `p-${pi}`;
        const lines = para.split("\n");
        return (
          <p key={paraKey} className={pi > 0 ? "mt-2" : ""}>
            {lines.map((line, li) => {
              const lineKey = `l-${pi}-${li}`;
              const segments = line.split("**");
              return (
                <span key={lineKey}>
                  {li > 0 && <br />}
                  {segments.map((seg, si) => {
                    const segKey = `s-${pi}-${li}-${si}`;
                    return si % 2 === 0 ? (
                      <span key={segKey}>{seg}</span>
                    ) : (
                      <strong key={segKey} className="font-semibold">
                        {seg}
                      </strong>
                    );
                  })}
                </span>
              );
            })}
          </p>
        );
      })}
    </>
  );
}

// ── MessageBubble ─────────────────────────────────────────────────────────────

function MessageBubble({
  message,
  onApprove,
  onReject,
  onSpeak,
  onSendMessage,
  onClose,
  voiceEnabled,
  ttsAvailable,
}: {
  message: ChatMessage;
  onApprove: (key: string) => void;
  onReject: (key: string) => void;
  onSpeak: (text: string) => void;
  onSendMessage: (text: string) => void;
  onClose?: () => void;
  voiceEnabled: boolean;
  ttsAvailable: boolean;
}) {
  const navigate = useNavigate();
  const isUser = message.role === "user";
  const time = new Date(message.timestamp).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });

  if (isUser) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 8, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.2 }}
        className="flex justify-end"
      >
        <div className="max-w-[85%] space-y-1">
          <div
            className="rounded-2xl rounded-br-sm px-3.5 py-2.5 text-sm leading-relaxed shadow-sm"
            style={{
              background: "oklch(0.52 0.2 162)",
              color: "#fff",
            }}
          >
            {message.content}
          </div>
          <p
            className="text-right text-[10px] pr-1"
            style={{ color: "#9ca3af" }}
          >
            {time}
          </p>
        </div>
      </motion.div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 8, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.2 }}
      className="flex items-end gap-2"
    >
      <div
        className="flex items-center justify-center size-6 rounded-full shrink-0 mb-5"
        style={{ background: "rgba(16,185,129,0.15)" }}
      >
        <Sparkles className="size-3 text-accent" />
      </div>
      <div className="max-w-[88%] space-y-1">
        <div
          className={[
            "rounded-2xl rounded-bl-sm px-3.5 py-2.5 text-sm leading-relaxed shadow-sm border-l-2",
            message.isError ? "border-l-destructive/60" : "border-l-accent/40",
          ].join(" ")}
          style={{
            background: message.isError
              ? "rgba(239,68,68,0.08)"
              : "rgba(255,255,255,0.96)",
            border: message.isError
              ? "1px solid rgba(239,68,68,0.2)"
              : "1px solid rgba(16,185,129,0.15)",
            borderLeft: message.isError
              ? "2px solid rgba(239,68,68,0.6)"
              : "2px solid rgba(16,185,129,0.4)",
            color: message.isError ? "#dc2626" : "#111827",
            boxShadow: "0 1px 4px rgba(0,0,0,0.06)",
          }}
        >
          {formatContent(message.content)}
        </div>

        {/* Approval gate — Phase C */}
        {message.approvalPayload && message.approvalKey && (
          <ApprovalGate
            payload={message.approvalPayload}
            approvalKey={message.approvalKey}
            onConfirm={onApprove}
            onCancel={onReject}
          />
        )}

        {/* Task walk progress indicator */}
        {message.taskContext && !message.taskContext.awaitingConfirmation && (
          <div className="flex items-center gap-1.5 px-1 pt-0.5">
            {Array.from({ length: message.taskContext.totalSteps }).map(
              (_, i) => (
                <div
                  // biome-ignore lint/suspicious/noArrayIndexKey: step indices are stable
                  key={`step-${i}`}
                  className={[
                    "h-1 rounded-full transition-all",
                    i < message.taskContext!.currentStep
                      ? "bg-accent flex-1"
                      : "bg-muted/50 flex-1",
                  ].join(" ")}
                />
              ),
            )}
            <span className="text-[9px] text-muted-foreground/50 ml-1 shrink-0">
              {message.taskContext.currentStep}/{message.taskContext.totalSteps}
            </span>
          </div>
        )}

        {/* Action chips — chips with empty href call sendMessage(label) directly */}
        {message.actions && message.actions.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.15, duration: 0.2 }}
            className="flex flex-wrap gap-1.5 pt-1 pl-1"
          >
            {message.actions.map((action) =>
              !action.href ? (
                <button
                  key={action.label}
                  type="button"
                  data-ocid={`cara-ai.action_chip.${action.label.toLowerCase().replace(/\s+/g, "-")}`}
                  onClick={() => onSendMessage(action.label)}
                  className="inline-flex items-center gap-1 text-[10px] font-semibold px-2.5 py-1.5 rounded-full transition-all duration-150"
                  style={{
                    background: "rgba(240,253,244,0.95)",
                    border: "1.5px solid rgba(16,185,129,0.35)",
                    color: "oklch(0.45 0.2 162)",
                    boxShadow: "0 1px 2px rgba(0,0,0,0.05)",
                  }}
                >
                  <Sparkles className="size-2.5" />
                  {action.label}
                </button>
              ) : action.href.startsWith("/") ? (
                <button
                  key={action.label}
                  type="button"
                  data-ocid={`cara-ai.action_chip.${action.label.toLowerCase().replace(/\s+/g, "-")}`}
                  onClick={() => {
                    navigate({ to: action.href as string });
                    onClose?.();
                  }}
                  className="inline-flex items-center gap-1 text-[10px] font-semibold px-2.5 py-1.5 rounded-full transition-all duration-150"
                  style={{
                    background: "rgba(240,253,244,0.95)",
                    border: "1.5px solid rgba(16,185,129,0.35)",
                    color: "oklch(0.45 0.2 162)",
                    boxShadow: "0 1px 2px rgba(0,0,0,0.05)",
                  }}
                >
                  <ExternalLink className="size-2.5" />
                  {action.label}
                </button>
              ) : (
                <a
                  key={action.label}
                  href={action.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-ocid={`cara-ai.action_chip.${action.label.toLowerCase().replace(/\s+/g, "-")}`}
                  className="inline-flex items-center gap-1 text-[10px] font-semibold px-2.5 py-1.5 rounded-full transition-all duration-150"
                  style={{
                    background: "rgba(240,253,244,0.95)",
                    border: "1.5px solid rgba(16,185,129,0.35)",
                    color: "oklch(0.45 0.2 162)",
                    boxShadow: "0 1px 2px rgba(0,0,0,0.05)",
                  }}
                >
                  <ExternalLink className="size-2.5" />
                  {action.label}
                </a>
              ),
            )}
          </motion.div>
        )}

        {/* Bottom row: timestamp + optional manual speak button */}
        <div className="flex items-center justify-between pl-1 pr-0.5">
          <p className="text-[10px]" style={{ color: "#d1d5db" }}>
            {time}
          </p>
          {ttsAvailable && !voiceEnabled && (
            <button
              type="button"
              onClick={() => onSpeak(message.content)}
              aria-label="Speak this message"
              data-ocid={`cara-ai.speak_button.${message.id}`}
              className="text-muted-foreground/30 hover:text-accent transition-colors"
            >
              <Volume2 className="size-2.5" />
            </button>
          )}
        </div>
      </div>
    </motion.div>
  );
}

// ── Props ─────────────────────────────────────────────────────────────────────

interface CaraAIPanelProps {
  onSwitchToSimple: () => void;
}

// ── Main Component ────────────────────────────────────────────────────────────

export default function CaraAIPanel({ onSwitchToSimple }: CaraAIPanelProps) {
  const { user } = useAuth();
  const isMobile = useIsMobile();
  const routerState = useRouterState();
  const route = routerState.location.pathname;

  const {
    data: expenses,
    addItem: addExpense,
    updateItem: updateExpense,
  } = useExpensesStore();
  const { data: timeEntries, addItem: addTimeEntry } = useTimeEntriesStore();
  const {
    data: ptoRequests,
    addItem: addPTORequest,
    updateItem: updatePTO,
  } = usePTOStore();
  const {
    data: projects,
    updateItem: updateProject,
    addItem: addProjectItem,
  } = useProjectsStore();
  const { data: allocations, addItem: addAllocation } = useAllocationsStore();
  const { data: employees } = useEmployeesStore();
  const { data: scenarios, addItem: addScenario } = useScenariosStore();
  const { mart: bqeMart } = useBQEDataMart();
  const { scenarios: bqeScenarios } = useBQEScenarios();
  const backendService = useBackendService();

  const [messages, setMessages] = useState<ChatMessage[]>(() => loadMessages());
  const [input, setInput] = useState("");
  const [isTyping, setIsTyping] = useState(false);
  const [promptsOpen, setPromptsOpen] = useState(true);
  const [proactiveShown, setProactiveShown] = useState(false);
  const [activeWalk, setActiveWalk] = useState<ActiveWalk | null>(null);
  // Canister-fetched approval count — used for real pill counts
  const [canisterApprovalCount, setCanisterApprovalCount] = useState<
    number | null
  >(null);
  const [activeSequence, setActiveSequence] = useState<ActiveSequence | null>(
    null,
  );
  // ── activeTaskContext: persists Cara's multi-step state across messages ────
  // This is the fix for Bug 1 — taskContext must survive in React state,
  // not just in message history, so affirmative detection always works.
  const [activeTaskContext, setActiveTaskContext] =
    useState<TaskWalkContext | null>(null);

  // ── WIO (Workflow Intent Object) canister-persisted workflow state ─────────
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [activeWIO, setActiveWIO] = useState<any>(null);

  // ── RACE CONDITION FIX: useRef mirrors activeTaskContext synchronously ─────
  // React setState is async — in a useCallback that closes over activeTaskContext,
  // the value may be stale by the time the next message arrives. The ref is always
  // current because we update it immediately (before React batches the setState).
  const activeTaskContextRef = useRef<TaskWalkContext | null>(null);

  /** Atomically update both the ref (sync) and the state (async) */
  const setActiveTaskContextSafe = useCallback(
    (ctx: TaskWalkContext | null) => {
      activeTaskContextRef.current = ctx;
      setActiveTaskContext(ctx);
    },
    [],
  );

  // ── Voice state ───────────────────────────────────────────────────────────
  const [voiceEnabled, setVoiceEnabled] = useState(
    () => localStorage.getItem(VOICE_ENABLED_KEY) === "true",
  );
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [voiceBannerDismissed, setVoiceBannerDismissed] = useState(
    () => localStorage.getItem(VOICE_BANNER_DISMISSED_KEY) === "true",
  );

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // ── Speech input hook ─────────────────────────────────────────────────────
  const speechInput = useSpeechInput((transcript) => {
    setInput(transcript);
  });

  // ── Voice toggle helpers ──────────────────────────────────────────────────
  const toggleVoice = useCallback(() => {
    setVoiceEnabled((prev) => {
      const next = !prev;
      localStorage.setItem(VOICE_ENABLED_KEY, String(next));
      if (!next) stopSpeaking();
      return next;
    });
  }, []);

  const handleSpeakMessage = useCallback((text: string) => {
    setIsSpeaking(true);
    speakText(text);
    // Poll for end of speech
    const poll = setInterval(() => {
      if (!window.speechSynthesis.speaking) {
        setIsSpeaking(false);
        clearInterval(poll);
      }
    }, 300);
  }, []);

  const handleStopSpeaking = useCallback(() => {
    stopSpeaking();
    setIsSpeaking(false);
  }, []);

  const dismissVoiceBanner = useCallback(() => {
    setVoiceBannerDismissed(true);
    localStorage.setItem(VOICE_BANNER_DISMISSED_KEY, "true");
  }, []);

  // ── Route label ───────────────────────────────────────────────────────────
  const screenLabel = useMemo(() => {
    const routeLabels: Record<string, string> = {
      "/dashboard": "Dashboard",
      "/projects": "Projects",
      "/time-entry": "Time Entry",
      "/expenses": "Expenses",
      "/pto": "PTO Management",
      "/billing": "Billing",
      "/accounting": "Accounting",
      "/analytics": "Analytics",
      "/resources": "Resource Planning",
      "/scenario": "Scenario Builder",
      "/bqe-planner": "Scenario Planner",
      "/team": "Team",
      "/team-collab": "Team Space",
      "/hr": "HR",
      "/settings": "Settings",
    };
    return (
      Object.entries(routeLabels).find(([key]) => route.startsWith(key))?.[1] ??
      "C-CORE OS"
    );
  }, [route]);

  // ── Cara context ──────────────────────────────────────────────────────────
  const caraContext = useMemo((): CaraContext | null => {
    if (!user) return null;
    return {
      userName: user.name.split(" ")[0],
      userRole: user.role,
      route,
      projects,
      employees,
      allocations,
      expenses,
      timeEntries,
      scenarios,
      bqeMart,
      bqeScenarios,
    };
  }, [
    user,
    route,
    projects,
    employees,
    allocations,
    expenses,
    timeEntries,
    scenarios,
    bqeMart,
    bqeScenarios,
  ]);

  // ── Firm snapshot + alerts (computed once, memoized) ─────────────────────
  const firmSnapshot = useMemo(
    () =>
      buildFirmHealthSnapshot(
        projects,
        employees,
        allocations,
        expenses,
        ptoRequests,
        timeEntries,
        scenarios,
      ),
    [
      projects,
      employees,
      allocations,
      expenses,
      ptoRequests,
      timeEntries,
      scenarios,
    ],
  );

  const topAlerts = useMemo(
    () =>
      user
        ? getTopAlerts(user.role, {
            projects,
            employees,
            allocations,
            expenses,
            ptoRequests,
            timeEntries,
            scenarios,
          })
        : [],
    [
      user,
      projects,
      employees,
      allocations,
      expenses,
      ptoRequests,
      timeEntries,
      scenarios,
    ],
  );

  // ── Dynamic prompt chips ──────────────────────────────────────────────────
  // Patch the snapshot with real canister approval count when available
  const patchedSnapshot = useMemo(() => {
    if (canisterApprovalCount === null) return firmSnapshot;
    return {
      ...firmSnapshot,
      pendingApprovalsTotal: canisterApprovalCount,
      pendingExpenses: canisterApprovalCount,
    };
  }, [firmSnapshot, canisterApprovalCount]);

  const dynamicPrompts = useMemo(
    () =>
      user
        ? getDynamicQuickPrompts(
            route,
            user.role,
            patchedSnapshot,
            !!bqeMart,
            bqeScenarios.length,
          )
        : [],
    [route, user, patchedSnapshot, bqeMart, bqeScenarios],
  );

  // ── Persist messages ──────────────────────────────────────────────────────
  useEffect(() => {
    saveMessages(messages);
  }, [messages]);

  // ── Scroll to bottom ──────────────────────────────────────────────────────
  // Use setTimeout(0) so scroll fires AFTER React commits the DOM update.
  // requestAnimationFrame fires before React's commit phase on some React versions.
  // biome-ignore lint/correctness/useExhaustiveDependencies: scroll on message change
  useEffect(() => {
    const timer = setTimeout(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }, 0);
    return () => clearTimeout(timer);
  }, [messages.length, isTyping]);

  // ── Auto-speak new Cara messages when voice is on ─────────────────────────
  // biome-ignore lint/correctness/useExhaustiveDependencies: only trigger on new messages
  useEffect(() => {
    if (!voiceEnabled || messages.length === 0) return;
    const last = messages[messages.length - 1];
    if (last?.role === "cara" && !last.isError) {
      handleSpeakMessage(last.content);
    }
  }, [messages.length, voiceEnabled]);

  // ── Phase D: Predictive proactive greeting on first open ─────────────────
  // On first open (messages.length === 0), compute the single most important
  // thing for THIS user right now and surface it as Cara's first message.
  // Never shows a generic "How can I help?" when real data is available.
  useEffect(() => {
    if (!user || proactiveShown || messages.length > 0) return;

    setProactiveShown(true);

    // Compute predictive briefing from live store data
    const briefing = computePredictiveBriefing(user.role, user.id ?? "", {
      projects,
      employees,
      allocations,
      expenses,
      ptoRequests,
      timeEntries,
      scenarios,
    });

    // Also check pattern nudge (Phase 4) as fallback for low-urgency
    const patternNudge =
      briefing.urgencyLevel === "low"
        ? generatePatternNudge(user.id, user.name.split(" ")[0])
        : null;

    const firstName = user.name.split(" ")[0];

    let greeting: string;
    let greetingActions: ActionSuggestion[];

    if (patternNudge && briefing.urgencyLevel === "low") {
      // Pattern nudge takes over when no high-priority item exists
      greeting = `Hey ${firstName}! 👋 ${patternNudge.message}\n\n${briefing.headline}`;
      greetingActions =
        patternNudge.actionType === "walk_time"
          ? [
              { label: "Yes, catch up now", href: "" },
              { label: "View Time Entry", href: "/time-entry" },
              ...briefing.chips.slice(0, 2),
            ]
          : patternNudge.actionType === "walk_expense"
            ? [
                { label: "Yes, review expenses", href: "" },
                { label: "View Expenses", href: "/expenses" },
                ...briefing.chips.slice(0, 1),
              ]
            : briefing.chips;
    } else if (briefing.urgencyLevel === "high") {
      // High urgency: lead with a warm but direct alert tone
      greeting = `Hey ${firstName}! 👋 ${briefing.headline}${briefing.subtext ? `\n\n${briefing.subtext}` : ""}`;
      greetingActions = briefing.chips;
    } else if (briefing.urgencyLevel === "medium") {
      greeting = `Hey ${firstName}! ${briefing.headline}${briefing.subtext ? `\n\n${briefing.subtext}` : ""}`;
      greetingActions = briefing.chips;
    } else {
      // Low urgency default — still warm but open
      greeting = `Hey ${firstName}! ${briefing.headline}${briefing.subtext ? ` ${briefing.subtext}` : ""}`;
      greetingActions = briefing.chips;
    }

    // Sanitize before display
    const safeGreeting = sanitizeCaraResponse(greeting, user.role);

    const initialCtx: TaskWalkContext | undefined =
      briefing.action && briefing.urgencyLevel !== "low"
        ? {
            taskType: "generic",
            currentStep: 1,
            totalSteps: 1,
            data: {
              context: "predictive_briefing",
              pendingAction: briefing.action,
            },
            awaitingConfirmation: true,
            pendingQuestion: "predictive_action",
          }
        : undefined;

    if (initialCtx) {
      setActiveTaskContextSafe(initialCtx);
    }

    setMessages([
      {
        id: "predictive-greeting",
        role: "cara",
        content: safeGreeting,
        timestamp: Date.now(),
        actions: greetingActions.slice(0, 4),
        taskContext: initialCtx,
      },
    ]);
  }, [
    user,
    proactiveShown,
    messages.length,
    projects,
    employees,
    allocations,
    expenses,
    ptoRequests,
    timeEntries,
    scenarios,
    setActiveTaskContextSafe,
  ]);

  // ── WIO: Load active workflow from canister on mount ──────────────────────
  // If a workflow was started in a previous session, resume it.
  // biome-ignore lint/correctness/useExhaustiveDependencies: intentional load on user.id change
  useEffect(() => {
    if (!user?.id) return;
    backendService
      .wioGet(user.id)
      .then((wio) => {
        if (
          wio &&
          (wio.status === "active" || wio.status === "awaiting_input")
        ) {
          setActiveWIO(wio);
          const workflowLabel = String(wio.workflowId ?? "").replace(/_/g, " ");
          const expectedInput = String(wio.expectedInput ?? "");
          const resumeContent = expectedInput
            ? `I'm picking up where we left off on your **${workflowLabel}** workflow. Next I need: **${expectedInput}**`
            : `I'm picking up where we left off on your **${workflowLabel}** workflow. Where would you like to continue?`;
          setMessages((prev) => [
            ...prev,
            {
              id: `wio-resume-${Date.now()}`,
              role: "cara" as const,
              content: resumeContent,
              timestamp: Date.now(),
            },
          ]);
        }
      })
      .catch(() => {}); // don't throw on WIO load failure
  }, [user?.id]);

  // ── Load canister-real approval count for smart pills ─────────────────────
  // biome-ignore lint/correctness/useExhaustiveDependencies: intentional load on user change
  useEffect(() => {
    if (!user?.id) return;
    const firmId = user.firmId ?? "firm-1";
    Promise.all([
      backendService
        .getPendingApprovals(user.id, firmId, user.role)
        .catch(() => ({ ptoRequests: [], expenses: [] })),
    ])
      .then(([approvals]) => {
        const count =
          (approvals.ptoRequests?.length ?? 0) +
          (approvals.expenses?.length ?? 0);
        setCanisterApprovalCount(count);
      })
      .catch(() => {});
  }, [user?.id, user?.role]);

  // ── Approval handlers (Phase C) ───────────────────────────────────────────
  const handleApprovalConfirm = useCallback(
    async (approvalKey: string) => {
      if (!user) return;
      const targetMsg = messages.find((m) => m.approvalKey === approvalKey);
      if (!targetMsg?.approvalPayload) return;

      const payload = targetMsg.approvalPayload;

      setMessages((prev) =>
        prev.map((m) =>
          m.approvalKey === approvalKey
            ? { ...m, approvalPayload: undefined, approvalKey: undefined }
            : m,
        ),
      );

      setActiveSequence(null);

      // CRITICAL FIX: Read context from the approval message itself first.
      // activeTaskContextRef/activeTaskContext may point to stale context if the
      // user typed after the approval card appeared. The message's own taskContext
      // is always authoritative — it was set at card creation time with awaitingConfirmation: true.
      const lastCtx =
        targetMsg.taskContext ??
        activeTaskContextRef.current ??
        activeTaskContext ??
        [...messages].reverse().find((m) => m.taskContext)?.taskContext;

      let resultText = "";
      let resultActions: ActionSuggestion[] = [];

      if (lastCtx?.taskType === "time_entry" && lastCtx.awaitingConfirmation) {
        const data = lastCtx.data;
        const entry = {
          projectName: String(data.projectName ?? ""),
          projectId: data.projectId ? String(data.projectId) : undefined,
          hours: Number(data.hours),
          date: String(data.date ?? new Date().toISOString().split("T")[0]),
          activity: data.activity ? String(data.activity) : undefined,
          notes: data.notes ? String(data.notes) : undefined,
          confidence: "high" as const,
          confirmMessage: "",
        };
        recordUserAction(user.id ?? "current-user", "time_entry");
        // REAL BACKEND CALL — await before updating local state
        try {
          await backendService.caraCreateTimeEntry({
            projectId: entry.projectId ?? entry.projectName ?? "unknown",
            userId: user.id ?? "current-user",
            firmId: user.firmId ?? "firm-1",
            date: entry.date,
            hours: entry.hours,
            billable:
              String(lastCtx?.data?.billable ?? "Billable").toLowerCase() !==
              "non-billable",
            description: entry.notes ?? entry.activity ?? "Time entry via Cara",
          });
          // Only update local state after backend confirms
          const result = executeSubmitTimeEntry(
            entry,
            user.id ?? "current-user",
            user.name,
            addTimeEntry,
            projects,
            updateProject,
          );
          resultText = result.message;
        } catch (err) {
          console.warn("[backend] caraCreateTimeEntry (gate) failed:", err);
          resultText = "⚠️ Could not save the entry. Please try again.";
        }
        resultActions = [
          { label: "View my entries", href: "/time-entry" },
          { label: "Log another entry", href: "" },
          { label: "What needs my attention?", href: "" },
        ];
      } else if (
        lastCtx?.taskType === "expense" &&
        lastCtx.awaitingConfirmation
      ) {
        const data = lastCtx.data;
        const expenseData = {
          amount: Number(data.amount),
          description: String(data.description ?? ""),
          projectName: data.projectName ? String(data.projectName) : undefined,
          projectId: data.projectId ? String(data.projectId) : undefined,
          category: String(data.category ?? "General"),
          confidence: "high" as const,
          confirmMessage: "",
        };
        recordUserAction(user.id ?? "current-user", "expense");
        // REAL BACKEND CALL — await before updating local state
        try {
          await backendService.createExpense({
            firmId: user.firmId ?? "firm-1",
            employeeId: user.id ?? "current-user",
            employeeName: user.name,
            amount: expenseData.amount,
            category:
              (expenseData.category as ExpenseCategory) ??
              ExpenseCategory.Other,
            description: expenseData.description,
            projectId: expenseData.projectId,
            status: ExpenseStatus.Draft,
          });
          const result = executeSubmitExpense(
            expenseData,
            user.id ?? "current-user",
            user.name,
            addExpense,
          );
          resultText = result.message;
        } catch (err) {
          console.warn("[backend] createExpense (gate) failed:", err);
          resultText = "⚠️ Could not save the expense. Please try again.";
        }
        resultActions = [
          { label: "View my expenses", href: "/expenses" },
          { label: "Add another expense", href: "" },
          { label: "Submit for approval", href: "/expenses" },
        ];
      } else if (
        lastCtx?.taskType === "scenario" &&
        lastCtx.awaitingConfirmation &&
        lastCtx.data?.creationMode
      ) {
        const d = lastCtx.data as Record<string, string>;
        const name = d.scenarioName ?? "New Scenario";
        const result = executeCreateScenario(
          { name, description: d.goal ?? "" },
          user.name,
          addScenario,
        );
        resultText = result.message;
        resultActions = [
          { label: "Open Scenario Builder", href: "/scenario" },
          { label: "Add a change", href: "/scenario" },
          { label: "Run analysis", href: "/scenario" },
        ];
      } else if (
        lastCtx?.taskType === "pto_request" &&
        lastCtx.awaitingConfirmation
      ) {
        const d = lastCtx.data as Record<string, string>;
        const ptoTypeMapGate: Record<string, PTOType> = {
          Vacation: PTOType.Vacation,
          SickLeave: PTOType.SickLeave,
          PersonalDay: PTOType.PersonalDay,
          Other: PTOType.Other,
        };
        // REAL BACKEND CALL — await before showing success
        try {
          await backendService.submitPTORequest(
            {
              firmId: user.firmId ?? "firm-1",
              employeeId: user.id ?? "current-user",
              employeeName: user.name,
              startDate: d.startDate ?? new Date().toISOString().split("T")[0],
              endDate: d.endDate ?? new Date().toISOString().split("T")[0],
              days: 1,
              ptoType:
                ptoTypeMapGate[d.ptoType ?? "Vacation"] ?? PTOType.Vacation,
              notes: d.notes,
            },
            "manager@firm.com",
            "Manager",
          );
          const result = executeSubmitPTORequest(
            {
              startDate: d.startDate ?? new Date().toISOString().split("T")[0],
              endDate: d.endDate ?? new Date().toISOString().split("T")[0],
              ptoType: (d.ptoType ?? "Vacation") as
                | "Vacation"
                | "SickLeave"
                | "PersonalDay"
                | "Other",
              notes: d.notes,
            },
            user.id ?? "current-user",
            user.name,
            addPTORequest,
          );
          resultText = result.message;
        } catch (err) {
          console.warn("[backend] submitPTORequest (gate) failed:", err);
          resultText = "⚠️ Could not submit the PTO request. Please try again.";
        }
        resultActions = [
          { label: "View my PTO", href: "/pto" },
          { label: "See pending requests", href: "/pto" },
        ];
      } else if (
        lastCtx?.taskType === "pto_approve" &&
        lastCtx.awaitingConfirmation
      ) {
        const d = lastCtx.data as Record<string, string>;
        const req = ptoRequests.find((r) => r.id === d.requestId);
        if (req) {
          // BACKEND-FIRST: await backend call before updating local state
          try {
            await backendService.approvePTO(
              d.requestId ?? "",
              user.id ?? "current-user",
              user.name,
              null,
              `${req.employeeId}@firm.com`,
              req.employeeName ?? "Employee",
              user.role,
            );
            // Backend confirmed — now update local state
            updatePTO(d.requestId ?? "", {
              status: "Approved",
              managerId: user.id ?? "current-user",
              managerName: user.name,
            });
            const result = executeApprovePTO(
              d.requestId ?? "",
              ptoRequests,
              user.id ?? "current-user",
              user.name,
            );
            resultText = result.success
              ? result.message
              : "I couldn't find that PTO request. It may have already been processed.";
          } catch (err) {
            console.warn("[backend] approvePTO (gate) failed:", err);
            resultText =
              "⚠️ Could not approve the PTO request. Please try again.";
          }
        } else {
          resultText =
            "I couldn't find that PTO request. It may have already been processed.";
        }
        resultActions = [{ label: "View all PTO requests", href: "/pto" }];
      } else {
        // Fallback: generic payload confirmation
        const rev = payload.reversibility;
        const statusEmoji = rev === "destructive" ? "⚠️" : "✅";
        resultText = `${statusEmoji} **${payload.title}** confirmed. ${payload.impactPreview ?? "Changes applied."}`;
        resultActions = dynamicPrompts
          .slice(0, 3)
          .map((c) => ({ label: c.label, href: "" }));
      }

      setActiveTaskContextSafe(null);
      const safeResult = sanitizeCaraResponse(resultText, user.role);

      setMessages((prev) => [
        ...prev,
        {
          id: `msg-${Date.now()}-approval-done`,
          role: "cara",
          content: safeResult,
          timestamp: Date.now(),
          actions: resultActions,
        },
      ]);
    },
    [
      user,
      messages,
      activeTaskContext,
      addTimeEntry,
      addExpense,
      addScenario,
      addPTORequest,
      updatePTO,
      projects,
      updateProject,
      ptoRequests,
      dynamicPrompts,
      backendService,
      setActiveTaskContextSafe,
    ],
  );

  const handleApprovalCancel = useCallback(
    (approvalKey: string) => {
      setMessages((prev) =>
        prev.map((m) =>
          m.approvalKey === approvalKey
            ? { ...m, approvalPayload: undefined, approvalKey: undefined }
            : m,
        ),
      );
      setActiveSequence(null);

      const targetMsg = messages.find((m) => m.approvalKey === approvalKey);
      const title = targetMsg?.approvalPayload?.title ?? "that action";

      setMessages((prev) => [
        ...prev,
        {
          id: `msg-${Date.now()}-approval-cancelled`,
          role: "cara",
          content: `No problem — I've cancelled **${title}**. Nothing was changed. Let me know if you want to try something different or approach it another way.`,
          timestamp: Date.now(),
        },
      ]);
    },
    [messages],
  );

  // ── Cancel active sequence from banner ────────────────────────────────────
  const handleSequenceCancel = useCallback(() => {
    if (!activeSequence) return;
    const key = activeSequence.approvalKey;
    setMessages((prev) =>
      prev.map((m) =>
        m.approvalKey === key
          ? { ...m, approvalPayload: undefined, approvalKey: undefined }
          : m,
      ),
    );
    setActiveSequence(null);
    setActiveWalk(null);
    setMessages((prev) => [
      ...prev,
      {
        id: `msg-${Date.now()}-seq-cancelled`,
        role: "cara",
        content:
          "Sequence cancelled — no changes were made. Is there anything else I can help you with?",
        timestamp: Date.now(),
      },
    ]);
  }, [activeSequence]);

  // ── Task walk handlers ────────────────────────────────────────────────────
  const handleWalkAnswer = useCallback(
    (stepNum: number, answer: string) => {
      if (!activeWalk) return;
      const updatedAnswers = { ...activeWalk.answers, [stepNum]: answer };
      const nextStep = stepNum + 1;
      const isLastStep = nextStep > activeWalk.walk.totalSteps;

      if (isLastStep) {
        setActiveWalk(null);
        setActiveSequence(null);

        const walkId = activeWalk.walk.id;
        const isScenarioWalk = walkId.startsWith("walk-sc");
        const isTimeWalk = walkId.startsWith("walk-time");
        const isExpenseWalk = walkId.startsWith("walk-exp");
        const isPTOWalk = walkId.startsWith("walk-pto");
        const isResourceWalk = walkId.startsWith("walk-resource");
        const isProjectWalk = walkId.startsWith("walk-proj");

        if (isScenarioWalk && user) {
          // ── Phase C scenario walk: 5-step conversational spine ────────────
          // Step 1: scenario type pill → Step 2: project pill → Step 3: dynamic change detail
          // → Step 4: name → Step 5: confirm → preview card → backend call → plain-language analysis

          // If we just completed step 1 (scenario type), dynamically update step 3's options
          if (stepNum === 1) {
            const step3Config = getStep3ConfigForScenario(
              answer,
              employees,
              projects,
            );
            const updatedWalk = {
              ...activeWalk.walk,
              currentStep: 2,
              steps: activeWalk.walk.steps.map((s) =>
                s.stepNumber === 3
                  ? {
                      ...s,
                      message: `**${step3Config.message}**`,
                      options: step3Config.options,
                      inputType: step3Config.inputType,
                      placeholder: step3Config.placeholder,
                    }
                  : s,
              ),
            };
            setActiveWalk({ walk: updatedWalk, answers: updatedAnswers });
            setMessages((prev) => [
              ...prev,
              {
                id: `msg-${Date.now()}-walk-user-${stepNum}`,
                role: "user",
                content: answer,
                timestamp: Date.now(),
              },
            ]);
            return;
          }

          // If we just completed step 2 (project), update step 4 (name) with a suggested default
          if (stepNum === 2) {
            const step1Ans = updatedAnswers[1] ?? "What if analysis";
            const step2Ans = answer;
            // Derive an auto-suggested name from the type + project
            const typeShort = /lose.*key|key.*person/i.test(step1Ans)
              ? "Staffing Risk"
              : /add.*project|new project/i.test(step1Ans)
                ? "New Project Feasibility"
                : /billing.*rate|rate.*change/i.test(step1Ans)
                  ? "Rate Change Impact"
                  : /reduce.*team|team.*size/i.test(step1Ans)
                    ? "Team Reduction"
                    : /over.*budget|budget.*over/i.test(step1Ans)
                      ? "Budget Overrun"
                      : "What-If Analysis";
            const monthYear = new Date().toLocaleDateString("en-US", {
              month: "short",
              year: "numeric",
            });
            const suggestedName =
              step2Ans !== "All projects"
                ? `${typeShort} — ${step2Ans} (${monthYear})`
                : `${typeShort} (${monthYear})`;
            const updatedWalk = {
              ...activeWalk.walk,
              currentStep: 3,
              steps: activeWalk.walk.steps.map((s) =>
                s.stepNumber === 4
                  ? {
                      ...s,
                      message: `**Give this scenario a name** — or press Next to use the suggested name:\n\n_"${suggestedName}"_`,
                      placeholder: suggestedName,
                    }
                  : s,
              ),
            };
            setActiveWalk({ walk: updatedWalk, answers: updatedAnswers });
            setMessages((prev) => [
              ...prev,
              {
                id: `msg-${Date.now()}-walk-user-${stepNum}`,
                role: "user",
                content: answer,
                timestamp: Date.now(),
              },
            ]);
            return;
          }

          // After step 4 (name), show a preview summary before the final confirm step
          if (stepNum === 4) {
            const step1Ans = updatedAnswers[1] ?? "What-If Analysis";
            const step2Ans = updatedAnswers[2] ?? "All projects";
            const step3Ans = updatedAnswers[3] ?? "change";
            const nameAns =
              answer.trim() ||
              (activeWalk.walk.steps.find((s) => s.stepNumber === 4)
                ?.placeholder ??
                "New Scenario");
            updatedAnswers[4] = nameAns;

            const updatedWalk = {
              ...activeWalk.walk,
              currentStep: 5,
              steps: activeWalk.walk.steps.map((s) =>
                s.stepNumber === 5
                  ? {
                      ...s,
                      message: `Here's your scenario:\n\n**📊 ${nameAns}**\n\n• **What you're modelling:** ${step1Ans}\n• **Project scope:** ${step2Ans}\n• **Specific change:** ${step3Ans}\n\n_Saved as a Draft — no firm changes until you explicitly apply it._\n\nClick **Yes, create it** to save and get your plain-language analysis.`,
                    }
                  : s,
              ),
            };
            setActiveWalk({ walk: updatedWalk, answers: updatedAnswers });
            setMessages((prev) => [
              ...prev,
              {
                id: `msg-${Date.now()}-walk-user-${stepNum}`,
                role: "user",
                content: answer,
                timestamp: Date.now(),
              },
            ]);
            return;
          }

          // Step 5 confirm — build the task context for execution
          const step1Ans = updatedAnswers[1] ?? "What-If Analysis";
          const step2Ans = updatedAnswers[2] ?? "All projects";
          const step3Ans = updatedAnswers[3] ?? "change";
          const step4Ans = updatedAnswers[4] ?? "New Scenario";
          // Determine auto-generated name if blank
          const monthYear = new Date().toLocaleDateString("en-US", {
            month: "short",
            year: "numeric",
          });
          const typeShort2 = /lose.*key|key.*person/i.test(step1Ans)
            ? "Staffing Risk"
            : /add.*project|new project/i.test(step1Ans)
              ? "New Project Feasibility"
              : /billing.*rate|rate.*change/i.test(step1Ans)
                ? "Rate Change Impact"
                : /reduce.*team|team.*size/i.test(step1Ans)
                  ? "Team Reduction"
                  : /over.*budget|budget.*over/i.test(step1Ans)
                    ? "Budget Overrun"
                    : "What-If Analysis";
          const finalName =
            step4Ans.trim() ||
            (step2Ans !== "All projects"
              ? `${typeShort2} — ${step2Ans} (${monthYear})`
              : `${typeShort2} (${monthYear})`);

          const previewText = `Here's what I'll create:\n\n📊 **${finalName}**\n\n• **Scenario type:** ${step1Ans}\n• **Project scope:** ${step2Ans}\n• **Change modelled:** ${step3Ans}\n• **Status:** Draft — no firm changes until you analyse and apply\n\nSay **yes** to save this scenario, and I'll immediately run the analysis and explain what it means in plain language.`;
          setActiveTaskContextSafe({
            taskType: "scenario",
            currentStep: 1,
            totalSteps: 1,
            awaitingConfirmation: true,
            data: {
              scenarioName: finalName,
              step1Answer: step1Ans,
              step2Answer: step2Ans,
              step3Answer: step3Ans,
              goal: `${step1Ans} — ${step3Ans}`,
              creationMode: "phase_c_walk",
            },
          });
          setMessages((prev) => [
            ...prev,
            {
              id: `msg-${Date.now()}-walk-user`,
              role: "user",
              content: answer,
              timestamp: Date.now(),
            },
            {
              id: `msg-${Date.now()}-walk-done`,
              role: "cara",
              content: previewText,
              timestamp: Date.now(),
              actions: [
                { label: "Yes, create it", href: "" },
                { label: "Cancel", href: "" },
              ],
              taskContext: {
                taskType: "scenario",
                currentStep: 1,
                totalSteps: 1,
                awaitingConfirmation: true,
                data: {
                  scenarioName: finalName,
                  step1Answer: step1Ans,
                  step2Answer: step2Ans,
                  step3Answer: step3Ans,
                  goal: `${step1Ans} — ${step3Ans}`,
                  creationMode: "phase_c_walk",
                },
              },
            },
          ]);
        } else if (isTimeWalk && user) {
          // Build time entry from walk answers (6 steps: project, hours, date, billable, activity, notes)
          const projectName = updatedAnswers[1] ?? "";
          const hours = Number.parseFloat(updatedAnswers[2] ?? "0") || 0;
          const date =
            updatedAnswers[3] ?? new Date().toISOString().split("T")[0];
          const billableRaw = updatedAnswers[4] ?? "Billable";
          const billable = !/non.?billable/i.test(billableRaw);
          const activity = updatedAnswers[5] ?? "General";
          const notes = updatedAnswers[6] ?? "";
          const proj = projects.find((p) =>
            p.name.toLowerCase().includes(projectName.toLowerCase()),
          );

          // Enforce mandatory notes
          if (!notes.trim()) {
            setActiveWalk({
              walk: {
                ...activeWalk.walk,
                currentStep: 6,
              },
              answers: updatedAnswers,
            });
            setMessages((prev) => [
              ...prev,
              {
                id: `msg-${Date.now()}-walk-user`,
                role: "user",
                content: answer,
                timestamp: Date.now(),
              },
              {
                id: `msg-${Date.now()}-notes-required`,
                role: "cara",
                content:
                  "A note is required — what did you work on? (e.g. Client meeting, design review, site inspection)",
                timestamp: Date.now(),
              },
            ]);
            return;
          }

          const previewText = `Here's what I'll log:\n\n• **${hours}h** on **${projectName}**\n• Date: **${date}**\n• Billable: **${billable ? "Yes" : "No"}**\n• Activity: **${activity}**\n• Note: **${notes}**\n• Status: Draft\n\nReady? Just say **yes** to save it.`;
          setActiveTaskContextSafe({
            taskType: "time_entry",
            currentStep: 1,
            totalSteps: 1,
            awaitingConfirmation: true,
            data: {
              projectName,
              projectId: proj?.id,
              hours,
              date,
              billable,
              activity,
              notes,
            },
          });
          setMessages((prev) => [
            ...prev,
            {
              id: `msg-${Date.now()}-walk-user`,
              role: "user",
              content: answer,
              timestamp: Date.now(),
            },
            {
              id: `msg-${Date.now()}-walk-done`,
              role: "cara",
              content: previewText,
              timestamp: Date.now(),
              actions: [
                { label: "Yes — log it", href: "" },
                { label: "Cancel", href: "" },
              ],
              taskContext: {
                taskType: "time_entry",
                currentStep: 1,
                totalSteps: 1,
                awaitingConfirmation: true,
                data: {
                  projectName,
                  projectId: proj?.id,
                  hours,
                  date,
                  billable,
                  activity,
                  notes,
                },
              },
            },
          ]);
        } else if (isExpenseWalk && user) {
          const category = updatedAnswers[1] ?? "General";
          const amount = Number.parseFloat(updatedAnswers[2] ?? "0") || 0;
          const date =
            updatedAnswers[3] ?? new Date().toISOString().split("T")[0];
          const description = updatedAnswers[4] ?? "Expense";
          const projectName =
            updatedAnswers[5] === "No project" || !updatedAnswers[5]
              ? undefined
              : updatedAnswers[5];
          const proj = projectName
            ? projects.find((p) =>
                p.name.toLowerCase().includes(projectName.toLowerCase()),
              )
            : undefined;

          // Enforce mandatory description
          if (!description.trim() || description === "Expense") {
            setActiveWalk({
              walk: {
                ...activeWalk.walk,
                currentStep: 4,
              },
              answers: updatedAnswers,
            });
            setMessages((prev) => [
              ...prev,
              {
                id: `msg-${Date.now()}-walk-user`,
                role: "user",
                content: answer,
                timestamp: Date.now(),
              },
              {
                id: `msg-${Date.now()}-desc-required`,
                role: "cara",
                content:
                  "A description is required — what was this expense for? (e.g. Client lunch at XYZ, flight to NY)",
                timestamp: Date.now(),
              },
            ]);
            return;
          }

          const previewText = `Here's what I'll log:\n\n• **$${amount}** — ${description}\n• Category: **${category}**\n• Date: **${date}**${projectName ? `\n• Project: **${projectName}**` : ""}\n• Status: Draft\n\nSay **yes** to save it.`;
          setActiveTaskContextSafe({
            taskType: "expense",
            currentStep: 1,
            totalSteps: 1,
            awaitingConfirmation: true,
            data: {
              amount,
              description,
              category,
              date,
              projectName,
              projectId: proj?.id,
            },
          });
          setMessages((prev) => [
            ...prev,
            {
              id: `msg-${Date.now()}-walk-user`,
              role: "user",
              content: answer,
              timestamp: Date.now(),
            },
            {
              id: `msg-${Date.now()}-walk-done`,
              role: "cara",
              content: previewText,
              timestamp: Date.now(),
              actions: [
                { label: "Yes — save expense", href: "" },
                { label: "Cancel", href: "" },
              ],
              taskContext: {
                taskType: "expense",
                currentStep: 1,
                totalSteps: 1,
                awaitingConfirmation: true,
                data: {
                  amount,
                  description,
                  category,
                  date,
                  projectName,
                  projectId: proj?.id,
                },
              },
            },
          ]);
        } else if (isPTOWalk && user) {
          const ptoType = updatedAnswers[1] ?? "Vacation";
          const startDate =
            updatedAnswers[2] ?? new Date().toISOString().split("T")[0];
          const endDate = updatedAnswers[3] ?? startDate;
          const notes =
            updatedAnswers[4] !== "" ? updatedAnswers[4] : undefined;
          const previewText = `Here's your PTO request:\n\n• Type: **${ptoType}**\n• From: **${startDate}** to **${endDate}**${notes ? `\n• Note: ${notes}` : ""}\n\nSay **yes** to submit it to your manager.`;
          setActiveTaskContextSafe({
            taskType: "pto_request",
            currentStep: 1,
            totalSteps: 1,
            awaitingConfirmation: true,
            data: { ptoType, startDate, endDate, notes },
          });
          setMessages((prev) => [
            ...prev,
            {
              id: `msg-${Date.now()}-walk-user`,
              role: "user",
              content: answer,
              timestamp: Date.now(),
            },
            {
              id: `msg-${Date.now()}-walk-done`,
              role: "cara",
              content: previewText,
              timestamp: Date.now(),
              actions: [
                { label: "Yes — submit PTO request", href: "" },
                { label: "Cancel", href: "" },
              ],
              taskContext: {
                taskType: "pto_request",
                currentStep: 1,
                totalSteps: 1,
                awaitingConfirmation: true,
                data: { ptoType, startDate, endDate, notes },
              },
            },
          ]);
        } else if (isResourceWalk) {
          const resourceName = updatedAnswers[1] ?? "the resource";
          const projectName = updatedAnswers[2] ?? "the project";
          const weeklyHours = Number.parseFloat(updatedAnswers[3] ?? "0") || 0;
          const assignmentType = updatedAnswers[4] ?? "adding capacity";
          // Find resource and project by name
          const matchedEmployee = employees.find((e) =>
            e.name.toLowerCase().includes(resourceName.toLowerCase()),
          );
          const matchedProject = projects.find((p) =>
            p.name.toLowerCase().includes(projectName.toLowerCase()),
          );
          const currentLoad = matchedEmployee
            ? allocations
                .filter((a) => a.userId === matchedEmployee.id)
                .reduce((sum, a) => sum + (a.weeklyCapHours ?? 0), 0)
            : null;
          const capacity = matchedEmployee?.weeklyHours ?? 40;
          const newTotal =
            currentLoad !== null ? currentLoad + weeklyHours : weeklyHours;
          const overAllocated = newTotal > capacity;
          const previewText = `Here's what I'll do:\n\n• Assign **${resourceName}** → **${projectName}**\n• **${weeklyHours}h/week** — ${assignmentType}${currentLoad !== null ? `\n• Current load: **${currentLoad}h/week** of ${capacity}h capacity` : ""}\n• After assignment: **${newTotal}h/week**${overAllocated ? ` ⚠️ Over capacity by ${newTotal - capacity}h` : " ✓ Within capacity"}\n\nSay **yes** to save this assignment.`;
          setActiveTaskContextSafe({
            taskType: "resource_assignment",
            currentStep: 1,
            totalSteps: 1,
            awaitingConfirmation: true,
            data: {
              resourceName,
              resourceId: matchedEmployee?.id,
              projectName,
              projectId: matchedProject?.id,
              weeklyHours,
              assignmentType,
            },
          });
          setMessages((prev) => [
            ...prev,
            {
              id: `msg-${Date.now()}-walk-user`,
              role: "user",
              content: answer,
              timestamp: Date.now(),
            },
            {
              id: `msg-${Date.now()}-walk-done`,
              role: "cara",
              content: previewText,
              timestamp: Date.now(),
              actions: [
                { label: "Yes — assign now", href: "" },
                {
                  label: "Model in Scenario Builder instead",
                  href: "/scenario",
                },
                { label: "Cancel", href: "" },
              ],
              taskContext: {
                taskType: "resource_assignment",
                currentStep: 1,
                totalSteps: 1,
                awaitingConfirmation: true,
                data: {
                  resourceName,
                  resourceId: matchedEmployee?.id,
                  projectName,
                  projectId: matchedProject?.id,
                  weeklyHours,
                  assignmentType,
                },
              },
            },
          ]);
        } else if (isProjectWalk && user) {
          // Build project creation from walk answers (5 steps: name/client, contract, budget, timeline, PM)
          const nameAndClient = updatedAnswers[1] ?? "New Project";
          const contractType = updatedAnswers[2] ?? "Time & Materials (T&M)";
          const budget = Number.parseFloat(updatedAnswers[3] ?? "0") || 0;
          const timeline = updatedAnswers[4] ?? "";
          const pmName = updatedAnswers[5] ?? "";
          const matchedPM = employees.find((e) =>
            e.name.toLowerCase().includes(pmName.toLowerCase()),
          );

          const previewText = `Here's the project I'll create:\n\n• **Name:** ${nameAndClient}\n• **Contract:** ${contractType}\n• **Budget:** $${budget.toLocaleString()}${timeline ? `\n• **Timeline:** ${timeline}` : ""}${pmName ? `\n• **PM:** ${pmName}` : ""}\n• **Status:** Active\n\nSay **yes** to create this project.`;
          setActiveTaskContextSafe({
            taskType: "generic",
            currentStep: 1,
            totalSteps: 1,
            awaitingConfirmation: true,
            data: {
              projectCreation: "true",
              nameAndClient,
              contractType,
              budget,
              timeline,
              pmName,
              pmId: matchedPM?.id,
            },
          });
          setMessages((prev) => [
            ...prev,
            {
              id: `msg-${Date.now()}-walk-user`,
              role: "user",
              content: answer,
              timestamp: Date.now(),
            },
            {
              id: `msg-${Date.now()}-walk-done`,
              role: "cara",
              content: previewText,
              timestamp: Date.now(),
              actions: [
                { label: "Yes — create project", href: "" },
                { label: "Cancel", href: "" },
              ],
              taskContext: {
                taskType: "generic",
                currentStep: 1,
                totalSteps: 1,
                awaitingConfirmation: true,
                data: {
                  projectCreation: "true",
                  nameAndClient,
                  contractType,
                  budget,
                  timeline,
                  pmName,
                  pmId: matchedPM?.id,
                },
              },
            },
          ]);
        } else {
          // Generic walk completion — show summary and set awaitingConfirmation
          const summary = Object.entries(updatedAnswers)
            .map(([k, v]) => `Step ${k}: ${v}`)
            .join("\n");
          setMessages((prev) => [
            ...prev,
            {
              id: `msg-${Date.now()}-walk-user`,
              role: "user",
              content: answer,
              timestamp: Date.now(),
            },
            {
              id: `msg-${Date.now()}-walk-done`,
              role: "cara",
              content: `All set — here's what I have:\n\n${summary}\n\nSay **yes** to proceed or tell me what to adjust.`,
              timestamp: Date.now(),
            },
          ]);
        }
      } else {
        setActiveWalk({
          walk: { ...activeWalk.walk, currentStep: nextStep },
          answers: updatedAnswers,
        });
        setMessages((prev) => [
          ...prev,
          {
            id: `msg-${Date.now()}-walk-user-${stepNum}`,
            role: "user",
            content: answer,
            timestamp: Date.now(),
          },
        ]);
      }
    },
    [
      activeWalk,
      user,
      projects,
      allocations,
      employees,
      setActiveTaskContextSafe,
    ],
  );

  const handleWalkCancel = useCallback(() => {
    setActiveWalk(null);
    setActiveSequence(null);
    setMessages((prev) => [
      ...prev,
      {
        id: `msg-${Date.now()}-walk-cancelled`,
        role: "cara",
        content:
          "Walk cancelled — we can come back to it any time. What else can I help with?",
        timestamp: Date.now(),
      },
    ]);
  }, []);

  // ── Send message handler ──────────────────────────────────────────────────
  const sendMessageRef = useRef<(text: string) => void>(() => undefined);

  const sendMessage = useCallback(
    async (text: string) => {
      const trimmed = text.trim();
      if (!trimmed || !user) return;

      // ── Demo event tracking (fire-and-forget, never blocks workflow) ─────
      if (
        (user.role as string) === "demo" ||
        (user.role as string) === "demo_viewer"
      ) {
        const sessionId =
          localStorage.getItem("cara_demo_session") ??
          (() => {
            const id = `demo-${Date.now()}`;
            localStorage.setItem("cara_demo_session", id);
            return id;
          })();
        backendService
          .recordDemoEvent(
            user.id ?? "demo-user",
            sessionId,
            user.firmId ?? "firm-1",
            "cara_interaction",
            window.location.pathname,
            trimmed.slice(0, 80),
            "sent",
            BigInt(0),
          )
          .catch(() => {});
      }

      if (detectCancelIntent(trimmed) && (activeWalk || activeSequence)) {
        setActiveWalk(null);
        setActiveSequence(null);
        const userMsg: ChatMessage = {
          id: `msg-${Date.now()}`,
          role: "user",
          content: trimmed,
          timestamp: Date.now(),
        };
        setMessages((prev) => [
          ...prev,
          userMsg,
          {
            id: `msg-${Date.now()}-cancel-resp`,
            role: "cara",
            content:
              "No problem — I've cancelled that. Nothing was changed. What else can I help you with?",
            timestamp: Date.now(),
          },
        ]);
        setInput("");
        speechInput.clearTranscript();
        return;
      }

      // ── PRIORITY 0: Walk intent bypass — fires BEFORE affirmative detection ──
      // If the user's message is a clear action intent (walk time, PTO, expense, scenario, etc.),
      // we ALWAYS launch the walk regardless of any prevTaskContext.
      // This prevents "walk me through logging hours" from being swallowed by affirmative handling
      // when there's a lingering task context from a previous interaction.

      // ── WIO CHECK: If a workflow is active in canister, route input to it first ──
      if (
        activeWIO &&
        (activeWIO.status === "active" || activeWIO.status === "awaiting_input")
      ) {
        const wioWorkflow = String(activeWIO.workflowId ?? "");
        const lower = trimmed.toLowerCase().trim();
        // Only intercept for approval workflows via WIO — other workflows use existing task walk
        if (wioWorkflow === "approval") {
          const userMsg: ChatMessage = {
            id: `msg-${Date.now()}`,
            role: "user",
            content: trimmed,
            timestamp: Date.now(),
          };
          setMessages((prev) => [...prev, userMsg]);
          setInput("");
          speechInput.clearTranscript();
          if (
            /^(approve|yes|ok|okay|good|looks good|go ahead|approve it|do it)\b/i.test(
              lower,
            )
          ) {
            // route to approval fast-path — fall through to existing approval_walk handler
          } else if (/^(decline|no|reject|deny)\b/i.test(lower)) {
            // route to decline — fall through
          } else if (/^(skip|later|not now|skip for now)\b/i.test(lower)) {
            // route to skip — fall through
          } else {
            setMessages((prev) => [
              ...prev,
              {
                id: `msg-wio-${Date.now()}`,
                role: "cara" as const,
                content: `I'm waiting for your response on the **${wioWorkflow.replace(/_/g, " ")}** workflow: **approve**, **decline**, or **skip**.`,
                timestamp: Date.now(),
                actions: [
                  { label: "Approve" },
                  { label: "Decline" },
                  { label: "Skip for now" },
                ],
              },
            ]);
            setIsTyping(false);
            return;
          }
        }
      }

      const earlyIntent = detectSkillIntent(trimmed);
      const isWalkIntent = earlyIntent?.startsWith("walk_") ?? false;
      // Only bypass when the message is a genuine action phrase — NOT when it could be a bare
      // affirmative like "yes", "sure", "ok". The walk pattern check below confirms intent.
      const isActionPhrase =
        isWalkIntent &&
        !/^(yes|yep|yeah|yup|sure|ok|okay|go ahead|do it|correct|right|sounds good|proceed|confirm|absolutely|definitely|ready|perfect|great|please|continue|next|start|begin|go)\s*\.?$/i.test(
          trimmed,
        );

      // CRITICAL FIX: Walk intents bypass even if caraContext is temporarily null.
      // Build a minimal fallback context using live stores so walks always launch.
      const effectiveCaraContext: typeof caraContext =
        caraContext ??
        (user
          ? {
              userName: user.name.split(" ")[0],
              userRole: user.role,
              route,
              projects,
              employees,
              allocations,
              expenses,
              timeEntries,
              scenarios,
              bqeMart,
              bqeScenarios: [],
            }
          : null);

      if (isActionPhrase && effectiveCaraContext) {
        // ── walk_approvals: load from CANISTER, not store (fixes demo-data loop) ──
        if (earlyIntent === "walk_approvals") {
          const userMsg: ChatMessage = {
            id: `msg-${Date.now()}`,
            role: "user",
            content: trimmed,
            timestamp: Date.now(),
          };
          // Show user message + loading state immediately
          setMessages((prev) => [...prev, userMsg]);
          setInput("");
          speechInput.clearTranscript();
          setIsTyping(true);

          try {
            // CANISTER-FIRST: always load real pending approvals from backend
            const { ptoRequests: pendingPTOItems, expenses: pendingExp } =
              await backendService.getPendingApprovals(
                user.id ?? "current-user",
                user.firmId ?? "firm-1",
                user.role,
              );

            const approvalItems: Array<{
              id: string;
              type: "expense" | "pto";
              label: string;
              employeeEmail: string;
              employeeName: string;
            }> = [
              ...pendingExp.slice(0, 5).map((e) => ({
                id: e.id,
                type: "expense" as const,
                label: `**${e.employeeName ?? "Team member"}** — Expense $${(e.amount ?? 0).toLocaleString()} for ${e.description ?? "expense"}`,
                employeeEmail: `${e.employeeId}@firm.com`,
                employeeName: e.employeeName ?? "Employee",
              })),
              ...pendingPTOItems.slice(0, 3).map((r) => ({
                id: r.id,
                type: "pto" as const,
                label: `**${r.employeeName ?? "Team member"}** — PTO ${r.startDate ?? "?"} to ${r.endDate ?? "?"}`,
                employeeEmail: `${r.employeeId}@firm.com`,
                employeeName: r.employeeName ?? "Employee",
              })),
            ];

            if (approvalItems.length === 0) {
              setMessages((prev) => [
                ...prev,
                {
                  id: `msg-${Date.now()}-cara`,
                  role: "cara",
                  content:
                    "Your approval queue is empty — nothing waiting right now! 🎉",
                  timestamp: Date.now(),
                  actions: [{ label: "Dashboard", href: "/dashboard" }],
                },
              ]);
              return;
            }

            const firstItem = approvalItems[0]!;
            const ctx: TaskWalkContext = {
              taskType: "approval_walk",
              currentStep: 1,
              totalSteps: approvalItems.length,
              data: {
                approvalItems,
                currentIndex: 0,
                approved: 0,
                declined: 0,
                skipped: 0,
              },
              awaitingConfirmation: false,
            };
            // Persist WIO to canister BEFORE showing the question (timing fix)
            backendService
              .wioCreate(
                user.id ?? "current-user",
                "approval",
                user.role,
                user.firmId ?? "firm-1",
                "1",
                "approve_or_decline_or_skip",
                ["approve", "decline", "skip"],
              )
              .then((wio) => {
                if (wio) setActiveWIO(wio);
              })
              .catch(() => {});
            backendService
              .wioSetAwaiting(
                user.id ?? "current-user",
                "approve_or_decline_or_skip",
              )
              .catch(() => {});
            setActiveTaskContextSafe(ctx);
            setMessages((prev) => [
              ...prev,
              {
                id: `msg-${Date.now()}-cara`,
                role: "cara",
                content: `Let's go through them. First up (1 of ${approvalItems.length}):\n\n${firstItem.label}\n\nApprove, decline, or skip?`,
                timestamp: Date.now(),
                actions: [
                  { label: "Approve", href: "" },
                  { label: "Decline", href: "" },
                  { label: "Skip for now", href: "" },
                ],
                taskContext: ctx,
              },
            ]);
          } catch {
            setMessages((prev) => [
              ...prev,
              {
                id: `msg-${Date.now()}-err`,
                role: "cara",
                content:
                  "⚠️ Could not load your approval queue right now. Please try again.",
                timestamp: Date.now(),
                isError: true,
              },
            ]);
          } finally {
            setIsTyping(false);
          }
          return;
        }

        let walk: TaskWalk | null = null;
        if (earlyIntent === "walk_time_entry")
          walk = walkTimeEntryFlow(effectiveCaraContext);
        else if (earlyIntent === "walk_expense")
          walk = walkExpenseFlow(effectiveCaraContext);
        else if (earlyIntent === "walk_scenario")
          walk = walkScenarioCreationFlow(effectiveCaraContext);
        else if (earlyIntent === "walk_planner")
          walk = walkPlannerFlow(effectiveCaraContext);
        else if (earlyIntent === "walk_resource")
          walk = walkResourceAssignmentFlow(effectiveCaraContext);
        else if (earlyIntent === "walk_project")
          walk = walkProjectCreationFlow(effectiveCaraContext);
        else if (earlyIntent === "walk_pto")
          walk = walkPTOFlowForContext(effectiveCaraContext);

        if (walk) {
          const userMsg: ChatMessage = {
            id: `msg-${Date.now()}`,
            role: "user",
            content: trimmed,
            timestamp: Date.now(),
          };
          const introText = walk.id.startsWith("walk-sc")
            ? "No scenario-builder knowledge needed — just answer the questions below and I'll build it and explain the results in plain language."
            : `Sure, let me walk you through **${walk.title}** step by step. Use the panel below to answer each question — I'll guide you all the way through.`;
          const caraMsg: ChatMessage = {
            id: `msg-${Date.now()}-cara`,
            role: "cara",
            content: introText,
            timestamp: Date.now(),
          };
          setMessages((prev) => [...prev, userMsg, caraMsg]);
          setActiveWalk({ walk, answers: {} });
          setActiveSequence({
            id: walk.id,
            title: walk.title,
            approvalKey: walk.id,
            canCancel: true,
          });
          // Clear any lingering task context so it doesn't interfere
          setActiveTaskContextSafe(null);
          setInput("");
          speechInput.clearTranscript();
          return;
        }
      }

      // ── CRITICAL: Early affirmative detection (MUST run before all other routing) ──
      // Read activeTaskContext from the REF — this is always synchronously up-to-date.
      // The React state (activeTaskContext) may lag due to async batching.
      const prevTaskContext = activeTaskContextRef.current ?? activeTaskContext;

      // Core affirmative regex: the trimmed input must be ONLY an affirmative word/phrase,
      // optionally followed by a single politeness word ("please" or "thanks").
      // This prevents "yes please stop logging" from being treated as a bare affirmative.
      const isCoreAffirmative =
        /^(yes|yep|yeah|yup|sure|ok|okay|go ahead|do it|correct|right|sounds good|let'?s do it|let'?s go|proceed|confirm|confirmed|absolutely|definitely|ready|perfect|great|please|yes please|continue|next|approve all|approve them|go|let'?s start|start|begin|kick it off|do that|sounds right|that'?s right|make it so|submit it|save it|log it|create it|send it|of course|looks good|looks right)(\s+(please|thanks|thank you))?$/i.test(
          trimmed,
        );

      // Extended affirmatives that only count when there IS a pending context
      // (e.g., user responding "walk me through" to Cara's "Want me to walk you through?")
      // IMPORTANT: Never treat as affirmative if it's a specific walk intent (has a direct walk target).
      // "walk me through logging hours" is NOT an affirmative — it's a new action phrase.
      // Only bare "walk me through" / "walk me through them" (no specific target) = affirmative.
      const isContextualAffirmative =
        prevTaskContext != null &&
        !isActionPhrase && // never treat walk intents as affirmatives
        /^(walk me through them?|guide me|take me through|run me through|go through them|go through it|one by one|walk me through them|walk through them|approve|decline|reject|skip|skip for now|please do|do please|let'?s proceed|let'?s continue|i'?m ready|i am ready)\b.*$/i.test(
          trimmed,
        );

      const isAffirmative = isCoreAffirmative || isContextualAffirmative;

      if (isAffirmative) {
        // Case 1: Awaiting explicit confirmation for a write action (time entry, expense, scenario commit)
        // CRITICAL FIX: Execute the action DIRECTLY here. Do NOT fall through to generateResponse.
        // generateResponse returns text-only confirmation messages but never calls the store functions.
        if (
          prevTaskContext?.awaitingConfirmation &&
          !prevTaskContext.pendingQuestion
        ) {
          const userMsg: ChatMessage = {
            id: `msg-${Date.now()}`,
            role: "user",
            content: trimmed,
            timestamp: Date.now(),
          };
          setMessages((prev) => [...prev, userMsg]);
          setInput("");
          speechInput.clearTranscript();
          setIsTyping(true);
          await new Promise((r) => setTimeout(r, 350));
          try {
            let resultText = "";
            let resultActions: ActionSuggestion[] = [];

            if (prevTaskContext.taskType === "time_entry") {
              const data = prevTaskContext.data;
              // Fix: validate notes is non-empty before submitting (notes is required)
              if (!data.notes || String(data.notes).trim() === "") {
                const repromptMsg: ChatMessage = {
                  id: `msg-${Date.now()}`,
                  role: "cara",
                  content: "One more thing — what did you work on? (required)",
                  timestamp: Date.now(),
                  actions: [],
                };
                setMessages((prev) => [...prev, repromptMsg]);
                setIsTyping(false);
                // Keep awaitingConfirmation true and pendingQuestion set so next reply fills notes
                setActiveTaskContext((prev) =>
                  prev
                    ? {
                        ...prev,
                        data: { ...prev.data },
                        pendingQuestion: "notes",
                      }
                    : prev,
                );
                activeTaskContextRef.current = prevTaskContext
                  ? {
                      ...prevTaskContext,
                      data: {
                        ...(prevTaskContext.data ?? {}),
                        notes: undefined,
                      },
                      pendingQuestion: "notes",
                    }
                  : prevTaskContext;
                return;
              }
              const entry = {
                projectName: String(data.projectName ?? ""),
                projectId: data.projectId ? String(data.projectId) : undefined,
                hours: Number(data.hours),
                date: String(
                  data.date ?? new Date().toISOString().split("T")[0],
                ),
                activity: data.activity ? String(data.activity) : undefined,
                notes: String(data.notes),
                confidence: "high" as const,
                confirmMessage: "",
              };
              recordUserAction(user.id ?? "current-user", "time_entry");
              // Fix: read billable from task context data (collected in guided walk step 4)
              const isBillable =
                String(data.billable ?? "Billable").toLowerCase() !==
                "non-billable";
              // REAL BACKEND CALL — await before updating local state
              try {
                await backendService.caraCreateTimeEntry({
                  projectId: entry.projectId ?? entry.projectName ?? "unknown",
                  userId: user.id ?? "current-user",
                  firmId: user.firmId ?? "firm-1",
                  date: entry.date,
                  hours: entry.hours,
                  billable: isBillable,
                  description:
                    entry.notes ?? entry.activity ?? "Time entry via Cara",
                });
                // Only update local state after backend confirms
                const result = executeSubmitTimeEntry(
                  entry,
                  user.id ?? "current-user",
                  user.name,
                  addTimeEntry,
                  projects,
                  updateProject,
                );
                resultText = result.message;
              } catch (err) {
                console.warn("[backend] caraCreateTimeEntry failed:", err);
                resultText = "⚠️ Could not save the entry. Please try again.";
              }
              resultActions = [
                { label: "View my entries", href: "/time-entry" },
                { label: "Add another entry", href: "" },
                { label: "What needs my attention?", href: "/dashboard" },
              ];
            } else if (prevTaskContext.taskType === "expense") {
              const data = prevTaskContext.data;
              const expenseData = {
                amount: Number(data.amount),
                description: String(data.description ?? ""),
                projectName: data.projectName
                  ? String(data.projectName)
                  : undefined,
                projectId: data.projectId ? String(data.projectId) : undefined,
                category: String(data.category ?? "General"),
                confidence: "high" as const,
                confirmMessage: "",
              };
              recordUserAction(user.id ?? "current-user", "expense");
              // REAL BACKEND CALL — await before updating local state
              try {
                await backendService.createExpense({
                  firmId: user.firmId ?? "firm-1",
                  employeeId: user.id ?? "current-user",
                  employeeName: user.name,
                  amount: expenseData.amount,
                  category:
                    (expenseData.category as ExpenseCategory) ??
                    ExpenseCategory.Other,
                  description: expenseData.description,
                  projectId: expenseData.projectId,
                  status: ExpenseStatus.Draft,
                });
                // Only update local state after backend confirms
                const result = executeSubmitExpense(
                  expenseData,
                  user.id ?? "current-user",
                  user.name,
                  addExpense,
                );
                resultText = result.message;
              } catch (err) {
                console.warn("[backend] caraCreateExpense failed:", err);
                resultText = "⚠️ Could not save the expense. Please try again.";
              }
              resultActions = [
                { label: "Add another expense", href: "/expenses" },
                { label: "View my expenses", href: "/expenses" },
                { label: "Submit for approval", href: "/expenses" },
              ];
            } else if (
              prevTaskContext.taskType === "scenario" &&
              prevTaskContext.data?.creationMode
            ) {
              const d = prevTaskContext.data as Record<string, string>;
              const name = d.scenarioName ?? "New Scenario";
              const isPhaseC = d.creationMode === "phase_c_walk";

              if (isPhaseC) {
                // Phase C walk — local store creation + plain-language analysis
                try {
                  // Create in local store (scenarios use Zustand store as the source of truth)
                  executeCreateScenarioFromWalk(
                    {
                      generatedName: name,
                      scenarioTypeLabel: d.step1Answer,
                      changeDescription: d.step3Answer,
                      affectedProjects:
                        d.step2Answer && d.step2Answer !== "All projects"
                          ? [d.step2Answer]
                          : undefined,
                    },
                    user.name,
                    addScenario,
                  );
                  // Generate plain-language analysis immediately
                  const analysis = buildScenarioPlainLanguageAnalysis(
                    name,
                    d.step1Answer ?? "",
                    d.step2Answer ?? "All projects",
                    d.step3Answer ?? "",
                    projects,
                  );
                  const riskEmoji =
                    analysis.riskLevel === "low"
                      ? "🟢"
                      : analysis.riskLevel === "moderate"
                        ? "🟡"
                        : analysis.riskLevel === "elevated"
                          ? "🟠"
                          : "🔴";
                  const paragraphText = analysis.paragraphs.join("\n\n");
                  resultText = [
                    `✅ **"${name}"** is saved in your Scenario Builder as a Draft.`,
                    "",
                    `${riskEmoji} ${analysis.headline}`,
                    "",
                    paragraphText,
                    "",
                    "_This scenario is a draft — nothing changes in your firm until you open the Scenario Builder and click Apply._",
                  ].join("\n");
                  resultActions = analysis.nextStepChips.map((chip) => ({
                    label: chip,
                    href: chip.toLowerCase().includes("breakdown")
                      ? "/scenario"
                      : "",
                  }));
                  resultActions.push({
                    label: "Open in Scenario Builder",
                    href: "/scenario",
                  });
                } catch (err) {
                  console.warn("[scenario] Phase C creation failed:", err);
                  // Fallback to simple creation
                  executeCreateScenario(
                    { name, description: d.goal ?? "" },
                    user.name,
                    addScenario,
                  );
                  resultText = `✅ Scenario **"${name}"** saved as a Draft. Open the Scenario Builder to run the analysis and see the full impact breakdown.`;
                  resultActions = [
                    { label: "Open Scenario Builder", href: "/scenario" },
                    { label: "Run analysis", href: "/scenario" },
                  ];
                }
              } else {
                // Legacy walk — simple creation
                const result = executeCreateScenario(
                  { name, description: d.goal ?? "" },
                  user.name,
                  addScenario,
                );
                resultText = result.message;
                resultActions = [
                  { label: "Open Scenario Builder", href: "/scenario" },
                  { label: "Add a change", href: "/scenario" },
                  { label: "Run analysis", href: "/scenario" },
                ];
              }
            } else if (prevTaskContext.taskType === "pto_request") {
              const d = prevTaskContext.data as Record<string, string>;
              const ptoTypeMap: Record<string, PTOType> = {
                Vacation: PTOType.Vacation,
                SickLeave: PTOType.SickLeave,
                PersonalDay: PTOType.PersonalDay,
                Other: PTOType.Other,
              };
              // REAL BACKEND CALL — await before showing success
              try {
                await backendService.submitPTORequest(
                  {
                    firmId: user.firmId ?? "firm-1",
                    employeeId: user.id ?? "current-user",
                    employeeName: user.name,
                    startDate:
                      d.startDate ?? new Date().toISOString().split("T")[0],
                    endDate:
                      d.endDate ?? new Date().toISOString().split("T")[0],
                    days: 1,
                    ptoType:
                      ptoTypeMap[d.ptoType ?? "Vacation"] ?? PTOType.Vacation,
                    notes: d.notes,
                  },
                  "manager@firm.com",
                  "Manager",
                );
                // Only update local store after backend confirms
                const result = executeSubmitPTORequest(
                  {
                    startDate:
                      d.startDate ?? new Date().toISOString().split("T")[0],
                    endDate:
                      d.endDate ?? new Date().toISOString().split("T")[0],
                    ptoType: (d.ptoType ?? "Vacation") as
                      | "Vacation"
                      | "SickLeave"
                      | "PersonalDay"
                      | "Other",
                    notes: d.notes,
                  },
                  user.id ?? "current-user",
                  user.name,
                  addPTORequest,
                );
                resultText = result.message;
              } catch (err) {
                console.warn("[backend] submitPTORequest failed:", err);
                resultText =
                  "⚠️ Could not submit the PTO request. Please try again.";
              }
              resultActions = [
                { label: "View my PTO balance", href: "/pto" },
                { label: "See pending requests", href: "/pto" },
                { label: "Back to dashboard", href: "/dashboard" },
              ];
            } else if (prevTaskContext.taskType === "pto_approve") {
              const d = prevTaskContext.data as Record<string, string>;
              const req = ptoRequests.find((r) => r.id === d.requestId);
              // REAL BACKEND CALL — await before updating local state
              if (req) {
                try {
                  await backendService.approvePTO(
                    d.requestId ?? "",
                    user.id ?? "current-user",
                    user.name,
                    null,
                    `${req.employeeId}@firm.com`,
                    req.employeeName ?? "Employee",
                    user.role,
                  );
                  const result = executeApprovePTO(
                    d.requestId ?? "",
                    ptoRequests,
                    user.id ?? "current-user",
                    user.name,
                  );
                  // Backend confirmed — update local state
                  updatePTO(d.requestId ?? "", {
                    status: "Approved",
                    managerId: user.id ?? "current-user",
                    managerName: user.name,
                  });
                  resultText = result.success
                    ? result.message
                    : `I couldn't find that PTO request. It may have already been processed. Head to PTO to review manually.`;
                } catch (err) {
                  console.warn("[backend] caraApprovePTO failed:", err);
                  resultText =
                    "⚠️ Could not approve the PTO request. Please try again.";
                }
              } else {
                resultText = `I couldn't find that PTO request. It may have already been processed. Head to PTO to review manually.`;
              }
              resultActions = [
                { label: "View all pending requests", href: "/pto" },
                { label: "Back to dashboard", href: "/dashboard" },
              ];
            } else if (prevTaskContext.taskType === "resource_assignment") {
              const d = prevTaskContext.data as Record<string, unknown>;
              const resourceName = String(d.resourceName ?? "Resource");
              const projectName = String(d.projectName ?? "Project");
              const weeklyHours = Number(d.weeklyHours ?? 0);
              const resourceId = d.resourceId
                ? String(d.resourceId)
                : undefined;
              const projectId = d.projectId ? String(d.projectId) : undefined;
              if (resourceId && projectId) {
                recordUserAction(user.id ?? "current-user", "project");
                // BACKEND-FIRST: await backend call, then update local state
                try {
                  const confirmedAlloc = await backendService.createAllocation({
                    firmId: user.firmId ?? "firm-1",
                    projectId,
                    userId: resourceId,
                    createdBy: user.id ?? "current-user",
                    allocatedHours: weeklyHours * 4,
                    weeklyCapHours: weeklyHours,
                    role: String(d.assignmentType ?? "Team Member"),
                    notes: "Assigned via Cara AI",
                    startDate: Date.now(),
                  });
                  // Only update local state after backend confirms
                  addAllocation({
                    id: confirmedAlloc.id,
                    firmId: user.firmId ?? "firm-1",
                    projectId,
                    userId: resourceId,
                    allocatedHours: weeklyHours * 4,
                    weeklyCapHours: weeklyHours,
                    role: String(d.assignmentType ?? "Team Member"),
                    notes: "Assigned via Cara AI",
                    startDate: Date.now(),
                    createdBy: user.id ?? "current-user",
                    createdAt: Date.now(),
                    updatedAt: Date.now(),
                  });
                  resultText = `Done! **${resourceName}** is now assigned to **${projectName}** at **${weeklyHours}h/week**. The allocation is live in Resource Planning.`;
                } catch (allocErr) {
                  console.warn("[backend] createAllocation failed:", allocErr);
                  resultText =
                    "⚠️ Could not save the assignment — please try again or add it manually in Resource Planning.";
                }
              } else {
                resultText = `I've noted the assignment for **${resourceName}** on **${projectName}** at **${weeklyHours}h/week**. Please confirm the match in Resource Planning — I couldn't find an exact record for one or both names.`;
              }
              resultActions = [
                { label: "View Resource Planning", href: "/resources" },
                { label: "Check utilisation", href: "/resources" },
                { label: "Model in Scenario Builder", href: "/scenario" },
              ];
            } else if (
              prevTaskContext.taskType === "generic" &&
              prevTaskContext.data?.projectCreation === "true"
            ) {
              // Project creation from walk — create project in store
              const d = prevTaskContext.data as Record<string, unknown>;
              const nameAndClient = String(d.nameAndClient ?? "New Project");
              const contractType = String(
                d.contractType ?? "Time & Materials (T&M)",
              );
              const budget = Number(d.budget ?? 0);
              const timeline = String(d.timeline ?? "");
              const pmName = String(d.pmName ?? "");
              const pmId = d.pmId ? String(d.pmId) : undefined;

              const nameParts = nameAndClient.split(/\s*[-–—]\s*/);
              const projectName = nameParts[0]?.trim() ?? nameAndClient;
              const clientName = nameParts[1]?.trim() ?? "";

              // Parse timeline dates if possible
              const timelineParts = timeline.match(
                /(\d{4}-\d{2}-\d{2}).*?(\d{4}-\d{2}-\d{2})/,
              );
              const startDate =
                timelineParts?.[1] ?? new Date().toISOString().split("T")[0];
              const endDate = timelineParts?.[2] ?? "";

              const newProject = {
                id: `proj-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
                firmId: user.firmId ?? "firm-1",
                name: projectName,
                client: clientName,
                clientName,
                type: "General",
                contractType,
                status: "active" as const,
                budget,
                spent: 0,
                startDate,
                endDate,
                pmId: pmId ?? user.id ?? "current-user",
                pmName: pmName || user.name,
                managerId: pmId ?? user.id ?? "current-user",
                contractHours: 0,
                isArchived: false,
                description: `Created via Cara AI on ${new Date().toLocaleDateString()}`,
                createdAt: Date.now(),
                updatedAt: Date.now(),
              } as unknown as Parameters<typeof addProjectItem>[0];
              addProjectItem(newProject);
              recordUserAction(user.id ?? "current-user", "project");
              resultText = `✅ Project **"${projectName}"** created! It's now active in the Projects list with a $${budget.toLocaleString()} budget${clientName ? ` for **${clientName}**` : ""}. Head to Projects to add team members and start tracking time.`;
              resultActions = [
                { label: "View Projects", href: "/projects" },
                { label: "Assign team members", href: "/resources" },
                { label: "Log time to this project", href: "" },
              ];
            } else {
              // Generic awaitingConfirmation — the task completed.
              // Give context-relevant chips so the user knows what to do next.
              setActiveTaskContextSafe(null);
              const confirmChips = dynamicPrompts.slice(0, 3);
              const safeConfirm = sanitizeCaraResponse(
                "Got it — all done! Here's what you can do next:",
                user.role,
              );
              setMessages((prev) => [
                ...prev,
                {
                  id: `msg-${Date.now()}-cara`,
                  role: "cara",
                  content: safeConfirm,
                  timestamp: Date.now(),
                  actions: confirmChips.map((c) => ({
                    label: c.label,
                    href: "",
                  })),
                },
              ]);
              setIsTyping(false);
              return;
            }

            const safeResult = sanitizeCaraResponse(resultText, user.role);
            setActiveTaskContextSafe(null);
            // Issue 4 fix: always append contextual next-step chips after execution
            const contextChips = buildContextualChips(
              user.role,
              screenLabel,
              projects,
              scenarios,
              expenses,
              allocations,
              employees,
            );
            // Merge: specific action chips first, then contextual chips (deduped by label)
            const mergedActions = [
              ...resultActions,
              ...contextChips.filter(
                (c) => !resultActions.some((r) => r.label === c.label),
              ),
            ].slice(0, 5);
            setMessages((prev) => [
              ...prev,
              {
                id: `msg-${Date.now()}-cara`,
                role: "cara",
                content: safeResult,
                timestamp: Date.now(),
                actions: mergedActions,
              },
            ]);
          } catch {
            setMessages((prev) => [
              ...prev,
              {
                id: `msg-${Date.now()}-err`,
                role: "cara",
                content: "Something went wrong — try again in a moment.",
                timestamp: Date.now(),
                isError: true,
              },
            ]);
          } finally {
            setIsTyping(false);
          }
          return;
        }
        // Case 2: Cara asked an open-ended yes/no question via pendingQuestion
        if (prevTaskContext?.pendingQuestion) {
          const userMsg: ChatMessage = {
            id: `msg-${Date.now()}`,
            role: "user",
            content: trimmed,
            timestamp: Date.now(),
          };
          setMessages((prev) => [...prev, userMsg]);
          setInput("");
          speechInput.clearTranscript();
          setIsTyping(true);

          // ── walk_approvals: canister-first path (mirrors earlyIntent block) ──
          if (prevTaskContext.pendingQuestion === "walk_approvals") {
            try {
              const { ptoRequests: pendingPTOItems, expenses: pendingExp } =
                await backendService.getPendingApprovals(
                  user.id ?? "current-user",
                  user.firmId ?? "firm-1",
                  user.role,
                );
              const approvalItems: Array<{
                id: string;
                type: "expense" | "pto";
                label: string;
                employeeEmail: string;
                employeeName: string;
              }> = [
                ...pendingExp.slice(0, 5).map((e) => ({
                  id: e.id,
                  type: "expense" as const,
                  label: `**${e.employeeName ?? "Team member"}** — Expense $${(e.amount ?? 0).toLocaleString()} for ${e.description ?? "expense"}`,
                  employeeEmail: `${e.employeeId}@firm.com`,
                  employeeName: e.employeeName ?? "Employee",
                })),
                ...pendingPTOItems.slice(0, 3).map((r) => ({
                  id: r.id,
                  type: "pto" as const,
                  label: `**${r.employeeName ?? "Team member"}** — PTO ${r.startDate ?? "?"} to ${r.endDate ?? "?"}`,
                  employeeEmail: `${r.employeeId}@firm.com`,
                  employeeName: r.employeeName ?? "Employee",
                })),
              ];
              if (approvalItems.length === 0) {
                setMessages((prev) => [
                  ...prev,
                  {
                    id: `msg-${Date.now()}-cara`,
                    role: "cara",
                    content:
                      "Your approval queue is empty — nothing waiting right now! 🎉",
                    timestamp: Date.now(),
                    actions: [{ label: "Dashboard", href: "/dashboard" }],
                  },
                ]);
                setActiveTaskContextSafe(null);
              } else {
                const firstItem = approvalItems[0]!;
                const ctx: TaskWalkContext = {
                  taskType: "approval_walk",
                  currentStep: 1,
                  totalSteps: approvalItems.length,
                  data: {
                    approvalItems,
                    currentIndex: 0,
                    approved: 0,
                    declined: 0,
                    skipped: 0,
                  },
                  awaitingConfirmation: false,
                };
                backendService
                  .wioCreate(
                    user.id ?? "current-user",
                    "approval",
                    user.role,
                    user.firmId ?? "firm-1",
                    "1",
                    "approve_or_decline_or_skip",
                    ["approve", "decline", "skip"],
                  )
                  .then((wio) => {
                    if (wio) setActiveWIO(wio);
                  })
                  .catch(() => {});
                backendService
                  .wioSetAwaiting(
                    user.id ?? "current-user",
                    "approve_or_decline_or_skip",
                  )
                  .catch(() => {});
                setActiveTaskContextSafe(ctx);
                setMessages((prev) => [
                  ...prev,
                  {
                    id: `msg-${Date.now()}-cara`,
                    role: "cara",
                    content: `Let's go through them. First up (1 of ${approvalItems.length}):\n\n${firstItem.label}\n\nApprove, decline, or skip?`,
                    timestamp: Date.now(),
                    actions: [
                      { label: "Approve", href: "" },
                      { label: "Decline", href: "" },
                      { label: "Skip for now", href: "" },
                    ],
                    taskContext: ctx,
                  },
                ]);
              }
            } catch {
              setMessages((prev) => [
                ...prev,
                {
                  id: `msg-${Date.now()}-err`,
                  role: "cara",
                  content:
                    "⚠️ Could not load your approval queue right now. Please try again.",
                  timestamp: Date.now(),
                  isError: true,
                },
              ]);
            } finally {
              setIsTyping(false);
            }
            return;
          }
          // ── end walk_approvals canister-first path ──────────────────────────

          const thinkTime = 300 + Math.random() * 400;
          await new Promise((r) => setTimeout(r, thinkTime));
          try {
            const continuationResponse = continuePendingQuestion(
              prevTaskContext.pendingQuestion,
              prevTaskContext.data,
              user.name.split(" ")[0],
              user.role,
              screenLabel,
              projects,
              employees,
              allocations,
              expenses,
              ptoRequests,
              timeEntries,
              scenarios,
              bqeMart,
            );
            const safeText = sanitizeCaraResponse(
              continuationResponse.text,
              user.role,
            );
            if (continuationResponse.taskContext) {
              setActiveTaskContextSafe(
                continuationResponse.taskContext as TaskWalkContext,
              );
            } else {
              setActiveTaskContextSafe(null);
            }
            setMessages((prev) => [
              ...prev,
              {
                id: `msg-${Date.now()}-cara`,
                role: "cara",
                content: safeText,
                timestamp: Date.now(),
                actions: continuationResponse.actions,
                taskContext: continuationResponse.taskContext ?? undefined,
                isTaskStep: !!continuationResponse.taskContext,
              },
            ]);
          } catch {
            setMessages((prev) => [
              ...prev,
              {
                id: `msg-${Date.now()}-err`,
                role: "cara",
                content: "I'm having a moment — try again shortly.",
                timestamp: Date.now(),
                isError: true,
              },
            ]);
          } finally {
            setIsTyping(false);
          }
          return;
        }
        // Case 2.5: approval_walk — execute backend FIRST, show result, then advance or hold.
        // This short-circuits Case 3 so we never show "✅ Approved" before the backend confirms.
        if (
          prevTaskContext?.taskType === "approval_walk" ||
          prevTaskContext?.taskType === "reconcile_approvals"
        ) {
          const d = prevTaskContext.data as {
            approvalItems?: Array<{
              id: string;
              type: "expense" | "pto";
              label: string;
              employeeEmail?: string;
              employeeName?: string;
            }>;
            currentIndex?: number;
            approved?: number;
            declined?: number;
            skipped?: number;
          };
          const items = d.approvalItems ?? [];
          const currentIndex = d.currentIndex ?? 0;
          const approved = d.approved ?? 0;
          const declined = d.declined ?? 0;
          const skipped = d.skipped ?? 0;
          const currentItem = items[currentIndex];

          const isApproveAction =
            /^(approve|yes|ok|okay|good|looks good|go ahead|approve it|do it|approve all)\b/i.test(
              trimmed,
            );
          const isDeclineAction = /^(decline|no|reject|deny|no thanks)\b/i.test(
            trimmed,
          );
          const isSkipAction =
            /^(skip|later|not now|skip for now|move on|next)\b/i.test(trimmed);

          if (
            (isApproveAction || isDeclineAction || isSkipAction) &&
            currentItem
          ) {
            const userMsg: ChatMessage = {
              id: `msg-${Date.now()}`,
              role: "user",
              content: trimmed,
              timestamp: Date.now(),
            };
            setMessages((prev) => [...prev, userMsg]);
            setInput("");
            speechInput.clearTranscript();
            setIsTyping(true);
            await new Promise((r) => setTimeout(r, 300));

            try {
              // ── Backend-first: call canister before showing any success ──
              // Use employeeEmail/Name stored in the item (loaded from canister), not from store (demo data).
              if (!isSkipAction) {
                const empEmail =
                  currentItem.employeeEmail ?? `${currentItem.id}@firm.com`;
                const empName = currentItem.employeeName ?? "Employee";
                if (currentItem.type === "expense") {
                  if (isApproveAction) {
                    await backendService.caraApproveExpense(
                      currentItem.id,
                      user.id ?? "current-user",
                      user.name,
                      null,
                      empEmail,
                      empName,
                      user.role,
                    );
                    updateExpense(currentItem.id, {
                      status: "ManagerApproved",
                    });
                    recordUserAction(user.id ?? "current-user", "expense");
                  } else {
                    await backendService.caraRejectExpense(
                      currentItem.id,
                      user.id ?? "current-user",
                      user.name,
                      null,
                      empEmail,
                      empName,
                      user.role,
                    );
                    updateExpense(currentItem.id, { status: "Draft" });
                  }
                } else {
                  // pto
                  if (isApproveAction) {
                    await backendService.approvePTO(
                      currentItem.id,
                      user.id ?? "current-user",
                      user.name,
                      null,
                      empEmail,
                      empName,
                      user.role,
                    );
                    updatePTO(currentItem.id, {
                      status: "Approved",
                      managerId: user.id ?? "current-user",
                      managerName: user.name,
                    });
                    recordUserAction(user.id ?? "current-user", "pto");
                  } else {
                    await backendService.rejectPTO(
                      currentItem.id,
                      user.id ?? "current-user",
                      user.name,
                      null,
                      empEmail,
                      empName,
                      user.role,
                    );
                    updatePTO(currentItem.id, {
                      status: "Rejected",
                      managerName: user.name,
                    });
                  }
                }
              }

              // ── Backend confirmed (or skip): advance the walk ──
              const actionLabel = isApproveAction
                ? "✅ Approved"
                : isDeclineAction
                  ? "❌ Declined"
                  : "⏭ Skipped";
              const newApproved = approved + (isApproveAction ? 1 : 0);
              const newDeclined = declined + (isDeclineAction ? 1 : 0);
              const newSkipped = skipped + (isSkipAction ? 1 : 0);
              const isLast = currentIndex >= items.length - 1;

              if (isLast) {
                const total = newApproved + newDeclined + newSkipped;
                const newCtx: TaskWalkContext = {
                  taskType: "approval_walk",
                  currentStep: items.length,
                  totalSteps: items.length,
                  data: {
                    ...d,
                    currentIndex: currentIndex + 1,
                    approved: newApproved,
                    declined: newDeclined,
                    skipped: newSkipped,
                  },
                  awaitingConfirmation: false,
                };
                setActiveTaskContextSafe(newCtx);
                // Clear WIO from canister — workflow is complete
                backendService
                  .wioClear(user.id ?? "current-user")
                  .catch(() => {});
                setActiveWIO(null);
                setMessages((prev) => [
                  ...prev,
                  {
                    id: `msg-${Date.now()}-cara`,
                    role: "cara",
                    content: sanitizeCaraResponse(
                      `${actionLabel}! That's all ${total} item${total > 1 ? "s" : ""} reviewed.\n\n✅ Approved: ${newApproved}\n❌ Declined: ${newDeclined}\n⏭ Skipped: ${newSkipped}\n\nAll done — records updated in the backend.`,
                      user.role,
                    ),
                    timestamp: Date.now(),
                    actions: [
                      { label: "View Expenses", href: "/expenses" },
                      { label: "View PTO", href: "/pto" },
                      { label: "What needs attention?", href: "" },
                    ],
                  },
                ]);
              } else {
                const nextIndex = currentIndex + 1;
                const nextItem = items[nextIndex]!;
                const newCtx: TaskWalkContext = {
                  taskType: "approval_walk",
                  currentStep: nextIndex + 1,
                  totalSteps: items.length,
                  data: {
                    ...d,
                    currentIndex: nextIndex,
                    approved: newApproved,
                    declined: newDeclined,
                    skipped: newSkipped,
                  },
                  awaitingConfirmation: false,
                };
                setActiveTaskContextSafe(newCtx);
                setMessages((prev) => [
                  ...prev,
                  {
                    id: `msg-${Date.now()}-cara`,
                    role: "cara",
                    content: sanitizeCaraResponse(
                      `${actionLabel}! Next up (${nextIndex + 1} of ${items.length}):\n\n${nextItem.label}\n\nApprove, decline, or skip?`,
                      user.role,
                    ),
                    timestamp: Date.now(),
                    actions: [
                      { label: "Approve", href: "" },
                      { label: "Decline", href: "" },
                      { label: "Skip for now", href: "" },
                    ],
                    taskContext: newCtx,
                    isTaskStep: true,
                  },
                ]);
              }
            } catch (backendErr) {
              // Backend failed — do NOT advance. Show error on current item, let user retry.
              const errMsg =
                backendErr instanceof Error
                  ? backendErr.message
                  : "backend error";
              console.warn("[approval_walk] backend call failed:", backendErr);
              setMessages((prev) => [
                ...prev,
                {
                  id: `msg-${Date.now()}-err`,
                  role: "cara",
                  content: sanitizeCaraResponse(
                    `⚠️ Could not process — ${errMsg}. Please try again.\n\nStill on: ${currentItem.label}`,
                    user.role,
                  ),
                  timestamp: Date.now(),
                  isError: true,
                  actions: [
                    { label: "Approve", href: "" },
                    { label: "Decline", href: "" },
                    { label: "Skip for now", href: "" },
                  ],
                },
              ]);
            } finally {
              setIsTyping(false);
            }
            return;
          }
        }

        // Case 3: prevTaskContext exists but no awaitingConfirmation/pendingQuestion —
        // pass "yes" into generateResponse WITH prevTaskContext so the conversation flow continues.
        if (prevTaskContext) {
          const userMsg: ChatMessage = {
            id: `msg-${Date.now()}`,
            role: "user",
            content: trimmed,
            timestamp: Date.now(),
          };
          setMessages((prev) => [...prev, userMsg]);
          setInput("");
          speechInput.clearTranscript();
          setIsTyping(true);
          await new Promise((r) => setTimeout(r, 350));
          try {
            const response = generateResponse(
              trimmed,
              user.name.split(" ")[0],
              user.role,
              user.id ?? "current-user",
              screenLabel,
              route,
              projects,
              employees,
              allocations,
              expenses,
              ptoRequests,
              timeEntries,
              scenarios,
              bqeMart,
              prevTaskContext,
            );
            const safeText = sanitizeCaraResponse(response.text, user.role);

            // ── Approval walk backend execution (Case 3 path) ────────────────
            // BACKEND-FIRST: await backend call, only update local state on success.
            if (response.taskContext?.data) {
              const rd = response.taskContext.data;
              if (rd.executeAction && rd.executeItemId && rd.executeItemType) {
                try {
                  if (
                    rd.executeItemType === "expense" &&
                    rd.executeAction === "approve"
                  ) {
                    const expRecord = expenses.find(
                      (e) => e.id === rd.executeItemId,
                    );
                    await backendService.caraApproveExpense(
                      rd.executeItemId as string,
                      user.id ?? "current-user",
                      user.name,
                      null,
                      expRecord
                        ? `${expRecord.employeeId}@firm.com`
                        : `${rd.executeItemId}@firm.com`,
                      expRecord?.employeeName ?? "Employee",
                      user.role,
                    );
                    updateExpense(rd.executeItemId as string, {
                      status: "ManagerApproved",
                    });
                    recordUserAction(user.id ?? "current-user", "expense");
                  } else if (
                    rd.executeItemType === "expense" &&
                    rd.executeAction === "decline"
                  ) {
                    const expRecord = expenses.find(
                      (e) => e.id === rd.executeItemId,
                    );
                    await backendService.caraRejectExpense(
                      rd.executeItemId as string,
                      user.id ?? "current-user",
                      user.name,
                      null,
                      expRecord
                        ? `${expRecord.employeeId}@firm.com`
                        : `${rd.executeItemId}@firm.com`,
                      expRecord?.employeeName ?? "Employee",
                      user.role,
                    );
                    updateExpense(rd.executeItemId as string, {
                      status: "Draft",
                    });
                  } else if (
                    rd.executeItemType === "pto" &&
                    rd.executeAction === "approve"
                  ) {
                    const ptoRequest = ptoRequests.find(
                      (r) => r.id === rd.executeItemId,
                    );
                    if (ptoRequest) {
                      await backendService.approvePTO(
                        rd.executeItemId as string,
                        user.id ?? "current-user",
                        user.name,
                        null,
                        `${ptoRequest.employeeId}@firm.com`,
                        ptoRequest.employeeName ?? "Employee",
                        user.role,
                      );
                      updatePTO(rd.executeItemId as string, {
                        status: "Approved",
                        managerName: user.name,
                        managerId: user.id ?? "current-user",
                      });
                      recordUserAction(user.id ?? "current-user", "pto");
                    }
                  } else if (
                    rd.executeItemType === "pto" &&
                    rd.executeAction === "decline"
                  ) {
                    const ptoRequest = ptoRequests.find(
                      (r) => r.id === rd.executeItemId,
                    );
                    await backendService.rejectPTO(
                      rd.executeItemId as string,
                      user.id ?? "current-user",
                      user.name,
                      null,
                      ptoRequest
                        ? `${ptoRequest.employeeId}@firm.com`
                        : `${rd.executeItemId}@firm.com`,
                      ptoRequest?.employeeName ?? "Employee",
                      user.role,
                    );
                    updatePTO(rd.executeItemId as string, {
                      status: "Rejected",
                      managerName: user.name,
                    });
                  }
                } catch (backendErr) {
                  console.warn(
                    "[backend] approval walk action failed:",
                    backendErr,
                  );
                  response.text +=
                    "\n\n⚠️ Note: the backend call failed — the change may not have persisted. Please verify in the list.";
                }
              }
            }

            if (response.taskContext) {
              setActiveTaskContextSafe(response.taskContext as TaskWalkContext);
            } else {
              setActiveTaskContextSafe(null);
            }
            setMessages((prev) => [
              ...prev,
              {
                id: `msg-${Date.now()}-cara`,
                role: "cara",
                content: safeText,
                timestamp: Date.now(),
                actions: response.actions,
                taskContext: response.taskContext as
                  | TaskWalkContext
                  | undefined,
                isTaskStep: !!response.taskContext,
                approvalPayload: response.approvalPayload,
              },
            ]);
          } catch {
            setMessages((prev) => [
              ...prev,
              {
                id: `msg-${Date.now()}-err`,
                role: "cara",
                content: "Something went wrong — try again in a moment.",
                timestamp: Date.now(),
                isError: true,
              },
            ]);
          } finally {
            setIsTyping(false);
          }
          return;
        }
        // Case 4: Nothing pending at all — give contextual, role-aware help
        {
          const userMsg: ChatMessage = {
            id: `msg-${Date.now()}`,
            role: "user",
            content: trimmed,
            timestamp: Date.now(),
          };
          const chips = buildContextualChips(
            user.role,
            screenLabel,
            projects,
            scenarios,
            expenses,
            allocations,
            employees,
          );
          const caraMsg: ChatMessage = {
            id: `msg-${Date.now()}-cara`,
            role: "cara",
            content:
              "I'm ready to help — what would you like to do? Tap one of the options below or tell me what you need.",
            timestamp: Date.now(),
            actions: chips,
          };
          setMessages((prev) => [...prev, userMsg, caraMsg]);
          setInput("");
          speechInput.clearTranscript();
          return;
        }
      }

      // Bug 1 fix: use activeTaskContext (React state) as the primary source
      // for prevTaskContext passed to generateResponse. Fall back to message history.
      const lastCaraMsg = [...messages]
        .reverse()
        .find((m) => m.role === "cara" && m.taskContext);
      const taskContextForGenerate =
        activeTaskContext ?? lastCaraMsg?.taskContext;

      const intent = detectSkillIntent(trimmed);
      // Phase C: walk_scenario now uses the TaskWalk panel for the guided 5-step conversational spine.
      // All other walk intents also use the TaskWalk panel.
      if (
        effectiveCaraContext &&
        [
          "walk_time_entry",
          "walk_expense",
          "walk_scenario",
          "walk_planner",
          "walk_resource",
          "walk_project",
          "walk_pto",
        ].includes(intent ?? "")
      ) {
        let walk: TaskWalk | null = null;
        if (intent === "walk_time_entry")
          walk = walkTimeEntryFlow(effectiveCaraContext);
        else if (intent === "walk_expense")
          walk = walkExpenseFlow(effectiveCaraContext);
        else if (intent === "walk_scenario")
          walk = walkScenarioCreationFlow(effectiveCaraContext);
        else if (intent === "walk_planner")
          walk = walkPlannerFlow(effectiveCaraContext);
        else if (intent === "walk_resource")
          walk = walkResourceAssignmentFlow(effectiveCaraContext);
        else if (intent === "walk_project")
          walk = walkProjectCreationFlow(effectiveCaraContext);
        else if (intent === "walk_pto")
          walk = walkPTOFlowForContext(effectiveCaraContext);

        if (walk) {
          const userMsg: ChatMessage = {
            id: `msg-${Date.now()}`,
            role: "user",
            content: trimmed,
            timestamp: Date.now(),
          };
          const introText = walk.id.startsWith("walk-sc")
            ? "No experience needed — I'll walk you through it step by step. Use the panel below to pick your answers, and I'll build the scenario and explain the results in plain language."
            : `Sure, let me walk you through **${walk.title}** step by step. Use the panel below to answer each question — I'll guide you all the way through.`;
          const caraMsg: ChatMessage = {
            id: `msg-${Date.now()}-cara`,
            role: "cara",
            content: introText,
            timestamp: Date.now(),
          };
          setMessages((prev) => [...prev, userMsg, caraMsg]);
          setActiveWalk({ walk, answers: {} });
          setActiveSequence({
            id: walk.id,
            title: walk.title,
            approvalKey: walk.id,
            canCancel: true,
          });
          setInput("");
          speechInput.clearTranscript();
          return;
        }
      }

      const userMsg: ChatMessage = {
        id: `msg-${Date.now()}`,
        role: "user",
        content: trimmed,
        timestamp: Date.now(),
      };

      setMessages((prev) => [...prev, userMsg]);
      setInput("");
      speechInput.clearTranscript();
      setIsTyping(true);

      const thinkTime = 300 + Math.random() * 500;
      await new Promise((r) => setTimeout(r, thinkTime));

      try {
        const response = generateResponse(
          trimmed,
          user.name.split(" ")[0],
          user.role,
          user.id ?? "current-user",
          screenLabel,
          route,
          projects,
          employees,
          allocations,
          expenses,
          ptoRequests,
          timeEntries,
          scenarios,
          bqeMart,
          taskContextForGenerate,
        );

        // Phase D: sanitize response before displaying
        const safeText = sanitizeCaraResponse(response.text, user.role);

        // ── Phase 3: Execute store writes from reconciliation flows ──────────
        // When the reconciliation state machine produces saveEntries/doSubmit signals,
        // execute the actual store mutations here (after human confirmed).
        if (response.taskContext?.data) {
          const rd = response.taskContext.data;

          // Approval walk: execute approve/decline for the just-processed item
          // BACKEND-FIRST: await backend call, only update local state on success.
          if (rd.executeAction && rd.executeItemId && rd.executeItemType) {
            try {
              if (
                rd.executeItemType === "expense" &&
                rd.executeAction === "approve"
              ) {
                const expRecord = expenses.find(
                  (e) => e.id === rd.executeItemId,
                );
                await backendService.approveExpense(
                  rd.executeItemId as string,
                  user.id ?? "current-user",
                  user.name,
                  null,
                  expRecord
                    ? `${expRecord.employeeId}@firm.com`
                    : `${rd.executeItemId}@firm.com`,
                  expRecord?.employeeName ?? "Employee",
                  user.role,
                );
                updateExpense(rd.executeItemId as string, {
                  status: "ManagerApproved",
                });
                recordUserAction(user.id ?? "current-user", "expense");
              } else if (
                rd.executeItemType === "expense" &&
                rd.executeAction === "decline"
              ) {
                const expRecord = expenses.find(
                  (e) => e.id === rd.executeItemId,
                );
                await backendService.rejectExpense(
                  rd.executeItemId as string,
                  user.id ?? "current-user",
                  user.name,
                  null,
                  expRecord
                    ? `${expRecord.employeeId}@firm.com`
                    : `${rd.executeItemId}@firm.com`,
                  expRecord?.employeeName ?? "Employee",
                  user.role,
                );
                updateExpense(rd.executeItemId as string, { status: "Draft" });
              } else if (
                rd.executeItemType === "pto" &&
                rd.executeAction === "approve"
              ) {
                const ptoRequest = ptoRequests.find(
                  (r) => r.id === rd.executeItemId,
                );
                if (ptoRequest) {
                  await backendService.approvePTO(
                    rd.executeItemId as string,
                    user.id ?? "current-user",
                    user.name,
                    null,
                    `${ptoRequest.employeeId}@firm.com`,
                    ptoRequest.employeeName ?? "Employee",
                    user.role,
                  );
                  updatePTO(rd.executeItemId as string, {
                    status: "Approved",
                    managerName: user.name,
                    managerId: user.id ?? "current-user",
                  });
                  recordUserAction(user.id ?? "current-user", "pto");
                }
              } else if (
                rd.executeItemType === "pto" &&
                rd.executeAction === "decline"
              ) {
                const ptoRequest = ptoRequests.find(
                  (r) => r.id === rd.executeItemId,
                );
                await backendService.rejectPTO(
                  rd.executeItemId as string,
                  user.id ?? "current-user",
                  user.name,
                  null,
                  ptoRequest
                    ? `${ptoRequest.employeeId}@firm.com`
                    : `${rd.executeItemId}@firm.com`,
                  ptoRequest?.employeeName ?? "Employee",
                  user.role,
                );
                updatePTO(rd.executeItemId as string, {
                  status: "Rejected",
                  managerName: user.name,
                });
              }
            } catch (backendErr) {
              console.warn("[backend] approval execution failed:", backendErr);
            }
          }

          // Multi-day time entry save
          if (rd.reconcileSave === "true" && rd.saveEntries) {
            try {
              const entriesToSave = JSON.parse(
                rd.saveEntries as string,
              ) as Array<{
                date: string;
                projectName: string;
                hours: number;
                billable: boolean;
              }>;
              for (const entry of entriesToSave) {
                const proj = projects.find((p) =>
                  p.name
                    .toLowerCase()
                    .includes(entry.projectName.toLowerCase()),
                );
                addTimeEntry({
                  id: `te-${Date.now()}-${Math.random().toString(36).slice(2)}`,
                  userId: user.id ?? "current-user",
                  userName: user.name,
                  projectId: proj?.id ?? "",
                  projectName: entry.projectName,
                  date: entry.date,
                  hours: entry.hours,
                  billableHours: entry.billable ? entry.hours : 0,
                  status: "draft",
                  activity: "General",
                  notes: "Logged via Cara AI reconciliation",
                  firmId: "demo-firm",
                });
                // Phase 4: record this action for pattern tracking
                recordUserAction(
                  user.id ?? "current-user",
                  "time_entry",
                  proj?.id,
                );
              }
            } catch {
              /* JSON parse error — skip */
            }
          }

          // Single expense submit
          if (rd.doSubmit === "true" && rd.submitId) {
            try {
              updateExpense(rd.submitId as string, { status: "Submitted" });
              // Phase 4: record expense action for pattern tracking
              recordUserAction(user.id ?? "current-user", "expense");
            } catch {
              /* not critical */
            }
          }

          // Bulk expense submit
          if (rd.doSubmit === "true" && rd.submitAllIds) {
            try {
              const ids = JSON.parse(rd.submitAllIds as string) as string[];
              for (const id of ids) {
                updateExpense(id, { status: "Submitted" });
              }
              // Phase 4: record expense action for pattern tracking
              recordUserAction(user.id ?? "current-user", "expense");
            } catch {
              /* not critical */
            }
          }
        }

        // Bug 1 fix: persist taskContext to React state so affirmatives work
        // in subsequent messages without needing to extract from message history.
        // Clear it when the task is done (no taskContext in response) or when
        // awaitingConfirmation has been resolved.
        if (response.taskContext) {
          setActiveTaskContextSafe(response.taskContext as TaskWalkContext);
        } else {
          // Response has no taskContext — task complete or switched topics
          setActiveTaskContextSafe(null);
        }

        const approvalKey = response.approvalPayload
          ? `approval-${Date.now()}`
          : undefined;

        if (response.approvalPayload && approvalKey) {
          setActiveSequence({
            id: approvalKey,
            title: response.approvalPayload.title,
            approvalKey,
            canCancel: true,
          });
        }

        setMessages((prev) => [
          ...prev,
          {
            id: `msg-${Date.now()}-cara`,
            role: "cara",
            content: safeText,
            timestamp: Date.now(),
            actions: response.actions,
            taskContext: response.taskContext as TaskWalkContext | undefined,
            isTaskStep: !!response.taskContext,
            approvalPayload: response.approvalPayload,
            approvalKey,
          },
        ]);
      } catch {
        setMessages((prev) => [
          ...prev,
          {
            id: `msg-${Date.now()}-err`,
            role: "cara",
            content:
              "I'm having a moment — something went wrong on my end. Try asking again shortly.",
            timestamp: Date.now(),
            isError: true,
          },
        ]);
      } finally {
        setIsTyping(false);
      }
    },
    [
      user,
      messages,
      screenLabel,
      route,
      projects,
      employees,
      allocations,
      expenses,
      ptoRequests,
      timeEntries,
      scenarios,
      bqeMart,
      caraContext,
      activeWalk,
      activeSequence,
      activeTaskContext,
      activeWIO,
      speechInput,
      addTimeEntry,
      addExpense,
      addScenario,
      addPTORequest,
      addAllocation,
      addProjectItem,
      updateExpense,
      updatePTO,
      updateProject,
      dynamicPrompts,
      backendService,
      setActiveTaskContextSafe,
    ],
  );

  const handleSubmit = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      sendMessage(input);
    },
    [input, sendMessage],
  );

  const handlePromptClick = useCallback(
    (label: string) => {
      sendMessage(label);
      setPromptsOpen(false);
    },
    [sendMessage],
  );

  const handleClear = useCallback(() => {
    setMessages([]);
    setActiveWalk(null);
    setActiveSequence(null);
    setProactiveShown(false);
    stopSpeaking();
    setIsSpeaking(false);
    localStorage.removeItem(STORAGE_KEY);
    inputRef.current?.focus();
  }, []);

  const handleRetry = useCallback(() => {
    const lastUser = [...messages].reverse().find((m) => m.role === "user");
    if (lastUser) {
      setMessages((prev) => prev.filter((m) => !m.isError));
      sendMessage(lastUser.content);
    }
  }, [messages, sendMessage]);

  // Keep ref in sync for event listener
  useEffect(() => {
    sendMessageRef.current = sendMessage;
  }, [sendMessage]);

  // Register skill-prompt event listener
  useEffect(() => {
    function handleSkillPrompt(e: Event) {
      const { question } = (e as CustomEvent<{ question: string }>).detail;
      if (question) {
        sendMessageRef.current(question);
        setPromptsOpen(false);
      }
    }
    window.addEventListener("cara:skill-prompt", handleSkillPrompt);
    return () =>
      window.removeEventListener("cara:skill-prompt", handleSkillPrompt);
  }, []);

  // Register cara:set-task-context event listener (fired by CaraLoginBriefing)
  // This pre-populates activeTaskContext so "yes" responses fire the right action
  useEffect(() => {
    function handleSetTaskContext(e: Event) {
      const { taskContext } = (
        e as CustomEvent<{ taskContext: TaskWalkContext }>
      ).detail;
      if (taskContext) {
        setActiveTaskContextSafe(taskContext);
      }
    }
    window.addEventListener("cara:set-task-context", handleSetTaskContext);
    return () =>
      window.removeEventListener("cara:set-task-context", handleSetTaskContext);
  }, [setActiveTaskContextSafe]);

  if (!user) return null;

  const firstName = user.name.split(" ")[0];
  // Use canister-fetched count when available; fall back to local store
  const realApprovalCount =
    canisterApprovalCount ??
    firmSnapshot.pendingExpenses + firmSnapshot.pendingPTO;
  const pendingCount = realApprovalCount + firmSnapshot.unsubmittedHours;
  const contextBadge = `${user.role.replace("_", " ")} · ${screenLabel}${pendingCount > 0 ? ` · ${pendingCount} pending` : ""}`;

  const hasAlerts = topAlerts.some(
    (a) => a.severity === "critical" || a.severity === "warning",
  );

  // Show voice unavailable banner once (only on first STT attempt, or if TTS not available)
  const showVoiceBanner =
    !voiceBannerDismissed && !speechInput.isAvailable && !TTS_AVAILABLE;

  return (
    <motion.aside
      key="cara-ai-panel"
      initial={{ x: "100%" }}
      animate={{ x: 0 }}
      exit={{ x: "100%" }}
      transition={{ type: "spring", damping: 28, stiffness: 280 }}
      className="fixed top-0 right-0 z-40 flex flex-col w-full sm:w-[360px] max-w-full shadow-2xl"
      style={{
        // On mobile, stop above the bottom tab bar (56px) so input is reachable.
        bottom: isMobile ? "calc(56px + env(safe-area-inset-bottom))" : "0px",
        background: "#fafcff",
        borderLeft: "1.5px solid rgba(16,185,129,0.18)",
        colorScheme: "light",
      }}
      aria-label="Cara AI assistant panel"
      data-ocid="cara-ai.panel"
    >
      {/* ── Header ─────────────────────────────────────────────────────── */}
      <div
        className="shrink-0 border-b px-4 py-3"
        style={{
          borderColor: "rgba(16,185,129,0.2)",
          background: "#ffffff",
        }}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className="relative flex items-center justify-center size-7 rounded-lg shrink-0"
              style={{ background: "rgba(16,185,129,0.15)" }}
            >
              <Sparkles className="size-3.5 text-accent" />
              {hasAlerts && (
                <span className="absolute -top-0.5 -right-0.5 size-2 bg-destructive rounded-full" />
              )}
            </div>
            <div className="min-w-0">
              <p
                className="text-sm font-semibold font-display leading-none"
                style={{ color: "#111827" }}
              >
                Cara AI
              </p>
              <p
                className="text-[10px] mt-0.5 truncate"
                style={{ color: "#6b7280" }}
              >
                {contextBadge}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            {/* Voice output toggle */}
            {TTS_AVAILABLE && (
              <button
                type="button"
                onClick={toggleVoice}
                aria-label={voiceEnabled ? "Turn off voice" : "Turn on voice"}
                data-ocid="cara-ai.voice_toggle"
                title={
                  voiceEnabled
                    ? "Auto-speak ON — click to turn off"
                    : "Auto-speak OFF — click to enable"
                }
                className="flex items-center justify-center size-7 rounded-lg transition-colors"
                style={{
                  color: voiceEnabled ? "oklch(0.42 0.18 162)" : "#9ca3af",
                  background: voiceEnabled
                    ? "rgba(16,185,129,0.12)"
                    : "transparent",
                }}
              >
                {voiceEnabled ? (
                  <Volume2 className="size-3.5" />
                ) : (
                  <VolumeX className="size-3.5" />
                )}
              </button>
            )}
            {/* Stop speaking button — appears while TTS is active */}
            {isSpeaking && (
              <button
                type="button"
                onClick={handleStopSpeaking}
                aria-label="Stop speaking"
                data-ocid="cara-ai.stop_speaking_button"
                className="flex items-center gap-1 text-[10px] font-semibold px-2 py-1 rounded-md animate-pulse"
                style={{
                  background: "rgba(16,185,129,0.12)",
                  color: "oklch(0.42 0.18 162)",
                  border: "1px solid rgba(16,185,129,0.25)",
                }}
              >
                <VolumeX className="size-3" />
                Stop
              </button>
            )}
            <button
              type="button"
              onClick={onSwitchToSimple}
              data-ocid="cara-ai.switch_to_simple_button"
              className="text-[10px] font-medium px-2 py-1 rounded-md transition-colors"
              style={{
                color: "#9ca3af",
                border: "1px solid rgba(0,0,0,0.1)",
                background: "rgba(0,0,0,0.04)",
              }}
            >
              ← Simple
            </button>
            <button
              type="button"
              onClick={onSwitchToSimple}
              aria-label="Close Cara AI panel"
              data-ocid="cara-ai.close_button"
              className="flex items-center justify-center size-7 rounded-lg transition-colors"
              style={{ color: "#9ca3af" }}
            >
              <X className="size-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* ── Voice unavailability banner (shown once) ──────────────────────── */}
      <AnimatePresence>
        {showVoiceBanner && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="shrink-0 px-4 py-2.5 flex items-start justify-between gap-2"
            style={{
              background: "rgba(254,249,195,0.8)",
              borderBottom: "1px solid rgba(245,158,11,0.2)",
            }}
            data-ocid="cara-ai.voice_unavailable_banner"
          >
            <p
              className="text-[10px] leading-snug flex-1"
              style={{ color: "#92400e" }}
            >
              🎤 Voice input isn't available in this browser — try Chrome for
              the full experience.
            </p>
            <button
              type="button"
              onClick={dismissVoiceBanner}
              aria-label="Dismiss voice banner"
              data-ocid="cara-ai.voice_banner_dismiss"
              className="transition-colors mt-0.5"
              style={{ color: "#9ca3af" }}
            >
              <X className="size-3" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── Active sequence cancel banner (Phase C) ───────────────────────── */}
      <AnimatePresence>
        {activeSequence && (
          <SequenceCancelBanner
            sequence={activeSequence}
            onCancel={handleSequenceCancel}
          />
        )}
      </AnimatePresence>

      {/* ── Conversation area ─────────────────────────────────────────────── */}
      <div
        className="flex-1 overflow-y-auto px-4 py-4 min-h-0"
        style={{
          background: "#f7f9fc",
          display: "flex",
          flexDirection: "column",
          gap: "12px",
        }}
        data-ocid="cara-ai.conversation_area"
      >
        {messages.length === 0 ? (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35 }}
            className="flex flex-col items-center justify-center flex-1 text-center py-8 space-y-4"
          >
            <div
              className="flex items-center justify-center size-14 rounded-2xl border"
              style={{
                background: "rgba(240,253,244,0.9)",
                borderColor: "rgba(16,185,129,0.2)",
              }}
            >
              <Brain className="size-7 text-accent" />
            </div>
            <div className="space-y-1.5 max-w-[240px]">
              <p className="text-sm font-semibold" style={{ color: "#111827" }}>
                Hi {firstName}! I'm Cara.
              </p>
              <p
                className="text-xs leading-relaxed"
                style={{ color: "#6b7280" }}
              >
                Ask me anything about your firm — I know your live data. Or tell
                me what to do: "post 2 hours to Project X for today."
              </p>
            </div>
            {firmSnapshot.status !== "healthy" && (
              <motion.div
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: 0.2 }}
                className="w-full max-w-[260px] rounded-xl p-3 text-left"
                style={{
                  background: "rgba(255,255,255,0.96)",
                  border: "1.5px solid rgba(16,185,129,0.2)",
                  boxShadow: "0 2px 8px rgba(0,0,0,0.06)",
                }}
              >
                <p
                  className="text-[10px] font-bold uppercase tracking-wider mb-1.5"
                  style={{ color: "#9ca3af" }}
                >
                  Right now
                </p>
                {topAlerts.slice(0, 2).map((alert) => (
                  <p
                    key={alert.id}
                    className="text-[11px] leading-snug mb-1"
                    style={{ color: "#374151" }}
                  >
                    {alert.severity === "critical" ? "🔴" : "⚠️"} {alert.message}
                  </p>
                ))}
              </motion.div>
            )}
            <div className="flex flex-wrap justify-center gap-1.5 max-w-[260px]">
              {[
                "What needs attention?",
                "How's the firm?",
                "Guide me through this screen",
              ].map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => sendMessage(s)}
                  className="text-[10px] font-medium px-2.5 py-1 rounded-full transition-colors"
                  style={{
                    background: "rgba(255,255,255,0.9)",
                    border: "1.5px solid rgba(16,185,129,0.25)",
                    color: "#374151",
                  }}
                >
                  {s}
                </button>
              ))}
            </div>
          </motion.div>
        ) : (
          <>
            {messages.map((msg) => (
              <MessageBubble
                key={msg.id}
                message={msg}
                onApprove={handleApprovalConfirm}
                onReject={handleApprovalCancel}
                onSpeak={handleSpeakMessage}
                onSendMessage={sendMessage}
                onClose={onSwitchToSimple}
                voiceEnabled={voiceEnabled}
                ttsAvailable={TTS_AVAILABLE}
              />
            ))}
            <AnimatePresence>{isTyping && <TypingIndicator />}</AnimatePresence>
            {messages[messages.length - 1]?.isError && !isTyping && (
              <div className="flex justify-center">
                <button
                  type="button"
                  onClick={handleRetry}
                  data-ocid="cara-ai.retry_button"
                  className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground px-3 py-1.5 rounded-full border border-border hover:bg-muted/50 transition-colors"
                >
                  <RefreshCw className="size-3" />
                  Try again
                </button>
              </div>
            )}
          </>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* ── Task walk panel (shows when a guided walk is active) ──────────── */}
      <AnimatePresence>
        {activeWalk && (
          <TaskWalkPanel
            activeWalk={activeWalk}
            onAnswer={handleWalkAnswer}
            onCancel={handleWalkCancel}
          />
        )}
      </AnimatePresence>

      {/* ── Quick prompts tray ────────────────────────────────────────────── */}
      {!activeWalk && (
        <div
          className="shrink-0"
          style={{
            borderTop: "1px solid rgba(16,185,129,0.15)",
            background: "#ffffff",
          }}
        >
          <button
            type="button"
            onClick={() => setPromptsOpen((v) => !v)}
            data-ocid="cara-ai.prompts_toggle"
            aria-expanded={promptsOpen}
            className="w-full flex items-center justify-between px-4 py-2 transition-colors"
            style={{ background: "transparent" }}
          >
            <div className="flex items-center gap-1.5">
              <Lightbulb className="size-3 text-accent" />
              <span
                className="text-[10px] font-semibold uppercase tracking-wider"
                style={{ color: "#6b7280" }}
              >
                Suggested questions
              </span>
              <span
                className="text-[10px] rounded px-1 font-mono"
                style={{ color: "#9ca3af", background: "rgba(0,0,0,0.05)" }}
              >
                {dynamicPrompts.length}
              </span>
            </div>
            {promptsOpen ? (
              <ChevronDown className="size-3" style={{ color: "#9ca3af" }} />
            ) : (
              <ChevronUp className="size-3" style={{ color: "#9ca3af" }} />
            )}
          </button>

          <AnimatePresence>
            {promptsOpen && (
              <motion.div
                key="prompts-tray"
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: "auto", opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.18, ease: [0.4, 0, 0.2, 1] }}
                className="overflow-hidden"
              >
                <div className="px-3 pb-2 flex flex-wrap gap-1.5">
                  {dynamicPrompts.map((p, idx) => (
                    <motion.button
                      key={p.id}
                      type="button"
                      initial={{ opacity: 0, scale: 0.9 }}
                      animate={{ opacity: 1, scale: 1 }}
                      transition={{ delay: idx * 0.04, duration: 0.15 }}
                      onClick={() => handlePromptClick(p.label)}
                      data-ocid={`cara-ai.prompt_chip.${p.id}`}
                      className="inline-flex items-center gap-1 text-[11px] px-2.5 py-1.5 rounded-full transition-all duration-150"
                      style={{
                        background: "rgba(255,255,255,0.9)",
                        border: "1.5px solid rgba(16,185,129,0.25)",
                        color: "#374151",
                        boxShadow: "0 1px 3px rgba(0,0,0,0.06)",
                      }}
                      onMouseEnter={(e) => {
                        const el = e.currentTarget as HTMLButtonElement;
                        el.style.background = "rgba(240,253,244,1)";
                        el.style.borderColor = "rgba(16,185,129,0.5)";
                        el.style.color = "oklch(0.45 0.2 162)";
                      }}
                      onMouseLeave={(e) => {
                        const el = e.currentTarget as HTMLButtonElement;
                        el.style.background = "rgba(255,255,255,0.9)";
                        el.style.borderColor = "rgba(16,185,129,0.25)";
                        el.style.color = "#374151";
                      }}
                    >
                      <span style={{ color: "oklch(0.52 0.2 162)" }}>
                        {resolveIcon(p.iconName)}
                      </span>
                      {p.label}
                    </motion.button>
                  ))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}

      {/* ── Input area ────────────────────────────────────────────────────── */}
      <div
        className="shrink-0 px-3 py-3"
        style={{
          borderTop: "1.5px solid rgba(16,185,129,0.2)",
          background: "#ffffff",
          paddingBottom:
            "max(0.75rem, calc(env(safe-area-inset-bottom) + 0.75rem))",
        }}
        data-ocid="cara-ai.input_area"
      >
        <form onSubmit={handleSubmit} className="flex items-center gap-1.5">
          {/* Voice input button — hidden if STT unavailable */}
          {speechInput.isAvailable && (
            <button
              type="button"
              onClick={
                speechInput.isListening
                  ? speechInput.stopListening
                  : speechInput.startListening
              }
              aria-label={
                speechInput.isListening ? "Stop listening" : "Start voice input"
              }
              data-ocid="cara-ai.mic_button"
              className={[
                "flex items-center justify-center size-8 rounded-xl shrink-0 transition-all",
                speechInput.isListening ? "animate-pulse" : "",
              ].join(" ")}
              style={{
                background: speechInput.isListening
                  ? "oklch(0.52 0.2 162)"
                  : "rgba(255,255,255,0.9)",
                color: speechInput.isListening ? "#fff" : "#9ca3af",
                border: "1.5px solid rgba(16,185,129,0.3)",
                boxShadow: speechInput.isListening
                  ? "0 0 0 4px rgba(16,185,129,0.2)"
                  : "0 1px 3px rgba(0,0,0,0.08)",
              }}
            >
              {speechInput.isListening ? (
                <MicOff className="size-3.5" />
              ) : (
                <Mic className="size-3.5" />
              )}
            </button>
          )}
          <input
            ref={inputRef}
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={
              speechInput.isListening
                ? "Listening…"
                : activeSequence
                  ? 'Type "cancel" to stop, or continue…'
                  : 'Ask anything — or say "post 2 hours to…"'
            }
            disabled={isTyping}
            aria-label="Message to Cara AI"
            data-ocid="cara-ai.input"
            className="flex-1 min-w-0 text-sm px-3 py-2 min-h-[48px] rounded-xl transition-all disabled:opacity-50"
            style={{
              background: "rgba(255,255,255,0.98)",
              border: "1.5px solid rgba(16,185,129,0.35)",
              color: "#111827",
              outline: "none",
              boxShadow: "0 1px 4px rgba(0,0,0,0.06)",
            }}
            onFocus={(e) => {
              e.currentTarget.style.borderColor = "oklch(0.52 0.2 162)";
              e.currentTarget.style.boxShadow =
                "0 0 0 3px rgba(16,185,129,0.15), 0 1px 4px rgba(0,0,0,0.06)";
            }}
            onBlur={(e) => {
              e.currentTarget.style.borderColor = "rgba(16,185,129,0.35)";
              e.currentTarget.style.boxShadow = "0 1px 4px rgba(0,0,0,0.06)";
            }}
          />
          <button
            type="submit"
            disabled={!input.trim() || isTyping}
            aria-label="Send message"
            data-ocid="cara-ai.send_button"
            className="flex items-center justify-center size-8 rounded-xl active:scale-95 transition-all disabled:opacity-40 disabled:cursor-not-allowed shrink-0"
            style={{
              background:
                input.trim() && !isTyping
                  ? "oklch(0.52 0.2 162)"
                  : "rgba(0,0,0,0.08)",
              color: "#fff",
            }}
          >
            {isTyping ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <Send className="size-3.5" />
            )}
          </button>
        </form>

        <div className="flex items-center justify-between mt-1.5 px-1">
          {messages.length > 0 ? (
            <button
              type="button"
              onClick={handleClear}
              data-ocid="cara-ai.clear_button"
              className="flex items-center gap-1 text-[10px] transition-colors"
              style={{ color: "#d1d5db" }}
            >
              <RotateCcw className="size-2.5" />
              Clear conversation
            </button>
          ) : (
            <span />
          )}
          <span
            className="text-[9px] flex items-center gap-1"
            style={{ color: "#d1d5db" }}
          >
            <ShieldCheck className="size-2.5" />
            Human-gated · local · no external calls
          </span>
        </div>
      </div>
    </motion.aside>
  );
}
