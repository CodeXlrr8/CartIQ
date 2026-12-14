export interface Cache<T> {
  get(key: string): Promise<T | undefined>;
  set(key: string, value: T, ttlMs: number): Promise<void>;
}

export class MemoryCache<T> implements Cache<T> {
  private entries = new Map<string,{value:T; expires:number}>();
  async get(key: string) {
    const entry = this.entries.get(key);
    if (entry && entry.expires > Date.now()) return entry.value;
    this.entries.delete(key);
  }
  async set(key: string, value:T, ttlMs:number) {
    if (this.entries.size >= 1024 && !this.entries.has(key))
      this.entries.delete(this.entries.keys().next().value!);
    this.entries.set(key,{value,expires:Date.now()+ttlMs});
  }
}

export class QuotaReached extends Error {}

export function searchLimit() {
  const configured = process.env.LIVE_MONTHLY_BUDGET?.trim() || "250";
  const budget = Number(configured);
  return Number.isSafeInteger(budget) && budget >= 0 ? Math.floor(budget * 0.8) : 0;
}

export interface UsageSnapshot { used: number; limit: number; month: string }
export interface UsageTracker {
  recordSearch(at: Date): Promise<void>;
  /** Current month consumption for the sidebar budget meter. */
  usage?(at?: Date): Promise<UsageSnapshot>;
}
export class MemoryUsageTracker implements UsageTracker {
  private month = "";
  private count = 0;
  async recordSearch(at: Date) {
    const month = at.toISOString().slice(0,7);
    if (this.month !== month) { this.month = month; this.count = 0; }
    if (this.count >= searchLimit()) throw new QuotaReached();
    this.count++;
  }
  async usage(at = new Date()): Promise<UsageSnapshot> {
    const month = at.toISOString().slice(0,7);
    return {month, used:this.month === month ? this.count : 0, limit:searchLimit()};
  }
}
