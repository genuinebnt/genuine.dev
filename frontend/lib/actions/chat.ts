import type { ChatMode } from "../agent/composer";
import type { Reply } from "../agent/reply";
import type { NamesOf } from "./commands";
import { always, done, NOTHING, type Action } from "./types";

/** The chat on screen: its open conversation and its message box. The composer registers it. */
export type ChatSurface = {
  /** The conversation that is open; null before its first message. */
  conversation: { pinned: boolean; /** The owner paused it. */ paused: boolean; /** An answer is being written, or a message waits. */ going: boolean } | null;
  busy: boolean;
  mode: ChatMode;
  setMode: (mode: ChatMode) => void;
  togglePlanFirst: () => void;
  /** Stops the run that is going; what was queued behind it comes back to the box. */
  stop: () => void;
  newChat: () => void;
  togglePin: () => void;
  /** Pins the last answer to the admin home; null while there is no finished one. */
  pinAnswer: (() => void) | null;
  /** Presses a thumb under an answer, the last finished one when none is named; one that was pressed is taken back. Null while there is none. */
  thumb: ((press: { run?: string; good: boolean }) => void) | null;
  /** Makes the next message a reply to an answer or some words of it, the last finished answer when none is named; null while there is none. */
  reply: ((to: Partial<Reply>) => void) | null;
  setPaused: (paused: boolean) => void;
  copy: () => void;
  archive: () => void;
  remove: () => void;
  download: () => void;
  showHistory: () => void;
  /** Opens the file picker. */
  attach: () => void;
  /** Starts listening. */
  speak: () => void;
};

type ChatAction<Input = Record<string, never>> = Action<ChatSurface, Input>;

const started = ({ conversation }: ChatSurface) => (conversation ? true : "There is no conversation yet.");
const idle = ({ busy }: ChatSurface) => (busy ? "The assistant is still answering." : true);

const setMode: ChatAction<{ mode: ChatMode }> = {
  id: "chat.setMode",
  tier: "T2",
  input: { type: "object", properties: { mode: { type: "string", enum: ["ask", "edit", "auto", "interview"] } }, required: ["mode"], additionalProperties: false },
  enabled: always,
  run: (chat, { mode }) => (chat.setMode(mode), done()),
};

const planFirst: ChatAction = { id: "chat.planFirst", tier: "T2", input: NOTHING, enabled: always, run: (chat) => (chat.togglePlanFirst(), done()) };
const attach: ChatAction = { id: "chat.attach", tier: "T0", input: NOTHING, enabled: always, run: (chat) => (chat.attach(), done()) };
const speak: ChatAction = { id: "chat.speak", tier: "T0", input: NOTHING, enabled: always, run: (chat) => (chat.speak(), done()) };
const newChat: ChatAction = { id: "chat.newChat", tier: "T0", input: NOTHING, enabled: idle, run: (chat) => (chat.newChat(), done()) };
const showHistory: ChatAction = { id: "chat.showHistory", tier: "T0", input: NOTHING, enabled: always, run: (chat) => (chat.showHistory(), done()) };
const download: ChatAction = { id: "chat.download", tier: "T0", input: NOTHING, enabled: started, run: (chat) => (chat.download(), done()) };
const stop: ChatAction = { id: "chat.stop", tier: "T1", input: NOTHING, enabled: ({ busy }) => (busy ? true : "Nothing is running."), run: (chat) => (chat.stop(), done()) };
const pin: ChatAction = { id: "chat.pin", tier: "T1", input: NOTHING, enabled: started, run: (chat) => (chat.togglePin(), done()) };
const pinAnswer: ChatAction = {
  id: "chat.pinAnswer",
  tier: "T1",
  input: NOTHING,
  enabled: (chat) => (chat.pinAnswer ? true : "There is no finished answer yet."),
  run: (chat) => (chat.pinAnswer?.(), done()),
};

const thumb: ChatAction<{ run?: string; good: boolean }> = {
  id: "chat.thumb",
  tier: "T1",
  input: { type: "object", properties: { run: { type: "string" }, good: { type: "boolean" } }, required: ["good"], additionalProperties: false },
  enabled: (chat) => (chat.thumb ? true : "There is no finished answer yet."),
  run: (chat, press) => (chat.thumb?.(press), done()),
};

const reply: ChatAction<{ run?: string; quote?: string }> = {
  id: "chat.reply",
  tier: "T1",
  input: { type: "object", properties: { run: { type: "string" }, quote: { type: "string" } }, additionalProperties: false },
  enabled: (chat) => (chat.reply ? true : "There is no finished answer yet."),
  run: (chat, to) => (chat.reply?.(to), done()),
};

