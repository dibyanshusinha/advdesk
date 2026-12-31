/** Conversation-only application shell: home, chat, the matter brief and the dialogs chat needs. */
import { useEffect } from "react";
import { useWorkspace } from "./workspace-context.jsx";
import { SiteHeader } from "../components/SiteHeader.jsx";
import { Toolbar } from "../components/Toolbar.jsx";
import { WorkspaceDialogs } from "../components/WorkspaceDialogs.jsx";
import { HomePage } from "../pages/HomePage.jsx";
import { MatterPage } from "../pages/MatterPage.jsx";
import { ConversationPage } from "../pages/ConversationPage.jsx";
export function App() {
  const { state: s, actions: a } = useWorkspace();
  useEffect(() => {
    document.body.classList.toggle("reduce-motion", s.preferences.motion);
    return () => document.body.classList.remove("reduce-motion");
  }, [s.preferences.motion]);
  useEffect(() => {
    document.documentElement.lang =
      s.preferences.language === "hindi" ? "hi" : "en";
  }, [s.preferences.language]);
  return (
    <main className="app">
      <SiteHeader
        home="./"
        directory={import.meta.env.DIRECTORY_PAGE}
        current="case"
        onHome={() => a.navigate("welcome")}
      />
      <Toolbar />
      <HomePage />
      <ConversationPage key={s.currentWorkingId} />
      <MatterPage />
      <WorkspaceDialogs key={s.dialog || "closed"} />
    </main>
  );
}
