/**
 * Conversation state and actions shared by typed chat and voice.
 * The server keeps original text; browser storage lets the active conversation
 * recover after reload. Request IDs and revisions make retry safe.
 */
import { defaultLanguage } from "../voice/languages.js";
import { api } from "../../shared/api.js";
import { readLocal } from "../../shared/storage.js";
import { createVoiceController } from "../voice/voice-controller.js";
import { keepTurn, restoreSession, snapshot, userText } from "./session.js";
import { prepareFile } from "./attachments.js";

// Keep in step with backend/features/conversation/conversation.js.
const USER_TURN_MAX = 12000;
const MAX_ATTACHMENTS_PER_TURN = 8;
const MAX_TURNS = 400;
const MAX_CONVERSATION_CHARS = 1000000;

export function createWorkspace() {
  let saved;
  try {
    saved = JSON.parse(
      sessionStorage.getItem("advdesk-conversation") || "null",
    );
  } catch {
    /* Open even if cached JSON is damaged. */
  }
  const restored = restoreSession(saved || {});
  // The advocate pages link back to "#matter".
  const toMatter = location.hash === "#matter";
  if (toMatter) history.replaceState(null, "", location.pathname);
  const preferences = readLocal("advdesk-preferences", {});
  // Hinglish was briefly a choice of its own; Hindi now covers it.
  if (preferences.language === "hinglish") preferences.language = "hindi";
  let state = {
    ...restored,
    page: !saved?.turns?.length
      ? "welcome"
      : toMatter && restored.matter
        ? "matter"
        : "conversation",
    preferences: {
      voice: true,
      motion: matchMedia("(prefers-reduced-motion: reduce)").matches,
      language: defaultLanguage(),
      ...preferences,
    },
    status: "Tap the orb to speak or type below",
    voiceMode: "ready",
    listening: false,
    liveTranscript: "",
    voiceConsent: readLocal("advdesk-voice-consent", false) === true,
    retentionDays: 30,
    attachmentsEnabled: false,
    // AdvDesk's own voice: off, loading, ready or unavailable.
    ownVoice: "off",
    ownVoicePercent: 0,
    voiceWaiting: false,
    uploading: false,
    sendAnswer: false,
    dialog: null,
    conflictAccount: null,
    editIndex: null,
    busy: false,
    retry: false,
    // Which version of the matter is being written: english, hindi or none.
    matterBusy: "",
    matterError: "",
  };
  const listeners = new Set();
  let request,
    matterRequest,
    version = 0,
    disposed = false,
    storageFailed = false;
  const get = () => state;
  function update(patch) {
    if (disposed) return;
    state = { ...state, ...patch };
    listeners.forEach((listener) => listener());
  }
  function persist() {
    try {
      sessionStorage.setItem(
        "advdesk-conversation",
        JSON.stringify(snapshot(state)),
      );
      storageFailed = false;
    } catch {
      storageFailed = true;
      update({
        status: "Could not preserve this conversation. Keep this tab open.",
      });
    }
  }
  function cancel() {
    request?.abort();
    request = null;
    update({ busy: false });
  }
  // Pause voice only. A reply already on its way keeps coming: playing a message,
  // opening a menu or going Home must not silently drop it.
  function stop() {
    voice.stop();
  }
  // The unanswered pendingRequest is kept so the next request can supersede it.
  function replaceTurns(turns) {
    version++;
    const statements = userText(turns);
    // A brief written before the person's account changed no longer covers it all.
    const changed =
      JSON.stringify(statements) !== JSON.stringify(state.statements);
    update({
      turns,
      statements,
      ...(state.matter && changed
        ? { matter: { ...state.matter, stale: true } }
        : {}),
    });
    persist();
  }
  function loadSaved(value, { sameText = false } = {}) {
    const turns = value.turns.map(keepTurn);
    const answered = Boolean(value.reply) && turns.at(-1)?.role === "user";
    if (answered) turns.push({ role: "assistant", content: value.reply });
    const unanswered = turns.at(-1)?.role === "user";
    replaceTurns(turns);
    update({
      serverRevision: value.revision,
      // A reload keeps its request ID only if the text is unchanged, so the
      // server can hand back the same reply instead of starting another.
      pendingRequest:
        sameText && unanswered && !answered ? state.pendingRequest : null,
      dialog: null,
      conflictAccount: null,
      retry: unanswered,
      status: unanswered
        ? "No reply was received. Retry to get one."
        : "Your turn · Speak or type",
      voiceMode: "paused",
    });
    persist();
    // Collect a reply the server is still preparing, or was preparing at reload.
    if (unanswered && state.pendingRequest) respond();
  }
  // Only apply a response if it still belongs to this request and conversation.
  async function respond() {
    if (!state.turns.some((turn) => turn.role === "user")) return;
    cancel();
    voice.beginResponse();
    const controller = new AbortController();
    request = controller;
    const editVersion = version,
      target = state.currentWorkingId;
    const signal = AbortSignal.any([
      controller.signal,
      AbortSignal.timeout(190000),
    ]);
    const current = () =>
      !disposed &&
      !controller.signal.aborted &&
      request === controller &&
      target === state.currentWorkingId;
    update({
      busy: true,
      voiceMode: "processing",
      status: "Thinking…",
      retry: false,
    });
    try {
      if (!state.sessionId) {
        const result = await api("/session", { method: "POST", signal });
        if (!current()) return;
        update({
          sessionId: result.sessionId,
          serverRevision: result.revision,
          pendingRequest: null,
        });
      }
      const fingerprint = JSON.stringify(state.turns);
      const previous = state.pendingRequest;
      if (previous?.fingerprint !== fingerprint)
        update({
          // A new request replaces the last unanswered one from this tab, so the
          // server does not mistake it for a change made in another tab.
          pendingRequest: {
            id: crypto.randomUUID(),
            expectedRevision: previous
              ? previous.expectedRevision
              : state.serverRevision,
            supersedes: previous?.id,
            fingerprint,
          },
        });
      persist();
      const result = await api("", {
        signal,
        body: {
          sessionId: state.sessionId,
          turns: state.turns,
          language: state.preferences.language,
          requestId: state.pendingRequest.id,
          expectedRevision: state.pendingRequest.expectedRevision,
          ...(state.pendingRequest.supersedes
            ? { supersedes: state.pendingRequest.supersedes }
            : {}),
        },
      });
      if (!current() || editVersion !== version) return;
      update({
        turns: [...state.turns, { role: "assistant", content: result.reply }],
        serverRevision: result.revision,
        pendingRequest: null,
        busy: false,
      });
      persist();
      voice.finishResponse(result.reply);
    } catch (error) {
      if (!current()) return;
      if (
        error.code === "REVISION_CONFLICT" ||
        error.code === "REQUEST_REUSED"
      ) {
        try {
          const value = await api("/session/" + state.sessionId, { signal });
          if (current())
            update({ conflictAccount: value, dialog: "revision-conflict" });
        } catch {
          /* Retain local text if comparison cannot load. */
        }
      }
      if (!current()) return;
      if (error.status === 410)
        update({
          sessionId: null,
          serverRevision: 0,
          pendingRequest: null,
          attachments: [],
        });
      update({
        retry: true,
        voiceMode: "paused",
        status:
          error.name === "TimeoutError"
            ? "The response took too long. Your text is retained; retry."
            : error.message,
      });
      persist();
    } finally {
      if (request === controller) {
        request = null;
        update({ busy: false });
      }
    }
  }
  // Run one matter request at a time; `apply` gets the result if it is still wanted.
  async function requestMatter(busy, path, body, apply) {
    if (state.matterBusy || !state.sessionId) return;
    const controller = new AbortController();
    matterRequest = controller;
    update({ matterBusy: busy, matterError: "" });
    try {
      const result = await api(`/session/${state.sessionId}/matter${path}`, {
        body,
        signal: AbortSignal.any([
          controller.signal,
          AbortSignal.timeout(190000),
        ]),
      });
      if (matterRequest !== controller) return;
      apply(result);
      persist();
      return true;
    } catch (error) {
      if (matterRequest === controller)
        update({
          matterError:
            error.name === "TimeoutError"
              ? "The matter took too long to write. Try again."
              : error.message,
        });
    } finally {
      if (matterRequest === controller) {
        matterRequest = null;
        update({ matterBusy: "" });
      }
    }
  }
  // Write both versions from the conversation as it stands now, replacing any earlier ones.
  async function writeMatter() {
    const startedAt = version;
    const written = await requestMatter(
      "english",
      "",
      { turns: state.turns },
      ({ matter }) =>
        update({
          matter: {
            text: matter,
            created: Date.now(),
            stale: version !== startedAt,
          },
        }),
    );
    if (written) await matchMatter();
  }
  // Make the other version say the same as the one written or corrected last.
  async function matchMatter() {
    const { matter } = state;
    if (!matter) return;
    const fromHindi = matter.corrected === "hindi";
    await requestMatter(
      fromHindi ? "english" : "hindi",
      "/translation",
      {
        text: fromHindi ? matter.hindi : matter.text,
        to: fromHindi ? "english" : "hindi",
      },
      (result) =>
        update({
          matter: {
            ...state.matter,
            [fromHindi ? "text" : "hindi"]: result.matter,
            corrected: null,
            missing: result.missing,
          },
        }),
    );
  }
  function cancelMatter() {
    const running = matterRequest;
    matterRequest = null;
    running?.abort();
    update({ matterBusy: "", matterError: "" });
  }
  // Upload picked photos (or frames from a video) so the next message can refer to them.
  async function attach(files) {
    if (!files.length || state.uploading) return;
    update({ uploading: true, status: "Adding your photos…" });
    try {
      if (!state.sessionId) {
        const result = await api("/session", { method: "POST" });
        update({
          sessionId: result.sessionId,
          serverRevision: result.revision,
          pendingRequest: null,
        });
      }
      for (const file of files) {
        const uploads = await prepareFile(file);
        if (
          state.attachments.length + uploads.length >
          MAX_ATTACHMENTS_PER_TURN
        )
          throw new Error(
            "That is as many photos as one message can hold. Send these first.",
          );
        for (const upload of uploads) {
          const { fileId } = await api(`/session/${state.sessionId}/files`, {
            body: upload,
          });
          update({
            attachments: [
              ...state.attachments,
              { id: fileId, name: upload.name },
            ],
          });
          persist();
        }
      }
      update({
        page: "conversation",
        status: "Photos added. Add a note if you like, then send.",
      });
    } catch (error) {
      update({ status: error.message || "Could not add that file." });
    } finally {
      update({ uploading: false });
    }
  }
  function add(text, { fromVoice = false, append = false } = {}) {
    text = text.trim();
    const attachments = state.attachments.map((file) => file.id);
    if (!text && !attachments.length) return false;
    if (text.length > USER_TURN_MAX) {
      update({ status: "This message is too long. Split it into parts." });
      return false;
    }
    if (
      state.turns.reduce((n, turn) => n + turn.content.length, 0) +
        text.length >
        MAX_CONVERSATION_CHARS ||
      state.turns.length >= MAX_TURNS - 1
    ) {
      stop();
      update({
        status:
          "This conversation is full. Start a new conversation to continue.",
      });
      return false;
    }
    cancel();
    const turns = [...state.turns];
    const last = turns.at(-1);
    if (fromVoice && append && last?.role === "user") {
      if (last.content.length + text.length + 1 > USER_TURN_MAX) {
        update({ status: "Send this answer before continuing." });
        return false;
      }
      const joined = [...(last.attachments || []), ...attachments];
      if (joined.length > MAX_ATTACHMENTS_PER_TURN) {
        update({ status: "Send this answer before adding more photos." });
        return false;
      }
      turns[turns.length - 1] = {
        role: "user",
        content: last.content ? last.content + " " + text : text,
        ...(joined.length ? { attachments: joined } : {}),
      };
    } else
      turns.push({
        role: "user",
        content: text,
        ...(attachments.length ? { attachments } : {}),
      });
    replaceTurns(turns);
    update({ page: "conversation", sendAnswer: false, attachments: [] });
    persist();
    if (!fromVoice) respond();
    return true;
  }
  const voice = createVoiceController({ get, update, add, respond });
  const actions = {
    add,
    attach,
    removeAttachment(id) {
      update({ attachments: state.attachments.filter((f) => f.id !== id) });
      persist();
    },
    respond,
    stop,
    navigate(page) {
      stop();
      update({ page });
    },
    newConversation() {
      stop();
      if (state.turns.length) update({ dialog: "new-conversation" });
      else actions.confirmNewConversation();
    },
    // Delete the previous conversation from the server: nothing else can reach it.
    confirmNewConversation() {
      stop();
      cancel();
      cancelMatter();
      const previous = state.sessionId;
      version++;
      update({
        ...restoreSession(),
        page: "conversation",
        retry: false,
        dialog: "language",
        status: "Tap the orb to speak or type below",
      });
      persist();
      if (previous)
        api("/session/" + previous, { method: "DELETE" }).catch(() => {
          /* Unreachable sessions still expire after the retention period. */
        });
    },
    // The first step of a new conversation.
    startIn(language) {
      actions.preference("language", language);
      update({ dialog: null });
    },
    // Open the brief, writing it first if there is none yet.
    openMatter() {
      stop();
      update({ page: "matter" });
      if (!state.matter) writeMatter();
    },
    writeMatter,
    matchMatter,
    editMatter(language, text) {
      update({
        matter: {
          ...state.matter,
          [language === "hindi" ? "hindi" : "text"]: text,
          corrected: language,
        },
      });
      persist();
    },
    resume() {
      update({ page: "conversation" });
    },
    setDialog(dialog) {
      update({ dialog });
    },
    preference(key, value) {
      update({ preferences: { ...state.preferences, [key]: value } });
      try {
        localStorage.setItem(
          "advdesk-preferences",
          JSON.stringify(state.preferences),
        );
      } catch {
        /* Voice remains usable without storage. */
      }
      voice.preferenceChanged(key);
    },
    microphone() {
      voice.toggle();
    },
    allowVoice() {
      voice.allow();
    },
    sendAnswer() {
      stop();
      update({ sendAnswer: false });
      respond();
    },
    play(text) {
      stop();
      voice.speak(text);
    },
    resolveConflict(useSaved) {
      const value = state.conflictAccount;
      if (!value) return;
      stop();
      cancel();
      if (useSaved) loadSaved(value);
      else {
        update({
          serverRevision: value.revision,
          pendingRequest: null,
          conflictAccount: null,
          dialog: null,
        });
        persist();
        respond();
      }
    },
    editStatement(index) {
      stop();
      update({ editIndex: index, dialog: "edit-dialog" });
    },
    saveCorrection(text) {
      text = text.trim();
      if (!text || text.length > USER_TURN_MAX) return;
      let seen = -1;
      const index = state.turns.findIndex(
        (turn) => turn.role === "user" && ++seen === state.editIndex,
      );
      if (index < 0) return;
      // Later assistant replies refer to superseded text; regenerate them from the correction.
      const turns = state.turns
        .map((turn, i) => (i === index ? { ...turn, content: text } : turn))
        .filter((turn, i) => turn.role === "user" || i < index);
      replaceTurns(turns);
      update({ editIndex: null, dialog: null });
      respond();
    },
    deleteMessage(index) {
      stop();
      cancel();
      const removed = state.turns[index];
      if (!removed) return;
      const turns = state.turns.filter(
        (turn, i) =>
          i !== index &&
          (removed.role !== "user" || turn.role === "user" || i < index),
      );
      replaceTurns(turns);
      update({
        status: "Message removed from this conversation",
        retry: false,
      });
      if (turns.some((turn) => turn.role === "user")) respond();
    },
  };
  return {
    getSnapshot: get,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    actions,
    mount() {
      disposed = false;
      const controller = new AbortController();
      api("/settings", { signal: controller.signal })
        .then(({ retentionDays, attachments }) => {
          if (disposed) return;
          if (retentionDays) update({ retentionDays });
          update({ attachmentsEnabled: attachments === true });
        })
        .catch(() => {
          /* The consent text falls back to the default period. */
        });
      // Recover a reply accepted by the server even if the browser closed before receiving it.
      if (state.sessionId) {
        const target = state.currentWorkingId,
          editVersion = version;
        api("/session/" + state.sessionId, { signal: controller.signal })
          .then((value) => {
            if (
              disposed ||
              target !== state.currentWorkingId ||
              editVersion !== version ||
              request
            )
              return;
            const local = state.turns
              .filter((turn) => turn.role === "user")
              .map((turn) => turn.content);
            const remote = value.turns
              .filter((turn) => turn.role === "user")
              .map((turn) => turn.content);
            if (JSON.stringify(local) === JSON.stringify(remote))
              loadSaved(value, { sameText: true });
            else
              update({ conflictAccount: value, dialog: "revision-conflict" });
          })
          .catch((error) => {
            if (!controller.signal.aborted && error.status === 410) {
              update({
                sessionId: null,
                serverRevision: 0,
                pendingRequest: null,
                attachments: [],
              });
              persist();
            }
          });
      }
      const beforeUnload = (event) => {
        stop();
        persist();
        if (storageFailed && state.turns.length) {
          event.preventDefault();
          event.returnValue = "";
        }
      };
      const visibility = () => voice.visibility();
      window.addEventListener("beforeunload", beforeUnload);
      window.addEventListener("pagehide", stop);
      document.addEventListener("visibilitychange", visibility);
      return () => {
        controller.abort();
        stop();
        cancel();
        cancelMatter();
        disposed = true;
        window.removeEventListener("beforeunload", beforeUnload);
        window.removeEventListener("pagehide", stop);
        document.removeEventListener("visibilitychange", visibility);
      };
    },
  };
}
