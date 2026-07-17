/**
 * TeamCollabPage — Microsoft Teams-quality Team Collaboration Space
 * Light theme redesign: warm gray sidebar, white content, Teams purple accents
 * All functionality preserved: threading, reactions, @mentions, pinned messages
 */

import { useAuth } from "@/contexts/AuthContext";
import { useCollabStore } from "@/store/appStore";
import { useNavigate } from "@tanstack/react-router";
import {
  AlertCircle,
  CheckSquare,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  File,
  FileText,
  Hash,
  Image as ImageIcon,
  Lock,
  Menu,
  MessageSquare,
  Paperclip,
  Pin,
  Plus,
  Save,
  Search,
  Send,
  Settings,
  Smile,
  Trash2,
  Upload,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

// ── Re-export types for appStore consumption ──────────────────────────────────

export interface CollabChannel {
  id: string;
  name: string;
  description: string;
  section: "general" | "teams" | "projects" | "dm";
  memberCount: number;
  unread: number;
  locked?: boolean;
  dmWith?: string;
  dmAvatar?: string;
}

export interface CollabMessage {
  id: string;
  channelId: string;
  authorId: string;
  authorName: string;
  authorAvatar: string;
  content: string;
  timestamp: number;
  reactions: { emoji: string; count: number; userReacted: boolean }[];
  replies: number;
  pinned: boolean;
  edited?: boolean;
  threadId?: string;
  parentId?: string;
}

export interface CollabFile {
  id: string;
  channelId: string;
  name: string;
  type: "pdf" | "docx" | "png" | "xlsx" | "other";
  size: string;
  uploadedBy: string;
  uploadedAt: number;
}

export interface CollabTask {
  id: string;
  channelId: string;
  title: string;
  assignee: string;
  dueDate: string;
  status: "todo" | "in_progress" | "done";
  priority: "high" | "medium" | "low";
  completed: boolean;
}

export interface CollabNote {
  id: string;
  channelId: string;
  title: string;
  body: string;
  createdAt: number;
}

export interface CollabDecision {
  id: string;
  channelId: string;
  title: string;
  madeBy: string;
  date: string;
  rationale: string;
  status: "final" | "pending" | "revisit";
}

export interface CollabChecklist {
  id: string;
  channelId: string;
  text: string;
  checked: boolean;
}

export interface CollabPinnedItem {
  id: string;
  channelId: string;
  messageId: string;
  content: string;
  authorName: string;
  pinnedAt: number;
}

// ── Role helpers ──────────────────────────────────────────────────────────────

type UserRole =
  | "admin"
  | "principal"
  | "project_manager"
  | "staff"
  | "finance"
  | "hr";

function isManagerRole(role: UserRole | undefined): boolean {
  return role === "admin" || role === "principal" || role === "project_manager";
}

// ── Demo members ──────────────────────────────────────────────────────────────

const DEMO_MEMBERS = [
  { name: "Sarah Chen", role: "Principal", status: "online" as const },
  { name: "Marcus Rivera", role: "Project Manager", status: "online" as const },
  { name: "Aisha Patel", role: "Staff", status: "away" as const },
  { name: "Jordan Kim", role: "Finance", status: "online" as const },
  { name: "Elena Torres", role: "Staff", status: "offline" as const },
  { name: "David Wu", role: "HR", status: "offline" as const },
];

const COMMON_EMOJIS = [
  "👍",
  "❤️",
  "😂",
  "🎉",
  "🚀",
  "👀",
  "✅",
  "🔥",
  "😮",
  "🙏",
  "💯",
  "👏",
];

// ── Avatar helpers ─────────────────────────────────────────────────────────────

const ROLE_COLORS: Record<string, string> = {
  admin: "bg-violet-600",
  principal: "bg-indigo-600",
  project_manager: "bg-blue-600",
  staff: "bg-teal-600",
  finance: "bg-amber-600",
  hr: "bg-rose-600",
};

const NAME_COLORS = [
  "bg-cyan-600",
  "bg-purple-600",
  "bg-emerald-600",
  "bg-amber-600",
  "bg-rose-600",
  "bg-indigo-600",
  "bg-teal-600",
  "bg-orange-600",
];

function getAvatarColor(name: string, role?: string): string {
  if (role && ROLE_COLORS[role]) return ROLE_COLORS[role];
  let hash = 0;
  for (let i = 0; i < name.length; i++)
    hash = (hash * 31 + name.charCodeAt(i)) & 0xffff;
  return NAME_COLORS[hash % NAME_COLORS.length];
}

function initials(name: string): string {
  return name
    .split(" ")
    .map((n) => n[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

function MsgAvatar({
  name,
  role,
  size = "md",
}: { name: string; role?: string; size?: "sm" | "md" | "lg" }) {
  const color = getAvatarColor(name, role);
  const sz =
    size === "sm"
      ? "size-7 text-[10px]"
      : size === "lg"
        ? "size-10 text-sm"
        : "size-9 text-[11px]";
  return (
    <div
      className={`${sz} ${color} rounded-full flex items-center justify-center text-white font-bold shrink-0 select-none`}
    >
      {initials(name)}
    </div>
  );
}

// ── Status dot ────────────────────────────────────────────────────────────────

function StatusDot({ status }: { status: "online" | "away" | "offline" }) {
  const cls =
    status === "online"
      ? "bg-emerald-500"
      : status === "away"
        ? "bg-amber-400"
        : "bg-gray-400";
  return (
    <span className={`inline-block size-2 rounded-full ${cls} shrink-0`} />
  );
}

// ── Format helpers ─────────────────────────────────────────────────────────────

function formatTime(ts: number): string {
  const d = new Date(ts);
  return d.toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
}

function formatRelativeTime(ts: number): string {
  const diff = (Date.now() - ts) / 1000;
  if (diff < 60) return "just now";
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return formatTime(ts);
}

function formatDateSeparator(ts: number): string {
  const now = new Date();
  const d = new Date(ts);
  const diff = Math.floor((now.getTime() - d.getTime()) / 86400000);
  if (diff === 0) return "Today";
  if (diff === 1) return "Yesterday";
  return d.toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}

// ── Markdown-lite renderer ────────────────────────────────────────────────────

function renderContent(text: string): React.ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`|@\w+(?:\s\w+)?)/g);
  return (
    <>
      {parts.map((part, i) => {
        if (part.startsWith("**") && part.endsWith("**")) {
          return (
            // biome-ignore lint/suspicious/noArrayIndexKey: static regex split — positions are stable
            <strong key={i} className="font-semibold text-[#323130]">
              {part.slice(2, -2)}
            </strong>
          );
        }
        if (part.startsWith("*") && part.endsWith("*")) {
          return (
            // biome-ignore lint/suspicious/noArrayIndexKey: static regex split — positions are stable
            <em key={i} className="italic">
              {part.slice(1, -1)}
            </em>
          );
        }
        if (part.startsWith("`") && part.endsWith("`")) {
          return (
            <code
              // biome-ignore lint/suspicious/noArrayIndexKey: static regex split — positions are stable
              key={i}
              className="px-1 py-0.5 rounded text-[11px] bg-[#f3f2f1] border border-gray-200 font-mono text-[#6264A7]"
            >
              {part.slice(1, -1)}
            </code>
          );
        }
        if (part.startsWith("@")) {
          return (
            <span
              // biome-ignore lint/suspicious/noArrayIndexKey: static regex split — positions are stable
              key={i}
              className="bg-[#6264A7]/10 text-[#6264A7] rounded px-1 font-medium"
            >
              {part}
            </span>
          );
        }
        // biome-ignore lint/suspicious/noArrayIndexKey: static regex split — positions are stable
        return <span key={i}>{part}</span>;
      })}
    </>
  );
}

// ── Emoji Picker ──────────────────────────────────────────────────────────────

function EmojiPicker({
  onSelect,
  onClose,
}: { onSelect: (e: string) => void; onClose: () => void }) {
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.9, y: 8 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.9, y: 8 }}
      transition={{ duration: 0.15 }}
      className="absolute bottom-full mb-2 right-0 z-50 bg-white border border-gray-200 rounded-xl shadow-2xl p-3"
      data-ocid="collab.emoji_picker"
    >
      <div className="flex items-center justify-between mb-2">
        <span className="text-xs text-[#605e5c] font-medium">
          Quick reactions
        </span>
        <button
          type="button"
          onClick={onClose}
          className="text-[#605e5c] hover:text-[#323130]"
        >
          <X className="size-3.5" />
        </button>
      </div>
      <div className="grid grid-cols-6 gap-1">
        {COMMON_EMOJIS.map((e) => (
          <button
            key={e}
            type="button"
            onClick={() => {
              onSelect(e);
              onClose();
            }}
            className="size-8 flex items-center justify-center text-lg hover:bg-[#f3f2f1] rounded-lg transition-colors"
          >
            {e}
          </button>
        ))}
      </div>
    </motion.div>
  );
}

// ── @Mention Dropdown ─────────────────────────────────────────────────────────

function MentionDropdown({
  query,
  onSelect,
}: { query: string; onSelect: (name: string) => void }) {
  const filtered = DEMO_MEMBERS.filter((m) =>
    m.name.toLowerCase().includes(query.toLowerCase()),
  );
  if (filtered.length === 0) return null;
  return (
    <motion.div
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      className="absolute bottom-full mb-1 left-0 z-50 w-56 bg-white border border-gray-200 rounded-xl shadow-2xl overflow-hidden"
    >
      {filtered.map((m) => (
        <button
          key={m.name}
          type="button"
          onClick={() => onSelect(m.name)}
          className="w-full flex items-center gap-2 px-3 py-2 hover:bg-[#f3f2f1] transition-colors text-left"
        >
          <MsgAvatar name={m.name} size="sm" />
          <div className="min-w-0">
            <p className="text-xs font-medium text-[#323130] truncate">
              {m.name}
            </p>
            <p className="text-[10px] text-[#a19f9d]">{m.role}</p>
          </div>
          <StatusDot status={m.status} />
        </button>
      ))}
    </motion.div>
  );
}

// ── Message hover actions ─────────────────────────────────────────────────────

function MessageActions({
  canPin,
  onReply,
  onReact,
  onPin,
}: {
  canPin: boolean;
  onReply: () => void;
  onReact: (emoji: string) => void;
  onPin: () => void;
}) {
  const [pickerOpen, setPickerOpen] = useState(false);
  return (
    <div className="absolute -top-4 right-2 flex items-center gap-0.5 bg-white border border-gray-200 rounded-lg shadow-md px-1 py-0.5 z-10">
      <button
        type="button"
        onClick={onReply}
        title="Reply in thread"
        className="p-1.5 rounded-md hover:bg-[#f3f2f1] text-[#605e5c] hover:text-[#323130] transition-colors"
      >
        <MessageSquare className="size-3.5" />
      </button>
      <div className="relative">
        <button
          type="button"
          title="React"
          onClick={() => setPickerOpen((v) => !v)}
          className="p-1.5 rounded-md hover:bg-[#f3f2f1] text-[#605e5c] hover:text-[#323130] transition-colors"
        >
          <Smile className="size-3.5" />
        </button>
        <AnimatePresence>
          {pickerOpen && (
            <EmojiPicker
              onSelect={onReact}
              onClose={() => setPickerOpen(false)}
            />
          )}
        </AnimatePresence>
      </div>
      {canPin && (
        <button
          type="button"
          title="Pin message"
          onClick={onPin}
          className="p-1.5 rounded-md hover:bg-[#f3f2f1] text-[#605e5c] hover:text-[#323130] transition-colors"
        >
          <Pin className="size-3.5" />
        </button>
      )}
    </div>
  );
}

// ── Single message row ────────────────────────────────────────────────────────

function MessageRow({
  msg,
  showDate,
  dateLabel,
  canPin,
  isCurrentUser,
  onReact,
  onPin,
  onReply,
}: {
  msg: CollabMessage;
  showDate: boolean;
  dateLabel: string;
  canPin: boolean;
  isCurrentUser: boolean;
  onReact: (msgId: string, emoji: string) => void;
  onPin: (msgId: string) => void;
  onReply: (msg: CollabMessage) => void;
}) {
  const [hovered, setHovered] = useState(false);

  return (
    <>
      {showDate && (
        <div className="flex items-center gap-3 my-5 px-4">
          <div className="flex-1 h-px bg-gray-200" />
          <span className="text-xs text-[#a19f9d] font-medium px-3 py-1 bg-[#f3f2f1] rounded-full border border-gray-200">
            {dateLabel}
          </span>
          <div className="flex-1 h-px bg-gray-200" />
        </div>
      )}
      <motion.div
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.15 }}
        className={`group relative flex gap-3 px-4 py-1.5 rounded-lg transition-colors ${hovered ? "bg-[#f3f2f1]" : "hover:bg-[#faf9f8]"}`}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        data-ocid={`collab-message-${msg.id}`}
      >
        {/* Avatar */}
        <div className="pt-0.5 shrink-0">
          <MsgAvatar name={msg.authorName} />
        </div>

        {/* Content */}
        <div className="flex-1 min-w-0">
          <div className="flex items-baseline gap-2 mb-0.5">
            <span
              className={`text-sm font-semibold ${isCurrentUser ? "text-[#6264A7]" : "text-[#323130]"}`}
            >
              {msg.authorName}
            </span>
            <span className="text-[11px] text-[#a19f9d]">
              {formatRelativeTime(msg.timestamp)}
            </span>
            {msg.edited && (
              <span className="text-[10px] text-[#a19f9d] italic">
                (edited)
              </span>
            )}
            {msg.pinned && (
              <Pin className="size-3 text-amber-500" fill="currentColor" />
            )}
          </div>

          <p className="text-sm text-[#323130] leading-relaxed break-words">
            {renderContent(msg.content)}
          </p>

          {/* Reactions */}
          {msg.reactions.length > 0 && (
            <div className="flex flex-wrap gap-1 mt-2">
              {msg.reactions.map((r) => (
                <button
                  key={r.emoji}
                  type="button"
                  onClick={() => onReact(msg.id, r.emoji)}
                  className={[
                    "flex items-center gap-1 px-2 py-0.5 rounded-full border text-xs transition-all",
                    r.userReacted
                      ? "bg-[#6264A7]/10 border-[#6264A7]/40 text-[#6264A7]"
                      : "bg-white border-gray-200 text-[#605e5c] hover:border-[#6264A7]/40 hover:text-[#6264A7]",
                  ].join(" ")}
                >
                  <span>{r.emoji}</span>
                  <span className="font-semibold tabular-nums">{r.count}</span>
                </button>
              ))}
              <button
                type="button"
                onClick={() => onReact(msg.id, "👍")}
                className="flex items-center px-1.5 py-0.5 rounded-full border border-dashed border-gray-300 text-[#a19f9d] hover:border-[#6264A7]/40 hover:text-[#6264A7] transition-colors text-xs"
              >
                <Smile className="size-3" />
              </button>
            </div>
          )}

          {/* Thread reply count */}
          {msg.replies > 0 && (
            <button
              type="button"
              onClick={() => onReply(msg)}
              className="mt-1.5 flex items-center gap-1.5 text-xs text-[#6264A7] hover:text-[#585a96] font-medium group/reply"
            >
              <div className="flex -space-x-1 mr-0.5">
                <div className="size-4 rounded-full bg-indigo-600 flex items-center justify-center text-[7px] text-white font-bold">
                  S
                </div>
                <div className="size-4 rounded-full bg-teal-600 flex items-center justify-center text-[7px] text-white font-bold">
                  M
                </div>
              </div>
              <span>
                {msg.replies} {msg.replies === 1 ? "reply" : "replies"}
              </span>
              <ChevronRight className="size-3 opacity-0 group-hover/reply:opacity-100 transition-opacity" />
            </button>
          )}
        </div>

        {/* Hover action bar */}
        <AnimatePresence>
          {hovered && (
            <motion.div
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              transition={{ duration: 0.1 }}
            >
              <MessageActions
                canPin={canPin}
                onReply={() => onReply(msg)}
                onReact={(emoji) => onReact(msg.id, emoji)}
                onPin={() => onPin(msg.id)}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </>
  );
}

// ── Composition Bar ────────────────────────────────────────────────────────────

function CompositionBar({
  placeholder,
  onSend,
}: {
  placeholder: string;
  onSend: (content: string) => void;
}) {
  const [value, setValue] = useState("");
  const [mentionQuery, setMentionQuery] = useState<string | null>(null);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [attachments, setAttachments] = useState<string[]>([]);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  function handleInput(e: React.FormEvent<HTMLTextAreaElement>) {
    const el = e.currentTarget;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 144)}px`;

    const val = el.value;
    setValue(val);

    // @mention detection
    const mentionMatch = val
      .slice(0, el.selectionStart ?? val.length)
      .match(/@(\w*)$/);
    setMentionQuery(mentionMatch ? mentionMatch[1] : null);
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
    if (e.key === "Escape") setMentionQuery(null);
  }

  function handleSend() {
    const content = value.trim();
    if (!content && attachments.length === 0) return;
    const full =
      attachments.length > 0
        ? `${content}${content ? "\n" : ""}📎 ${attachments.join(", ")}`
        : content;
    onSend(full);
    setValue("");
    setAttachments([]);
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
      textareaRef.current.focus();
    }
  }

  function insertFormat(wrap: string) {
    const el = textareaRef.current;
    if (!el) return;
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const selected = value.slice(start, end);
    const newVal =
      value.slice(0, start) + wrap + selected + wrap + value.slice(end);
    setValue(newVal);
    setTimeout(() => {
      el.focus();
      el.setSelectionRange(
        start + wrap.length,
        start + wrap.length + selected.length,
      );
    }, 0);
  }

  function handleMentionSelect(name: string) {
    const el = textareaRef.current;
    if (!el) return;
    const pos = el.selectionStart ?? value.length;
    const before = value.slice(0, pos).replace(/@\w*$/, `@${name} `);
    const after = value.slice(pos);
    setValue(before + after);
    setMentionQuery(null);
    setTimeout(() => {
      el.focus();
      el.setSelectionRange(before.length, before.length);
    }, 0);
  }

  function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []).map((f) => f.name);
    setAttachments((prev) => [...prev, ...files]);
    e.target.value = "";
  }

  return (
    <div className="relative">
      {/* @mention dropdown */}
      <AnimatePresence>
        {mentionQuery !== null && (
          <MentionDropdown
            query={mentionQuery}
            onSelect={handleMentionSelect}
          />
        )}
      </AnimatePresence>

      {/* Attachments preview */}
      {attachments.length > 0 && (
        <div className="flex flex-wrap gap-1.5 mb-2">
          {attachments.map((a) => (
            <span
              key={a}
              className="flex items-center gap-1 text-[11px] bg-[#6264A7]/10 text-[#6264A7] px-2 py-0.5 rounded-full border border-[#6264A7]/30"
            >
              <Paperclip className="size-2.5" />
              {a}
              <button
                type="button"
                onClick={() => setAttachments((p) => p.filter((x) => x !== a))}
              >
                <X className="size-2.5 ml-0.5" />
              </button>
            </span>
          ))}
        </div>
      )}

      <div className="flex items-end gap-2 rounded-xl border border-gray-200 bg-white focus-within:border-[#6264A7]/60 transition-all px-3 py-2 shadow-sm">
        {/* Formatting toolbar */}
        <div className="flex items-center gap-0.5 shrink-0 pb-0.5">
          <button
            type="button"
            onClick={() => insertFormat("**")}
            title="Bold"
            className="p-1 rounded text-[#605e5c] hover:text-[#323130] hover:bg-[#f3f2f1] transition-colors text-xs font-bold"
          >
            B
          </button>
          <button
            type="button"
            onClick={() => insertFormat("*")}
            title="Italic"
            className="p-1 rounded text-[#605e5c] hover:text-[#323130] hover:bg-[#f3f2f1] transition-colors text-xs italic"
          >
            I
          </button>
          <button
            type="button"
            onClick={() => insertFormat("`")}
            title="Code"
            className="p-1 rounded text-[#605e5c] hover:text-[#323130] hover:bg-[#f3f2f1] transition-colors text-xs font-mono"
          >
            {"`"}
          </button>
          <button
            type="button"
            onClick={() => {
              setValue((v) => `${v}@`);
              textareaRef.current?.focus();
            }}
            title="Mention"
            className="p-1 rounded text-[#605e5c] hover:text-[#323130] hover:bg-[#f3f2f1] transition-colors text-xs font-semibold"
          >
            @
          </button>
          <div className="w-px h-3 bg-gray-200 mx-0.5" />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            title="Attach file"
            className="p-1 rounded text-[#605e5c] hover:text-[#323130] hover:bg-[#f3f2f1] transition-colors"
          >
            <Paperclip className="size-3.5" />
          </button>
        </div>

        {/* Textarea */}
        <textarea
          ref={textareaRef}
          value={value}
          onInput={handleInput}
          onKeyDown={handleKeyDown}
          onChange={(e) => setValue(e.target.value)}
          placeholder={placeholder}
          rows={1}
          data-ocid="collab.message-input"
          className="flex-1 text-sm bg-transparent text-[#323130] placeholder:text-[#a19f9d] focus:outline-none resize-none leading-relaxed"
          style={{ minHeight: "22px", maxHeight: "144px" }}
        />

        {/* Right actions */}
        <div className="flex items-center gap-1 shrink-0 pb-0.5 relative">
          <button
            type="button"
            onClick={() => setEmojiOpen((v) => !v)}
            title="Emoji"
            className="p-1 rounded text-[#605e5c] hover:text-[#323130] hover:bg-[#f3f2f1] transition-colors"
          >
            <Smile className="size-4" />
          </button>
          <AnimatePresence>
            {emojiOpen && (
              <EmojiPicker
                onSelect={(e) => setValue((v) => v + e)}
                onClose={() => setEmojiOpen(false)}
              />
            )}
          </AnimatePresence>
          <button
            type="button"
            onClick={handleSend}
            disabled={!value.trim() && attachments.length === 0}
            data-ocid="collab.send_button"
            className="flex items-center justify-center size-8 rounded-lg bg-[#6264A7] text-white hover:bg-[#585a96] disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            <Send className="size-3.5" />
          </button>
        </div>
      </div>
      <input
        ref={fileInputRef}
        type="file"
        className="hidden"
        multiple
        onChange={handleFileSelect}
      />
    </div>
  );
}

