import { env } from '../config/env.js';

const MAX_TRACKED_KEYS = 10_000;

/**
 * In-memory sliding-window rate limiter to protect /api/auth/login from brute-force attacks.
 * Tracks failures per (clientIp + email) and per clientIp (with a higher threshold).
 */
export class LoginRateLimiter {
  private readonly maxAttemptsPerAccount: number;
  private readonly maxAttemptsPerIp: number;
  private readonly windowSeconds: number;
  private readonly attempts = new Map<string, number[]>();

  constructor(maxAttemptsPerAccount = env.loginMaxAttempts, windowMinutes = env.loginWindowMinutes) {
    this.maxAttemptsPerAccount = Math.max(1, maxAttemptsPerAccount);
    this.maxAttemptsPerIp = Math.max(this.maxAttemptsPerAccount * 3, 15);
    this.windowSeconds = Math.max(60, windowMinutes * 60);
  }

  getRetryAfterSeconds(clientIp: string, email: string): number {
    const now = Math.floor(Date.now() / 1000);
    const accountWait = this.checkKey(this.accountKey(clientIp, email), this.maxAttemptsPerAccount, now);
    const ipWait = this.checkKey(this.ipKey(clientIp), this.maxAttemptsPerIp, now);
    return Math.max(accountWait, ipWait);
  }

  recordFailure(clientIp: string, email: string): void {
    const now = Math.floor(Date.now() / 1000);
    this.evictIfNeeded(now);
    this.recordKey(this.accountKey(clientIp, email), now);
    this.recordKey(this.ipKey(clientIp), now);
  }

  recordSuccess(clientIp: string, email: string): void {
    this.attempts.delete(this.accountKey(clientIp, email));
  }

  reset(): void {
    this.attempts.clear();
  }

  private checkKey(key: string, limit: number, now: number): number {
    const list = this.attempts.get(key);
    if (!list) return 0;
    this.prune(list, now);
    if (list.length < limit) return 0;
    const oldest = list[0];
    if (oldest === undefined) return 0;
    return Math.max(1, oldest + this.windowSeconds - now);
  }

  private recordKey(key: string, now: number): void {
    let list = this.attempts.get(key);
    if (!list) {
      list = [];
      this.attempts.set(key, list);
    }
    this.prune(list, now);
    list.push(now);
  }

  private prune(list: number[], now: number): void {
    const cutoff = now - this.windowSeconds;
    while (list.length > 0 && list[0] <= cutoff) {
      list.shift();
    }
  }

  private evictIfNeeded(now: number): void {
    if (this.attempts.size < MAX_TRACKED_KEYS) return;
    for (const [key, list] of this.attempts.entries()) {
      this.prune(list, now);
      if (list.length === 0) {
        this.attempts.delete(key);
      }
    }
  }

  private accountKey(clientIp: string, email: string): string {
    const ip = clientIp ? clientIp.trim() : 'unknown';
    const normEmail = email ? email.trim().toLowerCase() : '';
    return `acct:${ip}|${normEmail}`;
  }

  private ipKey(clientIp: string): string {
    const ip = clientIp ? clientIp.trim() : 'unknown';
    return `ip:${ip}`;
  }
}

export const loginRateLimiter = new LoginRateLimiter();
