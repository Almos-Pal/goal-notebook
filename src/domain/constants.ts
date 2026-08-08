export const GOAL_COUNT = 6;
export const STAKE_HUF = 2500;
export const MAX_DAILY_PENALTY_HUF = GOAL_COUNT * STAKE_HUF;
export const TIMEZONE = 'Europe/Budapest';
export const CURRENCY = 'HUF';
export const SINK_LABEL = 'OTP Persely';

/** Grace minutes after midnight before enforcement (0 = strict midnight). */
export const GRACE_MINUTES = 0;

export const ENABLE_DEBUG_CHECKS =
  typeof __DEV__ !== 'undefined' ? __DEV__ : process.env.NODE_ENV !== 'production';
