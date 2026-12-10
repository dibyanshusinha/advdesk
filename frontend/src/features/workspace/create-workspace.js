/**
 * Conversation state and actions shared by typed chat and voice.
 * The server keeps original text; browser storage lets the active conversation
 * recover after reload. Request IDs and revisions make retry safe.
 */
import { api } from "../../shared/api.js";
import { readLocal } from "../../shared/storage.js";
import { createVoiceController } from "../voice/voice-controller.js";
import { restoreSession, snapshot, userText } from "./session.js";

export function createWorkspace() {
  let saved;
  try {
    saved = JSON.parse(
      sessionStorage.getItem("advdesk-conversation") || "null",
    );
  } catch {
    /* Open even if cached JSON is damaged. */
  }
  let state = {
    ...restoreSession(saved || {}),
    page: saved?.turns?.length ? "conversation" : "welcome",
    preferences: {
      voice: true,
      motion: matchMedia("(prefers-reduced-motion: reduce)").matches,
      ...readLocal("advdesk-preferences", {}),
    },
    status: "Tap the orb to speak or type below",
    voiceMode: "ready",
    listening: false,
    liveTranscript: "",
    voiceConsent: false,
    sendAnswer: false,
    dialog: null,
    conflictAccount: null,
    editIndex: null,
    busy: false,
    retry: false,
  };
  const listeners = new Set();
  let request,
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
  function stop() {
    cancel();
    voice.stop();
  }
  function replaceTurns(turns) {
    version++;
    update({ turns, statements: userText(turns), pendingRequest: null });
    persist();
  }
  function loadSaved(value) {
    const turns = value.turns.map(({ role, content }) => ({ role, content }));
    if (value.reply && turns.at(-1)?.role === "user")
      turns.push({ role: "assistant", content: value.reply });
    replaceTurns(turns);
    update({
      serverRevision: value.revision,
      dialog: null,
      conflictAccount: null,
      retry: false,
      status: "Your turn · Speak or type",
      voiceMode: "paused",
    });
    persist();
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
      AbortSignal.timeout(65000),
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
      if (state.pendingRequest?.fingerprint !== fingerprint)
        update({
          pendingRequest: {
            id: crypto.randomUUID(),
            expectedRevision: state.serverRevision,
            fingerprint,
          },
        });
      persist();
      const result = await api("", {
        signal,
        body: {
          sessionId: state.sessionId,
          turns: state.turns,
          requestId: state.pendingRequest.id,
          expectedRevision: state.pendingRequest.expectedRevision,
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
        update({ sessionId: null, serverRevision: 0, pendingRequest: null });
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
  function add(text, { fromVoice = false, append = false } = {}) {
    text = text.trim();
    if (!text) return false;
    if (
      text.length > 12000 ||
      state.turns.reduce((n, turn) => n + turn.content.length, 0) +
        text.length >
        40000 ||
      state.turns.length >= 99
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
    if (fromVoice && append && turns.at(-1)?.role === "user") {
      if (turns.at(-1).content.length + text.length + 1 > 12000) {
        update({ status: "Send this answer before continuing." });
        return false;
      }
      turns[turns.length - 1] = {
        role: "user",
        content: turns.at(-1).content + " " + text,
      };
    } else turns.push({ role: "user", content: text });
    replaceTurns(turns);
    update({ page: "conversation", sendAnswer: false });
    if (!fromVoice) respond();
    return true;
  }
  const voice = createVoiceController({ get, update, add, respond });
  const actions = {
    add,
    respond,
    stop,
    navigate(page) {
      stop();
      update({ page });
    },
    newMatter() {
      stop();
      version++;
      update({
        ...restoreSession(),
        page: "conversation",
        retry: false,
        dialog: null,
        status: "Tap the orb to speak or type below",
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
      voice.preferenceChanged();
    },
    microphone() {
      cancel();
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
      if (!text || text.length > 12000) return;
      let seen = -1;
      const index = state.turns.findIndex(
        (turn) => turn.role === "user" && ++seen === state.editIndex,
      );
      if (index < 0) return;
      // Later assistant replies refer to superseded text; regenerate them from the correction.
      const turns = state.turns
        .map((turn, i) =>
          i === index ? { role: "user", content: text } : turn,
        )
        .filter((turn, i) => turn.role === "user" || i < index);
      replaceTurns(turns);
      update({ editIndex: null, dialog: null });
      respond();
    },
    deleteMessage(index) {
      stop();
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
              loadSaved(value);
            else
              update({ conflictAccount: value, dialog: "revision-conflict" });
          })
          .catch((error) => {
            if (!controller.signal.aborted && error.status === 410) {
              update({
                sessionId: null,
                serverRevision: 0,
                pendingRequest: null,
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
        disposed = true;
        window.removeEventListener("beforeunload", beforeUnload);
        window.removeEventListener("pagehide", stop);
        document.removeEventListener("visibilitychange", visibility);
      };
    },
  };
}
