import { describe, expect, it } from "vitest";
import { centsToInput, inputToCents } from "./currency";

describe("campo de valor do painel", () => {
  it("mostra centavos como reais", () => {
    expect(centsToInput(40000)).toBe("400");
    expect(centsToInput(41754)).toBe("417.54");
    expect(centsToInput(0)).toBe("0");
    expect(centsToInput(null)).toBe("");
  });

  it("grava reais digitados como centavos", () => {
    expect(inputToCents("400")).toBe(40000);
    expect(inputToCents("417.54")).toBe(41754);
    expect(inputToCents("0.29")).toBe(29);
  });
});
