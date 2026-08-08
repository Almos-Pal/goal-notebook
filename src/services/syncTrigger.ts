let timer: ReturnType<typeof setTimeout> | null = null;

/** Debounced cloud sync after local mutations (when signed in). */
export function scheduleCloudSync(delayMs = 900): void {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    timer = null;
    void import('../store/authStore')
      .then(({ useAuthStore }) => {
        const { session, syncNow } = useAuthStore.getState();
        if (!session) return;
        return syncNow();
      })
      .catch(() => {
        /* surfaced via lastSyncError */
      });
  }, delayMs);
}
