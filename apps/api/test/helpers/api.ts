// Cliente HTTP dos testes: chama o app com app.request(), sem subir servidor nem abrir porta.
import { createApp } from "../../src/app";
import { fixedClock } from "../../src/clock";
import { NOW } from "./fixtures";
import { testDb } from "./test-db";

export interface ApiResponse<T> {
  status: number;
  body: T;
}

/** Corpo de erro padrão da API. */
export interface ErrorBody {
  error: string;
  reason?: string;
  message?: string;
}

export function createTestApi(now: string = NOW) {
  const app = createApp({ db: testDb, clock: fixedClock(now) });

  async function request<T>(method: string, path: string, body?: unknown): Promise<ApiResponse<T>> {
    const response = await app.request(path, {
      method,
      headers: body === undefined ? undefined : { "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: response.status, body: (await response.json()) as T };
  }

  return {
    app,
    get: <T>(path: string) => request<T>("GET", path),
    post: <T>(path: string, body: unknown) => request<T>("POST", path, body),
    delete: <T>(path: string) => request<T>("DELETE", path),
  };
}
