import { createContext, useContext, useEffect, useReducer, useRef, useMemo, useCallback } from 'react';
import { reducer } from './reducer.js';
import { loadState, saveState, STORAGE_KEY } from '../lib/storage.js';

const Ctx = createContext(null);

export function StoreProvider({ children }) {
  const [state, dispatch] = useReducer(reducer, undefined, loadState);
  const first = useRef(true);

  // Persist on every change.
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    saveState(state);
  }, [state]);

  // Ask the browser not to evict our data (helps on iOS / low-storage devices).
  useEffect(() => {
    navigator.storage?.persist?.().catch(() => {});
  }, []);

  // Keep several open tabs/windows in sync.
  useEffect(() => {
    const onStorage = (e) => {
      if (e.key === STORAGE_KEY) dispatch({ type: 'REPLACE', state: loadState() });
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const setStatus = useCallback(
    (day, pid, status) => dispatch({ type: 'SET_STATUS', day, pid, status, at: Date.now() }),
    [],
  );

  const value = useMemo(() => ({ state, dispatch, setStatus }), [state, setStatus]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useStore = () => useContext(Ctx);
