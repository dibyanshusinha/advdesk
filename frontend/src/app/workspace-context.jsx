/**
 * Bridge the framework-independent workspace store into React.
 * Create one store per provider and subscribe components to immutable state snapshots.
 */
import {
  createContext,
  useContext,
  useEffect,
  useState,
  useSyncExternalStore,
} from "react";
import { createWorkspace } from "../features/workspace/create-workspace.js";

const WorkspaceContext = createContext(null);

export function WorkspaceProvider({ children }) {
  const [store] = useState(createWorkspace);
  useEffect(() => store.mount(), [store]);
  return (
    <WorkspaceContext.Provider value={store}>
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace() {
  const store = useContext(WorkspaceContext);
  if (!store) throw new Error("WorkspaceProvider is required");
  const state = useSyncExternalStore(store.subscribe, store.getSnapshot);
  return { state, actions: store.actions };
}
