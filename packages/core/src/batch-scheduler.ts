export interface BatchScheduler {
  flush: () => void;
  schedule: () => void;
}

/**
 * Coalesce work that arrives in a short window into one flush. `schedule` starts
 * one timer until it runs or `flush` is called explicitly.
 */
export const createBatchScheduler = (
  delayMs: number,
  onFlush: () => void,
): BatchScheduler => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const flush = () => {
    if (timer !== undefined) {
      clearTimeout(timer);
      timer = undefined;
    }
    onFlush();
  };
  return {
    schedule: () => {
      timer ??= setTimeout(flush, delayMs);
    },
    flush,
  };
};