// ── Thread Panel ──────────────────────────────────────────────────────────────

function ThreadPanel({
  parentMsg,
  replies,
  onClose,
  onSend,
  onReact,
}: {
  parentMsg: CollabMessage;
  replies: CollabMessage[];
  onClose: () => void;
  onSend: (content: string) => void;
  onReact: (msgId: string, emoji: string) => void;
}) {
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // biome-ignore lint/correctness/useExhaustiveDependencies: intentional – only scroll when reply count changes
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [replies.length]);

  return (
    <motion.div
      initial={{ x: "100%", opacity: 0 }}
      animate={{ x: 0, opacity: 1 }}
      exit={{ x: "100%", opacity: 0 }}
      transition={{ type: "spring", damping: 28, stiffness: 280 }}
      className="flex flex-col h-full bg-white border-l border-gray-200 shadow-sm"
      style={{ width: 360 }}
      data-ocid="collab-thread.panel"
    >
      {/* Thread header */}
      <div className="shrink-0 flex items-center justify-between px-4 py-3 border-b border-gray-200 bg-white">
        <div className="flex items-center gap-2">
          <MessageSquare className="size-4 text-[#6264A7]" />
          <span className="text-sm font-semibold text-[#323130]">Thread</span>
          <span className="text-xs text-[#a19f9d]">
            {replies.length} {replies.length === 1 ? "reply" : "replies"}
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          data-ocid="collab-thread.close_button"
          className="size-7 flex items-center justify-center rounded-md text-[#605e5c] hover:text-[#323130] hover:bg-[#f3f2f1] transition-colors"
        >
          <X className="size-4" />
        </button>
      </div>

      {/* Parent message */}
      <div className="shrink-0 px-4 py-3 border-b border-gray-100 bg-[#f3f2f1]/50">
        <div className="flex gap-3">
          <MsgAvatar name={parentMsg.authorName} />
          <div className="flex-1 min-w-0">
            <div className="flex items-baseline gap-2 mb-0.5">
              <span className="text-sm font-semibold text-[#323130]">
                {parentMsg.authorName}
              </span>
              <span className="text-[11px] text-[#a19f9d]">
                {formatTime(parentMsg.timestamp)}
              </span>
            </div>
            <p className="text-sm text-[#323130] leading-relaxed">
              {renderContent(parentMsg.content)}
            </p>
          </div>
        </div>
      </div>

      {/* Replies */}
      <div className="flex-1 overflow-y-auto py-2">
        {replies.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-[#a19f9d] py-8">
            <MessageSquare className="size-8 mb-2 opacity-40" />
            <p className="text-xs">No replies yet. Start the thread!</p>
          </div>
        ) : (
          replies.map((reply) => (
            <div
              key={reply.id}
              className="flex gap-3 px-4 py-1.5 hover:bg-[#faf9f8] rounded-lg transition-colors"
            >
              <MsgAvatar name={reply.authorName} size="sm" />
              <div className="flex-1 min-w-0">
                <div className="flex items-baseline gap-2 mb-0.5">
                  <span className="text-xs font-semibold text-[#323130]">
                    {reply.authorName}
                  </span>
                  <span className="text-[11px] text-[#a19f9d]">
                    {formatRelativeTime(reply.timestamp)}
                  </span>
                </div>
                <p className="text-sm text-[#323130] leading-relaxed">
                  {renderContent(reply.content)}
                </p>
                {reply.reactions.length > 0 && (
                  <div className="flex flex-wrap gap-1 mt-1.5">
                    {reply.reactions.map((r) => (
                      <button
                        key={r.emoji}
                        type="button"
                        onClick={() => onReact(reply.id, r.emoji)}
                        className="flex items-center gap-1 px-1.5 py-0.5 rounded-full border border-gray-200 bg-white text-xs text-[#605e5c] hover:border-[#6264A7]/40 transition-colors"
                      >
                        {r.emoji}{" "}
                        <span className="tabular-nums">{r.count}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Thread compose */}
      <div className="shrink-0 px-3 py-3 border-t border-gray-200 bg-white">
        <CompositionBar placeholder="Reply in thread…" onSend={onSend} />
      </div>
    </motion.div>
  );
}

// ── Member Panel ───────────────────────────────────────────────────────────────

function MemberPanel({
  memberCount,
  onClose,
}: { memberCount: number; onClose: () => void }) {
  const shown = DEMO_MEMBERS.slice(
    0,
    Math.min(memberCount, DEMO_MEMBERS.length),
  );
  return (
    <motion.div
      initial={{ x: "100%", opacity: 0 }}
      animate={{ x: 0, opacity: 1 }}
      exit={{ x: "100%", opacity: 0 }}
      transition={{ type: "spring", damping: 28, stiffness: 280 }}
      className="flex flex-col h-full bg-white border-l border-gray-200"
      style={{ width: 280 }}
      data-ocid="collab-members.panel"
    >
      <div className="shrink-0 flex items-center justify-between px-4 py-3 border-b border-gray-200">
        <div className="flex items-center gap-2">
          <Users className="size-4 text-[#6264A7]" />
          <span className="text-sm font-semibold text-[#323130]">Members</span>
          <span className="text-xs text-[#a19f9d]">{shown.length}</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          data-ocid="collab-members.close_button"
          className="size-7 flex items-center justify-center rounded-md text-[#605e5c] hover:text-[#323130] hover:bg-[#f3f2f1] transition-colors"
        >
          <X className="size-4" />
        </button>
      </div>
      <div className="flex-1 overflow-y-auto py-2">
        <p className="px-4 pt-1 pb-2 text-[10px] font-semibold uppercase tracking-wider text-[#a19f9d]">
          Online — {shown.filter((m) => m.status === "online").length}
        </p>
        {shown
          .filter((m) => m.status === "online")
          .map((m) => (
            <div
              key={m.name}
              className="flex items-center gap-3 px-4 py-2 hover:bg-[#f3f2f1] transition-colors"
            >
              <div className="relative">
                <MsgAvatar name={m.name} size="sm" />
                <StatusDot status={m.status} />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm text-[#323130] truncate">{m.name}</p>
                <p className="text-[11px] text-[#a19f9d]">{m.role}</p>
              </div>
            </div>
          ))}
        <p className="px-4 pt-3 pb-2 text-[10px] font-semibold uppercase tracking-wider text-[#a19f9d]">
          Away / Offline — {shown.filter((m) => m.status !== "online").length}
        </p>
        {shown
          .filter((m) => m.status !== "online")
          .map((m) => (
            <div
              key={m.name}
              className="flex items-center gap-3 px-4 py-2 hover:bg-[#f3f2f1] transition-colors opacity-70"
            >
              <div className="relative">
                <MsgAvatar name={m.name} size="sm" />
                <StatusDot status={m.status} />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm text-[#323130] truncate">{m.name}</p>
                <p className="text-[11px] text-[#a19f9d]">{m.role}</p>
              </div>
            </div>
          ))}
      </div>
    </motion.div>
  );
}

// ── Search Panel ───────────────────────────────────────────────────────────────

function SearchPanel({
  messages,
  channelName,
  onClose,
  onJump,
}: {
  messages: CollabMessage[];
  channelName: string;
  onClose: () => void;
  onJump: (msgId: string) => void;
}) {
  const [query, setQuery] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    searchRef.current?.focus();
  }, []);
  const results = useMemo(() => {
    if (!query.trim()) return [];
    return messages
      .filter((m) => m.content.toLowerCase().includes(query.toLowerCase()))
      .slice(0, 10);
  }, [messages, query]);

  return (
    <motion.div
      initial={{ opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      className="absolute top-full left-0 right-0 z-30 bg-white border-b border-gray-200 shadow-lg"
      data-ocid="collab-search.panel"
    >
      <div className="flex items-center gap-2 px-4 py-3 border-b border-gray-100">
        <Search className="size-4 text-[#a19f9d] shrink-0" />
        <input
          ref={searchRef}
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={`Search in #${channelName}…`}
          data-ocid="collab-search.input"
          className="flex-1 text-sm bg-transparent text-[#323130] placeholder:text-[#a19f9d] focus:outline-none"
        />
        <button
          type="button"
          onClick={onClose}
          className="text-[#605e5c] hover:text-[#323130]"
        >
          <X className="size-4" />
        </button>
      </div>
      <div className="max-h-72 overflow-y-auto">
        {query && results.length === 0 && (
          <p className="text-xs text-[#a19f9d] text-center py-6">
            No results for "{query}"
          </p>
        )}
        {results.map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => {
              onJump(m.id);
              onClose();
            }}
            className="w-full flex items-start gap-3 px-4 py-3 hover:bg-[#f3f2f1] transition-colors text-left border-b border-gray-100"
          >
            <MsgAvatar name={m.authorName} size="sm" />
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 mb-0.5">
                <span className="text-xs font-semibold text-[#323130]">
                  {m.authorName}
                </span>
                <span className="text-[10px] text-[#a19f9d]">
                  {formatTime(m.timestamp)}
                </span>
              </div>
              <p className="text-xs text-[#605e5c] truncate">{m.content}</p>
            </div>
          </button>
        ))}
      </div>
    </motion.div>
  );
}

// ── Pinned Panel ──────────────────────────────────────────────────────────────

function PinnedPanel({
  pinned,
  onClose,
  onUnpin,
}: {
  pinned: CollabPinnedItem[];
  onClose: () => void;
  onUnpin: (id: string) => void;
}) {
  return (
    <motion.div
      initial={{ x: "100%", opacity: 0 }}
      animate={{ x: 0, opacity: 1 }}
      exit={{ x: "100%", opacity: 0 }}
      transition={{ type: "spring", damping: 28, stiffness: 280 }}
      className="flex flex-col h-full bg-white border-l border-gray-200"
      style={{ width: 300 }}
      data-ocid="collab-pinned.panel"
    >
      <div className="shrink-0 flex items-center justify-between px-4 py-3 border-b border-gray-200">
        <div className="flex items-center gap-2">
          <Pin className="size-4 text-amber-500" fill="currentColor" />
          <span className="text-sm font-semibold text-[#323130]">
            Pinned Messages
          </span>
          <span className="text-xs text-[#a19f9d]">{pinned.length}</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          data-ocid="collab-pinned.close_button"
          className="size-7 flex items-center justify-center rounded-md text-[#605e5c] hover:text-[#323130] hover:bg-[#f3f2f1] transition-colors"
        >
          <X className="size-4" />
        </button>
      </div>
      <div className="flex-1 overflow-y-auto py-2 px-3 space-y-2">
        {pinned.length === 0 ? (
          <div
            className="flex flex-col items-center justify-center h-40 text-[#a19f9d]"
            data-ocid="collab-pinned.empty_state"
          >
            <Pin className="size-8 mb-2 opacity-30" />
            <p className="text-xs text-center">
              Hover a message and click <Pin className="size-3 inline" /> to pin
              it
            </p>
          </div>
        ) : (
          pinned.map((p) => (
            <div
              key={p.id}
              className="group p-3 rounded-xl bg-[#faf9f8] border border-gray-200 hover:border-amber-300 transition-colors"
            >
              <div className="flex items-center justify-between gap-1 mb-1.5">
                <span className="text-xs font-semibold text-amber-600">
                  {p.authorName}
                </span>
                <button
                  type="button"
                  onClick={() => onUnpin(p.id)}
                  className="text-[10px] text-[#a19f9d] hover:text-red-500 opacity-0 group-hover:opacity-100 transition-all"
                >
                  Unpin
                </button>
              </div>
              <p className="text-xs text-[#323130] leading-relaxed">
                {p.content}
              </p>
            </div>
          ))
        )}
      </div>
    </motion.div>
  );
}

// ── Channel Settings Modal ────────────────────────────────────────────────────

function ChannelSettingsModal({
  channel,
  onClose,
  onSave,
  onArchive,
}: {
  channel: CollabChannel;
  onClose: () => void;
  onSave: (updates: Partial<CollabChannel>) => void;
  onArchive: (id: string) => void;
}) {
  const [name, setName] = useState(channel.name);
  const [desc, setDesc] = useState(channel.description);
  const [isPrivate, setIsPrivate] = useState(!!channel.locked);

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    onSave({
      name: name.trim().toLowerCase().replace(/\s+/g, "-"),
      description: desc.trim(),
      locked: isPrivate,
    });
    toast.success("Channel settings saved");
    onClose();
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm"
      data-ocid="collab-channel-settings.dialog"
      onClick={onClose}
    >
      <motion.div
        initial={{ scale: 0.95, y: 16, opacity: 0 }}
        animate={{ scale: 1, y: 0, opacity: 1 }}
        exit={{ scale: 0.95, y: 16, opacity: 0 }}
        transition={{ type: "spring", damping: 28, stiffness: 320 }}
        className="bg-white border border-gray-200 shadow-2xl rounded-2xl w-full max-w-md mx-4 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-200 bg-[#f3f2f1]">
          <div className="flex items-center gap-2">
            <Settings className="size-4 text-[#6264A7]" />
            <span className="text-sm font-bold text-[#323130] font-display">
              Channel Settings
            </span>
            <span className="text-xs text-[#a19f9d] font-mono">
              #{channel.name}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            data-ocid="collab-channel-settings.close_button"
            className="size-7 flex items-center justify-center rounded-md text-[#605e5c] hover:text-[#323130] hover:bg-[#edebe9] transition-colors"
          >
            <X className="size-4" />
          </button>
        </div>
        <form onSubmit={handleSave} className="p-5 space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="ch-name"
              className="text-xs font-semibold text-[#605e5c] uppercase tracking-wider"
            >
              Channel Name
            </label>
            <div className="flex items-center gap-2 px-3 py-2 rounded-lg border border-gray-200 bg-white focus-within:border-[#6264A7]/60">
              <Hash className="size-3.5 text-[#a19f9d] shrink-0" />
              <input
                id="ch-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="flex-1 text-sm bg-transparent text-[#323130] placeholder:text-[#a19f9d] focus:outline-none"
                data-ocid="collab-channel-settings.input"
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <label
              htmlFor="ch-desc"
              className="text-xs font-semibold text-[#605e5c] uppercase tracking-wider"
            >
              Description
            </label>
            <input
              id="ch-desc"
              type="text"
              value={desc}
              onChange={(e) => setDesc(e.target.value)}
              placeholder="What is this channel for?"
              className="w-full text-sm px-3 py-2 rounded-lg border border-gray-200 bg-white text-[#323130] placeholder:text-[#a19f9d] focus:outline-none focus:border-[#6264A7]/60"
            />
          </div>
          <div className="space-y-2">
            <p className="text-xs font-semibold text-[#605e5c] uppercase tracking-wider">
              Visibility
            </p>
            <div className="flex gap-3">
              {[
                {
                  v: false,
                  l: "Public",
                  d: "Anyone can join",
                  icon: <Hash className="size-4 mb-1" />,
                },
                {
                  v: true,
                  l: "Private",
                  d: "Invite only",
                  icon: <Lock className="size-4 mb-1" />,
                },
              ].map((opt) => (
                <button
                  key={String(opt.v)}
                  type="button"
                  onClick={() => setIsPrivate(opt.v)}
                  className={`flex-1 flex flex-col items-center py-2.5 rounded-xl border-2 text-xs font-semibold transition-all ${isPrivate === opt.v ? "border-[#6264A7] bg-[#6264A7]/10 text-[#6264A7]" : "border-gray-200 text-[#605e5c] hover:border-[#6264A7]/40"}`}
                >
                  {opt.icon}
                  {opt.l}
                  <span className="font-normal text-[10px] mt-0.5 opacity-70">
                    {opt.d}
                  </span>
                </button>
              ))}
            </div>
          </div>
          <div className="flex gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                onArchive(channel.id);
                onClose();
              }}
              data-ocid="collab-channel-settings.archive_button"
              className="flex-1 py-2 text-xs font-semibold rounded-xl border border-amber-300 text-amber-600 hover:bg-amber-50 transition-colors"
            >
              Archive
            </button>
            <button
              type="button"
              onClick={onClose}
              data-ocid="collab-channel-settings.cancel_button"
              className="flex-1 py-2 text-xs rounded-xl border border-gray-200 text-[#605e5c] hover:text-[#323130] transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              data-ocid="collab-channel-settings.save_button"
              className="flex-1 flex items-center justify-center gap-1.5 py-2 text-xs font-bold rounded-xl bg-[#6264A7] text-white hover:bg-[#585a96] transition-colors"
            >
              <Save className="size-3.5" />
              Save
            </button>
          </div>
        </form>
      </motion.div>
    </motion.div>
  );
}

// ── New Channel Modal ──────────────────────────────────────────────────────────

function NewChannelModal({
  onClose,
  onAdd,
}: { onClose: () => void; onAdd: (ch: CollabChannel) => void }) {
  const [name, setName] = useState("");
  const [desc, setDesc] = useState("");
  const newChannelInputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    newChannelInputRef.current?.focus();
  }, []);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    const slug = name
      .trim()
      .toLowerCase()
      .replace(/\s+/g, "-")
      .replace(/[^a-z0-9-]/g, "");
    onAdd({
      id: `ch-custom-${Date.now()}`,
      name: slug,
      description: desc.trim() || "Custom channel",
      section: "teams",
      memberCount: 1,
      unread: 0,
    });
    onClose();
    toast.success(`#${slug} created`);
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm"
      data-ocid="collab-new-channel.dialog"
      onClick={onClose}
    >
      <motion.div
        initial={{ scale: 0.95, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.95, opacity: 0 }}
        className="bg-white border border-gray-200 rounded-2xl shadow-2xl p-5 w-full max-w-sm mx-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-semibold text-[#323130] font-display">
            New Channel
          </h3>
          <button
            type="button"
            onClick={onClose}
            data-ocid="collab-new-channel.close_button"
            className="text-[#605e5c] hover:text-[#323130]"
          >
            <X className="size-4" />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-gray-200 bg-white focus-within:border-[#6264A7]/60">
            <Hash className="size-3.5 text-[#a19f9d] shrink-0" />
            <input
              ref={newChannelInputRef}
              id="new-channel-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="channel-name"
              required
              data-ocid="collab-new-channel.input"
              className="flex-1 text-sm bg-transparent text-[#323130] placeholder:text-[#a19f9d] focus:outline-none"
            />
          </div>
          <input
            type="text"
            value={desc}
            onChange={(e) => setDesc(e.target.value)}
            placeholder="Description (optional)"
            className="w-full text-sm px-3 py-2 rounded-lg border border-gray-200 bg-white text-[#323130] placeholder:text-[#a19f9d] focus:outline-none focus:border-[#6264A7]/60"
          />
          <div className="flex gap-2 justify-end pt-1">
            <button
              type="button"
              onClick={onClose}
              data-ocid="collab-new-channel.cancel_button"
              className="px-3 py-1.5 text-sm rounded-lg border border-gray-200 text-[#605e5c] hover:text-[#323130]"
            >
              Cancel
            </button>
            <button
              type="submit"
              data-ocid="collab-new-channel.submit_button"
              className="px-4 py-1.5 text-sm rounded-lg bg-[#6264A7] text-white font-semibold hover:bg-[#585a96] transition-colors"
            >
              Create
            </button>
          </div>
        </form>
      </motion.div>
    </motion.div>
  );
}

// ── Sidebar channel item ──────────────────────────────────────────────────────

function ChannelItem({
  channel,
  isActive,
  onSelect,
  onSettings,
  canManage,
}: {
  channel: CollabChannel;
  isActive: boolean;
  onSelect: () => void;
  onSettings: () => void;
  canManage: boolean;
}) {
  return (
    <div
      className={`group flex items-center gap-1 px-1 rounded-md mx-1 transition-colors ${isActive ? "bg-[#e8e6e2]" : "hover:bg-[#edebe9]"}`}
    >
      <button
        type="button"
        onClick={onSelect}
        data-ocid={`collab-channel-${channel.id}`}
        className="flex-1 flex items-center gap-2 px-2 py-1.5 min-w-0"
      >
        {channel.section === "dm" ? (
          <div className="relative shrink-0">
            <div className="size-5 rounded-full bg-teal-600 flex items-center justify-center text-[8px] text-white font-bold">
              {initials(channel.dmWith ?? channel.name)}
            </div>
            <span className="absolute -bottom-0.5 -right-0.5 size-1.5 rounded-full bg-emerald-500 ring-1 ring-[#f3f2f1]" />
          </div>
        ) : (
          <Hash
            className={`size-3.5 shrink-0 ${isActive ? "text-[#323130]" : "text-[#605e5c]"}`}
          />
        )}
        <span
          className={`flex-1 text-left truncate text-sm ${isActive ? "text-[#323130] font-semibold" : channel.unread > 0 ? "text-[#323130] font-semibold" : "text-[#605e5c]"}`}
        >
          {channel.section === "dm" ? channel.dmWith : channel.name}
        </span>
        {channel.locked && (
          <Lock className="size-2.5 text-[#a19f9d] shrink-0" />
        )}
        {channel.unread > 0 && (
          <span className="min-w-[18px] h-[18px] rounded-full bg-[#d83b01] text-[10px] font-bold text-white flex items-center justify-center px-1">
            {channel.unread > 9 ? "9+" : channel.unread}
          </span>
        )}
      </button>
      {canManage && (
        <button
          type="button"
          onClick={onSettings}
          data-ocid={`collab-channel-${channel.id}-settings.button`}
          className="opacity-0 group-hover:opacity-100 shrink-0 size-5 flex items-center justify-center rounded text-[#a19f9d] hover:text-[#323130] hover:bg-[#edebe9] transition-all"
        >
          <Settings className="size-3" />
        </button>
      )}
    </div>
  );
}

// ── Sidebar Section ───────────────────────────────────────────────────────────

function SidebarSection({
  title,
  channels,
  activeId,
  onSelect,
  onSettings,
  collapsed,
  onToggle,
  canManage,
  onAdd,
}: {
  title: string;
  channels: CollabChannel[];
  activeId: string;
  onSelect: (id: string) => void;
  onSettings: (ch: CollabChannel) => void;
  collapsed: boolean;
  onToggle: () => void;
  canManage: boolean;
  onAdd?: () => void;
}) {
  return (
    <div className="mb-1">
      <div className="flex items-center group/section px-2">
        <button
          type="button"
          onClick={onToggle}
          className="flex-1 flex items-center gap-1 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#605e5c] hover:text-[#323130] transition-colors"
        >
          {collapsed ? (
            <ChevronRight className="size-3" />
          ) : (
            <ChevronDown className="size-3" />
          )}
          {title}
        </button>
        {canManage && onAdd && (
          <button
            type="button"
            onClick={onAdd}
            data-ocid={`collab-${title.toLowerCase().replace(/\s+/g, "-")}-add.button`}
            className="opacity-0 group-hover/section:opacity-100 size-5 flex items-center justify-center rounded text-[#a19f9d] hover:text-[#323130] hover:bg-[#edebe9] transition-all"
          >
            <Plus className="size-3" />
          </button>
        )}
      </div>
      <AnimatePresence initial={false}>
        {!collapsed && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="overflow-hidden"
          >
            {channels.map((ch) => (
              <ChannelItem
                key={ch.id}
                channel={ch}
                isActive={activeId === ch.id}
                onSelect={() => onSelect(ch.id)}
                onSettings={() => onSettings(ch)}
                canManage={canManage}
              />
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ── Main Page ──────────────────────────────────────────────────────────────────

type RightPanel = "thread" | "members" | "pinned" | null;

export default function TeamCollabPage() {
  const { user } = useAuth();
  const store = useCollabStore();
  const navigate = useNavigate();

  const [activeChannelId, setActiveChannelId] = useState("ch-general");
  const [rightPanel, setRightPanel] = useState<RightPanel>(null);
  const [threadParent, setThreadParent] = useState<CollabMessage | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [newChannelOpen, setNewChannelOpen] = useState(false);
  const [channelSettings, setChannelSettings] = useState<CollabChannel | null>(
    null,
  );
  const [jumpTo, setJumpTo] = useState<string | null>(null);

  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({
    general: false,
    teams: false,
    projects: true,
    dm: false,
  });

  const messageEndRef = useRef<HTMLDivElement>(null);
  const messageRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const isManager = isManagerRole(user?.role as UserRole | undefined);
  const activeChannel = store.channels.find((c) => c.id === activeChannelId);
  const canPost =
    user?.role === "admin" ||
    user?.role === "principal" ||
    !activeChannel?.locked;

  const allMessages = useMemo(
    () =>
      store.messages
        .filter((m) => m.channelId === activeChannelId && !m.parentId)
        .sort((a, b) => a.timestamp - b.timestamp),
    [store.messages, activeChannelId],
  );

  const threadReplies = useMemo(() => {
    if (!threadParent) return [];
    return store.messages
      .filter((m) => m.parentId === threadParent.id)
      .sort((a, b) => a.timestamp - b.timestamp);
  }, [store.messages, threadParent]);

  const pinnedMessages = store.pinned.filter(
    (p) => p.channelId === activeChannelId,
  );

  // Auto-scroll to bottom on new messages
  // biome-ignore lint/correctness/useExhaustiveDependencies: intentional scroll
  useEffect(() => {
    messageEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [allMessages.length, activeChannelId]);

  // Mark channel as read
  const markRead = store.markRead;
  useEffect(() => {
    markRead(activeChannelId);
  }, [activeChannelId, markRead]);

  // Jump to searched message
  useEffect(() => {
    if (!jumpTo) return;
    const el = messageRefs.current[jumpTo];
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      el.classList.add("bg-[#6264A7]/10");
      setTimeout(() => el.classList.remove("bg-[#6264A7]/10"), 2000);
    }
    setJumpTo(null);
  }, [jumpTo]);

  const sendMessage = useCallback(
    (content: string) => {
      if (!content || !user) return;
      const msg: CollabMessage = {
        id: `msg-${Date.now()}`,
        channelId: activeChannelId,
        authorId: user.id ?? "me",
        authorName: user.name,
        authorAvatar: user.avatar ?? "",
        content,
        timestamp: Date.now(),
        reactions: [],
        replies: 0,
        pinned: false,
      };
      store.addMessage(msg);
    },
    [activeChannelId, user, store],
  );

  const sendThreadReply = useCallback(
    (content: string) => {
      if (!content || !user || !threadParent) return;
      const reply: CollabMessage = {
        id: `msg-${Date.now()}`,
        channelId: activeChannelId,
        authorId: user.id ?? "me",
        authorName: user.name,
        authorAvatar: user.avatar ?? "",
        content,
        timestamp: Date.now(),
        reactions: [],
        replies: 0,
        pinned: false,
        parentId: threadParent.id,
      };
      store.addMessage(reply);
      // Increment parent replies count
      setThreadParent((prev) =>
        prev ? { ...prev, replies: prev.replies + 1 } : prev,
      );
    },
    [activeChannelId, user, threadParent, store],
  );

  function openThread(msg: CollabMessage) {
    setThreadParent(msg);
    setRightPanel("thread");
  }

  function togglePanel(p: Exclude<RightPanel, "thread">) {
    setRightPanel((prev) => (prev === p ? null : p));
    setThreadParent(null);
  }

  function selectChannel(id: string) {
    setActiveChannelId(id);
    setMobileOpen(false);
    setRightPanel(null);
    setThreadParent(null);
    setSearchOpen(false);
  }

  function handlePin(msgId: string) {
    const msg = store.messages.find((m) => m.id === msgId);
    if (!msg || !activeChannel) return;
    store.pinMessage(msgId, activeChannel.id, msg.authorName, msg.content);
    toast.success("Message pinned");
  }

  const messagesWithDates = allMessages.map((msg, i) => {
    const prev = allMessages[i - 1];
    const sameDay =
      prev &&
      new Date(prev.timestamp).toDateString() ===
        new Date(msg.timestamp).toDateString();
    return {
      msg,
      showDate: !sameDay,
      dateLabel: formatDateSeparator(msg.timestamp),
    };
  });

  const totalUnread = store.channels.reduce((s, c) => s + c.unread, 0);
  const sectionChannels = (s: CollabChannel["section"]) =>
    store.channels.filter((c) => c.section === s);

  // ── Sidebar JSX ───────────────────────────────────────────────────────────

  const sidebar = (
    <div className="flex flex-col h-full bg-[#f3f2f1] overflow-hidden select-none">
      {/* Back button */}
      <div className="shrink-0 px-3 pt-3 pb-1">
        <button
          type="button"
          onClick={() => navigate({ to: "/dashboard" })}
          data-ocid="collab.back-to-app.button"
          className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm text-[#605e5c] hover:text-[#323130] hover:bg-[#edebe9] transition-colors border border-[#e8e6e2]"
        >
          <ChevronLeft className="size-3.5 shrink-0 text-[#6264A7]" />
          <span className="flex-1 text-left text-xs font-medium">
            Back to App
          </span>
        </button>
      </div>

      {/* Header */}
      <div className="flex items-center justify-between px-4 py-2.5 border-b border-[#e8e6e2] shrink-0">
        <div className="flex items-center gap-2">
          <div className="size-6 rounded-md bg-[#6264A7] flex items-center justify-center">
            <MessageSquare className="size-3.5 text-white" />
          </div>
          <span className="text-sm font-bold text-[#323130] font-display">
            Team Space
          </span>
          {totalUnread > 0 && (
            <span className="min-w-[18px] h-[18px] rounded-full bg-[#d83b01] text-[10px] font-bold text-white flex items-center justify-center px-1">
              {totalUnread}
            </span>
          )}
        </div>
        {isManager && (
          <button
            type="button"
            onClick={() => setNewChannelOpen(true)}
            data-ocid="collab.open_modal_button"
            title="Create channel"
            className="size-7 flex items-center justify-center rounded-md text-[#605e5c] hover:text-[#323130] hover:bg-[#edebe9] transition-colors"
          >
            <Plus className="size-4" />
          </button>
        )}
      </div>

      {/* Channel nav */}
      <nav className="flex-1 overflow-y-auto py-2 min-h-0">
        <SidebarSection
          title="Channels"
          channels={sectionChannels("general")}
          activeId={activeChannelId}
          onSelect={selectChannel}
          onSettings={setChannelSettings}
          collapsed={collapsed.general}
          onToggle={() => setCollapsed((p) => ({ ...p, general: !p.general }))}
          canManage={isManager}
          onAdd={() => setNewChannelOpen(true)}
        />
        <SidebarSection
          title="Teams"
          channels={sectionChannels("teams")}
          activeId={activeChannelId}
          onSelect={selectChannel}
          onSettings={setChannelSettings}
          collapsed={collapsed.teams}
          onToggle={() => setCollapsed((p) => ({ ...p, teams: !p.teams }))}
          canManage={isManager}
          onAdd={() => setNewChannelOpen(true)}
        />
        <SidebarSection
          title="Projects"
          channels={sectionChannels("projects")}
          activeId={activeChannelId}
          onSelect={selectChannel}
          onSettings={setChannelSettings}
          collapsed={collapsed.projects}
          onToggle={() =>
            setCollapsed((p) => ({ ...p, projects: !p.projects }))
          }
          canManage={isManager}
          onAdd={() => setNewChannelOpen(true)}
        />
        <SidebarSection
          title="Direct Messages"
          channels={sectionChannels("dm")}
          activeId={activeChannelId}
          onSelect={selectChannel}
          onSettings={setChannelSettings}
          collapsed={collapsed.dm}
          onToggle={() => setCollapsed((p) => ({ ...p, dm: !p.dm }))}
          canManage={false}
        />
      </nav>

      {/* Current user footer */}
      <div className="shrink-0 px-3 py-2.5 border-t border-[#e8e6e2]">
        <div className="flex items-center gap-2">
          <div className="relative">
            <MsgAvatar name={user?.name ?? "You"} size="sm" />
            <span className="absolute -bottom-0.5 -right-0.5 size-2 rounded-full bg-emerald-500 ring-1 ring-[#f3f2f1]" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-xs font-semibold text-[#323130] truncate">
              {user?.name ?? "You"}
            </p>
            <p className="text-[10px] text-[#a19f9d] capitalize">
              {user?.role ?? "staff"}
            </p>
          </div>
          <Settings className="size-3.5 text-[#a19f9d]" />
        </div>
      </div>
    </div>
  );

  // ── RENDER ─────────────────────────────────────────────────────────────────

  return (
    <div
      className="flex h-full w-full bg-white overflow-hidden"
      data-ocid="team-collab.page"
    >
      {/* Desktop sidebar */}
      <div className="hidden md:flex flex-col w-60 shrink-0 h-full border-r border-gray-200">
        {sidebar}
      </div>

      {/* Mobile sidebar overlay */}
      <AnimatePresence>
        {mobileOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-40 bg-black/40 md:hidden"
              onClick={() => setMobileOpen(false)}
            />
            <motion.div
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={{ type: "spring", damping: 28, stiffness: 280 }}
              className="fixed inset-y-0 left-0 z-50 w-72 md:hidden"
            >
              {sidebar}
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="absolute top-3 right-3 size-7 flex items-center justify-center rounded-md bg-[#edebe9] text-[#605e5c] hover:text-[#323130]"
              >
                <X className="size-4" />
              </button>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Main content area */}
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        {/* Top bar */}
        <div className="relative shrink-0 flex items-center justify-between gap-2 px-3 md:px-4 py-2.5 border-b border-gray-200 bg-white z-20">
          <div className="flex items-center gap-2 min-w-0">
            {/* Mobile hamburger */}
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              data-ocid="collab.mobile-channels-toggle"
              className="md:hidden flex items-center justify-center size-7 rounded-md text-[#605e5c] hover:text-[#323130] hover:bg-[#f3f2f1] transition-colors"
            >
              <Menu className="size-4" />
            </button>
            {activeChannel?.section === "dm" ? (
              <div className="relative">
                <div className="size-6 rounded-full bg-teal-600 flex items-center justify-center text-[10px] text-white font-bold">
                  {initials(activeChannel.dmWith ?? "")}
                </div>
                <span className="absolute -bottom-0.5 -right-0.5 size-1.5 rounded-full bg-emerald-500 ring-1 ring-white" />
              </div>
            ) : (
              <Hash className="size-4 text-[#605e5c] shrink-0" />
            )}
            <span className="font-semibold text-[#323130] font-display text-sm truncate">
              {activeChannel?.section === "dm"
                ? activeChannel.dmWith
                : activeChannel?.name}
            </span>
            {activeChannel?.locked && (
              <Lock className="size-3 text-[#a19f9d] shrink-0" />
            )}
            {activeChannel?.description && (
              <span className="hidden md:block text-xs text-[#a19f9d] truncate">
                · {activeChannel.description}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {/* Search */}
            <button
              type="button"
              onClick={() => setSearchOpen((v) => !v)}
              data-ocid="collab.search_button"
              title="Search"
              className={`flex items-center justify-center size-7 rounded-md transition-colors ${searchOpen ? "bg-[#6264A7] text-white" : "text-[#605e5c] hover:text-[#323130] hover:bg-[#f3f2f1]"}`}
            >
              <Search className="size-3.5" />
            </button>

            {/* Members */}
            <button
              type="button"
              onClick={() => togglePanel("members")}
              data-ocid="collab.members_button"
              title="Members"
              className={`hidden md:flex items-center justify-center gap-1 h-7 px-2 rounded-md transition-colors text-xs ${rightPanel === "members" ? "bg-[#6264A7] text-white" : "text-[#605e5c] hover:text-[#323130] hover:bg-[#f3f2f1]"}`}
            >
              <Users className="size-3.5" />
              <span className="tabular-nums">
                {activeChannel?.memberCount ?? 0}
              </span>
            </button>

            {/* Pinned */}
            <button
              type="button"
              onClick={() => togglePanel("pinned")}
              data-ocid="collab.pinned_button"
              title="Pinned messages"
              className={`hidden md:flex items-center justify-center gap-1 h-7 px-2 rounded-md transition-colors text-xs ${rightPanel === "pinned" ? "bg-[#6264A7] text-white" : "text-[#605e5c] hover:text-[#323130] hover:bg-[#f3f2f1]"}`}
            >
              <Pin className="size-3.5" />
              {pinnedMessages.length > 0 && (
                <span className="tabular-nums">{pinnedMessages.length}</span>
              )}
            </button>

            {/* Channel settings (manager only) */}
            {isManager && activeChannel && activeChannel.section !== "dm" && (
              <button
                type="button"
                onClick={() => setChannelSettings(activeChannel)}
                data-ocid="collab.channel-settings_button"
                title="Channel settings"
                className="hidden md:flex items-center justify-center size-7 rounded-md text-[#605e5c] hover:text-[#323130] hover:bg-[#f3f2f1] transition-colors"
              >
                <Settings className="size-3.5" />
              </button>
            )}
          </div>

          {/* Search panel (drops down inline) */}
          <AnimatePresence>
            {searchOpen && (
              <SearchPanel
                messages={allMessages}
                channelName={activeChannel?.name ?? "channel"}
                onClose={() => setSearchOpen(false)}
                onJump={(id) => {
                  setJumpTo(id);
                  setSearchOpen(false);
                }}
              />
            )}
          </AnimatePresence>
        </div>

        {/* Message area + right panels */}
        <div className="flex-1 flex min-h-0 overflow-hidden">
          {/* Message feed */}
          <div className="flex-1 flex flex-col min-w-0 overflow-hidden bg-white">
            {/* Scrollable messages */}
            <div
              className="flex-1 overflow-y-auto py-2 space-y-0"
              data-ocid="collab-messages.list"
            >
              {allMessages.length === 0 ? (
                <div
                  className="flex flex-col items-center justify-center h-full text-[#a19f9d] py-16"
                  data-ocid="collab-messages.empty_state"
                >
                  <div className="size-16 rounded-2xl bg-[#f3f2f1] flex items-center justify-center mb-4">
                    <MessageSquare className="size-8 opacity-40" />
                  </div>
                  <p className="font-semibold text-sm text-[#605e5c]">
                    {activeChannel?.section !== "dm"
                      ? `Welcome to #${activeChannel?.name}!`
                      : `Start a conversation with ${activeChannel?.dmWith}`}
                  </p>
                  <p className="text-xs mt-1">
                    This is the beginning of this{" "}
                    {activeChannel?.section === "dm"
                      ? "conversation"
                      : "channel"}
                    .
                  </p>
                </div>
              ) : (
                messagesWithDates.map(({ msg, showDate, dateLabel }) => (
                  <div
                    key={msg.id}
                    ref={(el) => {
                      messageRefs.current[msg.id] = el;
                    }}
                    className="transition-colors duration-700"
                  >
                    <MessageRow
                      msg={msg}
                      showDate={showDate}
                      dateLabel={dateLabel}
                      canPin={isManager}
                      isCurrentUser={msg.authorId === (user?.id ?? "me")}
                      onReact={store.toggleReaction}
                      onPin={handlePin}
                      onReply={openThread}
                    />
                  </div>
                ))
              )}
              <div ref={messageEndRef} />
            </div>

            {/* Composition bar — always anchored at bottom */}
            <div className="shrink-0 px-3 py-3 border-t border-gray-200 bg-white">
              {!canPost ? (
                <div className="flex items-center gap-2 px-3 py-2.5 rounded-xl bg-[#faf9f8] text-sm text-[#605e5c] border border-gray-200">
                  <AlertCircle className="size-4 shrink-0 text-amber-500" />
                  <span>
                    Only admins and principals can post in{" "}
                    <span className="font-semibold text-[#323130]">
                      #{activeChannel?.name}
                    </span>
                  </span>
                </div>
              ) : (
                <CompositionBar
                  placeholder={`Message ${activeChannel?.section !== "dm" ? `#${activeChannel?.name}` : (activeChannel?.dmWith ?? "")}…`}
                  onSend={sendMessage}
                />
              )}
            </div>
          </div>

          {/* Right panel — thread/members/pinned */}
          <AnimatePresence>
            {rightPanel === "thread" && threadParent && (
              <ThreadPanel
                parentMsg={threadParent}
                replies={threadReplies}
                onClose={() => {
                  setRightPanel(null);
                  setThreadParent(null);
                }}
                onSend={sendThreadReply}
                onReact={store.toggleReaction}
              />
            )}
            {rightPanel === "members" && (
              <MemberPanel
                memberCount={activeChannel?.memberCount ?? 6}
                onClose={() => setRightPanel(null)}
              />
            )}
            {rightPanel === "pinned" && (
              <PinnedPanel
                pinned={pinnedMessages}
                onClose={() => setRightPanel(null)}
                onUnpin={(id) => {
                  store.unpinItem(id);
                  toast.success("Unpinned");
                }}
              />
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* Modals */}
      <AnimatePresence>
        {newChannelOpen && (
          <NewChannelModal
            onClose={() => setNewChannelOpen(false)}
            onAdd={store.addChannel}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {channelSettings && (
          <ChannelSettingsModal
            channel={channelSettings}
            onClose={() => setChannelSettings(null)}
            onSave={(updates) => {
              toast.success(`#${updates.name ?? channelSettings.name} updated`);
            }}
            onArchive={(id) => {
              toast.success("Channel archived");
              if (activeChannelId === id) setActiveChannelId("ch-general");
            }}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
