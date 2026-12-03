// Test helpers: start the real API server on a throwaway database and talk
// to it over HTTP, keeping each user's session cookie.

import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const PASSWORD = 'Password123';

export interface TestServer {
  url: string;
  dbFile: string;
  stop: () => Promise<void>;
}

export async function startServer(port: number): Promise<TestServer> {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lab-booking-test-'));
  const dbFile = path.join(dir, 'test.db');
  const child: ChildProcess = spawn(process.execPath, ['--import', 'tsx', 'server/index.ts'], {
    env: {
      ...process.env,
      NODE_ENV: 'test',
      PORT: String(port),
      DATABASE_FILE: dbFile,
      DEMO_MODE: 'true',
      SEED_PASSWORD: PASSWORD,
      SMTP_HOST: '',
      ANTHROPIC_API_KEY: '',
      ANTHROPIC_AUTH_TOKEN: '',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let log = '';
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Server did not start:\n${log}`)), 30_000);
    const onData = (chunk: Buffer) => {
      log += chunk.toString();
      if (log.includes('API listening')) {
        clearTimeout(timer);
        resolve();
      }
    };
    child.stdout!.on('data', onData);
    child.stderr!.on('data', onData);
    child.on('exit', (code) => reject(new Error(`Server exited with ${code}:\n${log}`)));
  });
  return {
    url: `http://localhost:${port}`,
    dbFile,
    stop: () =>
      new Promise((resolve) => {
        child.removeAllListeners('exit');
        child.on('exit', () => {
          fs.rmSync(dir, { recursive: true, force: true });
          resolve();
        });
        child.kill();
      }),
  };
}

export interface Reply<T = any> {
  status: number;
  body: T;
  headers: Headers;
}

// A browser-like client: remembers the session cookie between requests.
export class Client {
  cookie = '';
  constructor(private base: string) {}

  async request<T = any>(method: string, url: string, body?: unknown): Promise<Reply<T>> {
    const res = await fetch(this.base + '/api' + url, {
      method,
      headers: {
        ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
        ...(this.cookie ? { cookie: this.cookie } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const setCookie = res.headers.get('set-cookie');
    if (setCookie) {
      const value = setCookie.split(';')[0];
      this.cookie = value.endsWith('=') ? '' : value;
    }
    const text = await res.text();
    let parsed: any = text;
    try {
      parsed = JSON.parse(text);
    } catch {
      // not JSON
    }
    return { status: res.status, body: parsed, headers: res.headers };
  }

  get<T = any>(url: string) {
    return this.request<T>('GET', url);
  }
  post<T = any>(url: string, body: unknown = {}) {
    return this.request<T>('POST', url, body);
  }
  put<T = any>(url: string, body: unknown) {
    return this.request<T>('PUT', url, body);
  }
  patch<T = any>(url: string, body: unknown) {
    return this.request<T>('PATCH', url, body);
  }
  del<T = any>(url: string) {
    return this.request<T>('DELETE', url);
  }
}

export async function signIn(base: string, email: string, password = PASSWORD): Promise<Client> {
  const client = new Client(base);
  const res = await client.post('/auth/login', { email, password });
  if (res.status !== 200) throw new Error(`Sign-in failed for ${email}: ${res.status} ${JSON.stringify(res.body)}`);
  return client;
}

// YYYY-MM-DD in local time, `days` from today (the server uses local time too).
export function day(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
