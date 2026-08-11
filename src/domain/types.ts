export type GoalStatus = 'pending' | 'done' | 'missed';
export type CaptureType = 'plan' | 'proof';
export type TransferStatus = 'pending' | 'succeeded' | 'failed';
export type MoneyMode = 'dry_run' | 'live';
export type VisionProvider = 'openai' | 'gemini';

export type Goal = {
  id: string;
  position: number; // 1–6
  text: string;
  status: GoalStatus;
  completedAt?: string;
  completedVia?: 'proof' | 'debug';
};

export type Capture = {
  id: string;
  type: CaptureType;
  /** Local file URI or signed HTTPS URL from Storage. */
  uri: string;
  createdAt: string;
  rawOcrJson?: string;
  /** Path inside Supabase Storage bucket `captures`. */
  storagePath?: string;
};

export type DayPlan = {
  id: string;
  /** YYYY-MM-DD in Europe/Budapest */
  date: string;
  goals: Goal[];
  planCaptureId?: string;
  proofCaptureId?: string;
  enforcedAt?: string;
};

export type Transfer = {
  id: string;
  goalId: string;
  dayPlanId: string;
  date: string;
  amount: number;
  currency: 'HUF';
  provider: 'dry_run' | 'persely';
  providerRef: string;
  status: TransferStatus;
  idempotencyKey: string;
  createdAt: string;
};

export type Settings = {
  moneyMode: MoneyMode;
  killSwitch: boolean;
  stakeHuf: number;
  perselyLabel: string;
  enableDebugChecks: boolean;
  /** Daily local pushes at 17:00 and 20:00 Europe/Budapest. */
  eveningReminders: boolean;
  /** Local notification at 00:00 Europe/Budapest (no Apple Push / aps-environment needed). */
  midnightReminder: boolean;
  /** What accepted friends see about your today plan. */
  friendsGoalVisibility: 'count_only' | 'full_text';
  visionProvider: VisionProvider;
  /** Stored on-device only. Never commit. */
  visionApiKey: string;
};
