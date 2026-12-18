import { describe, expect, test } from "bun:test";
import { createTestApi } from "../helpers/api";

const { app } = createTestApi();

describe("documentação da API", () => {
  test("GET /openapi.json descreve as rotas da agenda", async () => {
    const response = await app.request("/openapi.json");
    const spec = (await response.json()) as { paths: Record<string, unknown> };

    expect(response.status).toBe(200);
    expect(Object.keys(spec.paths)).toEqual(
      expect.arrayContaining([
        "/professionals/{id}/availability",
        "/appointments",
        "/appointments/{id}",
      ]),
    );
  });

  test("GET / redireciona para a documentação", async () => {
    const response = await app.request("/");

    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe("/docs");
  });

  test("GET /docs serve a página do Scalar", async () => {
    const response = await app.request("/docs");

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("text/html");
  });
});
