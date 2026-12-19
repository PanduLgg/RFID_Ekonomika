import { useCallback, useRef, useState } from 'react';

/**
 * Synchronous ref + React state lock to prevent double-clicks, rapid double-Enter,
 * and same-tick duplicate triggers on both sync and async actions.
 *
 * Always releases the lock in `finally` (with an optional cooldown in ms for fast
 * synchronous actions like exports, print dialogs, or localStorage writes).
 */
export function useActionLock(cooldownMs = 0) {
  const lockRef = useRef(false);
  const [isLocked, setIsLocked] = useState(false);

  const runLocked = useCallback(
    async <T,>(fn: () => T | Promise<T>): Promise<T | undefined> => {
      if (lockRef.current) return undefined;
      lockRef.current = true;
      setIsLocked(true);
      try {
        return await fn();
      } finally {
        if (cooldownMs > 0) {
          window.setTimeout(() => {
            lockRef.current = false;
            setIsLocked(false);
          }, cooldownMs);
        } else {
          lockRef.current = false;
          setIsLocked(false);
        }
      }
    },
    [cooldownMs]
  );

  return {
    isLocked,
    lockRef,
    runLocked,
  };
}

/**
 * Per-key synchronous ref + React state lock for list/table row actions
 * (e.g., cancelling a specific ticket, kicking a session, toggling row status).
 */
export function useKeyedActionLock(cooldownMs = 0) {
  const lockedKeysRef = useRef<Set<string>>(new Set());
  const [lockedKeys, setLockedKeys] = useState<Set<string>>(() => new Set());

  const isKeyLocked = useCallback(
    (key: string) => lockedKeys.has(key),
    [lockedKeys]
  );

  const runKeyLocked = useCallback(
    async <T,>(key: string, fn: () => T | Promise<T>): Promise<T | undefined> => {
      if (lockedKeysRef.current.has(key)) return undefined;
      lockedKeysRef.current.add(key);
      setLockedKeys(new Set(lockedKeysRef.current));
      try {
        return await fn();
      } finally {
        const release = () => {
          lockedKeysRef.current.delete(key);
          setLockedKeys(new Set(lockedKeysRef.current));
        };
        if (cooldownMs > 0) {
          window.setTimeout(release, cooldownMs);
        } else {
          release();
        }
      }
    },
    [cooldownMs]
  );

  return {
    isKeyLocked,
    lockedKeysRef,
    runKeyLocked,
  };
}
