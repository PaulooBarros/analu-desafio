import { describe, expect, test } from "bun:test";
import { createTestApi } from "./helpers/api";

describe("GET /health", () => {
  test("responde 200 com status ok", async () => {
    const { status, body } = await createTestApi().get("/health");

    expect(status).toBe(200);
    expect(body).toEqual({ status: "ok" });
  });
});
