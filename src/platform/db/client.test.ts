import { afterEach, describe, expect, it, vi } from "vitest";
import { resetEnvCache } from "../config/env";
import {
  DB_CONNECT_TIMEOUT_SECONDS,
  DB_IDLE_TIMEOUT_SECONDS,
  DB_MAX_LIFETIME_SECONDS,
  DB_POOL_MAX,
  DB_REQUEST_CONNECT_TIMEOUT_SECONDS,
  createDb,
  getDb,
  resetDb,
} from "./client";

const POOLER = "postgres://cvh_app_login.ref:secret@aws-0-ca-central-1.pooler.supabase.com:6543/postgres";

describe("database client", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    resetEnvCache();
    resetDb();
  });

  it("turns prepared statements off for the transaction pooler", () => {
    const db = createDb(POOLER);

    expect(db.$client.options.prepare).toBe(false);
  });

  it("opens at most DB_POOL_MAX connections, postgres.js's default, unless told otherwise", () => {
    expect(DB_POOL_MAX).toBe(10);
    expect(createDb(POOLER).$client.options.max).toBe(DB_POOL_MAX);
    expect(createDb(POOLER, { max: 3 }).$client.options.max).toBe(3);
  });

  it("gives a connection attempt 5 s, not postgres.js's 30 s, unless told otherwise", () => {
    expect(DB_CONNECT_TIMEOUT_SECONDS).toBe(5);
    expect(createDb(POOLER).$client.options.connect_timeout).toBe(5);
    expect(createDb(POOLER, { connectTimeoutSeconds: 2 }).$client.options.connect_timeout).toBe(2);
  });

  it("closes a connection idle for 20 s and replaces one older than 5 minutes, where postgres.js keeps them far longer", () => {
    expect(DB_IDLE_TIMEOUT_SECONDS).toBe(20);
    expect(DB_MAX_LIFETIME_SECONDS).toBe(300);
    const db = createDb(POOLER);

    expect(db.$client.options.idle_timeout).toBe(DB_IDLE_TIMEOUT_SECONDS);
    expect(db.$client.options.max_lifetime).toBe(DB_MAX_LIFETIME_SECONDS);
  });

  it("connects to DATABASE_URL from the validated environment", () => {
    vi.stubEnv("VERCEL_ENV", "");
    vi.stubEnv("SMS_MODE", "log");
    vi.stubEnv("PUBLIC_BASE_URL", "http://localhost:3000");
    vi.stubEnv("DATABASE_URL", POOLER);

    const db = getDb();

    expect(db.$client.options.host).toEqual(["aws-0-ca-central-1.pooler.supabase.com"]);
    expect(db.$client.options.port).toEqual([6543]);
    expect(db.$client.options.prepare).toBe(false);
    expect(getDb()).toBe(db);
    expect(DB_REQUEST_CONNECT_TIMEOUT_SECONDS).toBe(2);
    expect(db.$client.options.connect_timeout).toBe(DB_REQUEST_CONNECT_TIMEOUT_SECONDS);
    expect(db.$client.options.idle_timeout).toBe(DB_IDLE_TIMEOUT_SECONDS);
  });

  it("fails clearly when DATABASE_URL is not set", () => {
    vi.stubEnv("VERCEL_ENV", "");
    vi.stubEnv("SMS_MODE", "log");
    vi.stubEnv("PUBLIC_BASE_URL", "http://localhost:3000");
    vi.stubEnv("DATABASE_URL", "");

    expect(() => getDb()).toThrow(/DATABASE_URL is not set/);
  });
});
