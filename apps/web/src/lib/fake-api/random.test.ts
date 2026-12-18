import { describe, expect, test } from "vitest";
import { createRandom, pick } from "./random";

describe("createRandom (gerador pseudoaleatório com seed)", () => {
  test("a mesma seed gera sempre a mesma sequência", () => {
    const a = createRandom(42);
    const b = createRandom(42);

    const sequenceA = [a(), a(), a(), a()];
    const sequenceB = [b(), b(), b(), b()];

    expect(sequenceA).toEqual(sequenceB);
  });

  test("seeds diferentes geram sequências diferentes", () => {
    const a = createRandom(1);
    const b = createRandom(2);

    expect([a(), a(), a()]).not.toEqual([b(), b(), b()]);
  });

  test("os números ficam em [0, 1)", () => {
    const random = createRandom(7);
    const values = Array.from({ length: 1000 }, () => random());

    expect(values.every((value) => value >= 0 && value < 1)).toBe(true);
  });
});

describe("pick", () => {
  test("escolhe o item pela posição que o número sorteado indica", () => {
    const items = ["a", "b", "c", "d"];

    expect(pick(() => 0, items)).toBe("a");
    expect(pick(() => 0.5, items)).toBe("c");
    expect(pick(() => 0.99, items)).toBe("d");
  });
});