const pause: ChatAction = {
  id: "chat.pause",
  tier: "T1",
  input: NOTHING,
  enabled: ({ conversation }) => (conversation?.going && !conversation.paused ? true : "Nothing is going on in this conversation."),
  run: (chat) => (chat.setPaused(true), done()),
};

const resume: ChatAction = {
  id: "chat.resume",
  tier: "T1",
  input: NOTHING,
  enabled: ({ conversation }) => (conversation?.paused ? true : "This conversation is not paused."),
  run: (chat) => (chat.setPaused(false), done()),
};

const copy: ChatAction = { id: "chat.copy", tier: "T1", input: NOTHING, enabled: started, run: (chat) => (chat.copy(), done()) };
const archive: ChatAction = { id: "chat.archive", tier: "T1", input: NOTHING, enabled: started, run: (chat) => (chat.archive(), done()) };
const remove: ChatAction = { id: "chat.remove", tier: "T3", input: NOTHING, enabled: started, run: (chat) => (chat.remove(), done()) };

/** Every action of the chat. None is a tool: the assistant does not steer the conversation it is in. */
export const CHAT_ACTIONS = { setMode, planFirst, attach, speak, newChat, showHistory, download, stop, pin, pinAnswer, thumb, reply, pause, resume, copy, archive, remove };

type InputOf<A> = A extends { run: (surface: never, input: infer Input, origin: never) => unknown } ? Input : never;
/** What each action of the chat takes, by the action's id. */
export type ChatInputs = { [Key in keyof typeof CHAT_ACTIONS as `chat.${Key}`]: InputOf<(typeof CHAT_ACTIONS)[Key]> };

const about = ["conversation", "assistant", "chat"];

/** What each is called where actions are found by name. The first word is what is typed after `/`. */
export const CHAT_NAMES: NamesOf<ChatInputs> = {
  "chat.setMode": [
    { id: "ask", label: "Ask mode: read and answer only", input: { mode: "ask" } },
    { id: "edit", label: "Edit mode: propose changes for you to allow", input: { mode: "edit" } },
    { id: "auto", label: "Auto mode: apply draft-level changes, each with Undo", input: { mode: "auto" } },
  ],
  "chat.planFirst": [{ id: "plan-first", label: "Ask for a plan before the work, or stop asking", keywords: about }],
  "chat.attach": [{ id: "attach", label: "Attach a picture, a PDF or a text file", keywords: about }],
  "chat.speak": [{ id: "speak", label: "Say it instead of typing it", keywords: ["microphone", "voice", ...about] }],
  "chat.stop": [{ id: "stop", label: "Stop this answer", keys: "esc", keywords: about }],
  "chat.pause": [{ id: "pause", label: "Pause this conversation", sub: "nothing that waits starts", keywords: ["hold", ...about] }],
  "chat.resume": [{ id: "resume", label: "Resume this conversation", keywords: ["go on", ...about] }],
  "chat.copy": [{ id: "copy", label: "Go on in a copy of this conversation", keywords: ["fork", "duplicate", ...about] }],
  "chat.pin": [{ id: "pin", label: "Pin or unpin this conversation", keywords: about }],
  "chat.pinAnswer": [{ id: "pin-answer", label: "Pin this answer to your home", sub: "to ask it again there", keywords: ["card", "question", ...about] }],
  "chat.thumb": [
    { id: "good", label: "Thumbs up for the last answer", sub: "again takes it back", input: { good: true }, keywords: ["like", "good answer", "rate", ...about] },
    { id: "not-good", label: "Thumbs down for the last answer", sub: "then say why, such as This was wrong", input: { good: false }, keywords: ["dislike", "wrong", "bad", "rate", ...about] },
  ],
  "chat.reply": [{ id: "reply", label: "Reply to the last answer", sub: "or select some words of any answer", keywords: ["quote", "answer", ...about] }],
  "chat.archive": [{ id: "archive", label: "Archive this conversation", keywords: about }],
  "chat.remove": [{ id: "delete", label: "Delete this conversation", sub: "kept for 30 days", keywords: ["remove", ...about] }],
  "chat.download": [{ id: "export", label: "Download this conversation as Markdown", keywords: about }],
  "chat.showHistory": [{ id: "history", label: "Show your conversations", keywords: about }],
  "chat.newChat": [{ id: "new", label: "Start a new conversation", keywords: about }],
};
