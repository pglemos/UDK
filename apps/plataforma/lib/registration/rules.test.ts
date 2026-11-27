import { describe, expect, it } from "vitest";
import {
  isMinor,
  isValidCpf,
  normalizeBrPhone,
  validateRegistration,
  type RegistrationInput,
} from "./rules";

const today = new Date("2027-01-10T12:00:00-03:00");
const terms = ["regulamento-2027", "imagem-2027"];

const adultInput: RegistrationInput = {
  fullName: "Ana Souza",
  sportName: "Ana",
  cpf: "529.982.247-25",
  whatsapp: "(31) 99999-0000",
  birthDate: "1990-05-10",
  emergencyName: "Carlos Souza",
  emergencyPhone: "(31) 98888-0000",
  categorySlug: "insanos",
  acceptedTermIds: terms,
};

const minorInput: RegistrationInput = {
  ...adultInput,
  fullName: "Pedro Lima",
  sportName: "Pedrinho",
  birthDate: "2012-03-04",
  guardian: {
    fullName: "Maria Lima",
    birthDate: "1985-06-01",
    cpf: "529.982.247-25",
    email: "maria@example.com",
    phone: "(31) 97777-0000",
  },
};

describe("isMinor boundaries", () => {
  it("flips exactly on the 18th birthday in America/Sao_Paulo", () => {
    expect(isMinor("2009-01-10", today)).toBe(false);
    expect(isMinor("2009-01-11", today)).toBe(true);
  });

  it("treats a leap-day birthday as having passed on Mar 1 in a non-leap year", () => {
    expect(isMinor("2008-02-29", new Date("2026-02-28T12:00:00-03:00"))).toBe(true);
    expect(isMinor("2008-02-29", new Date("2026-03-01T12:00:00-03:00"))).toBe(false);
  });
});

describe("birth date validation", () => {
  it("rejects future or malformed birth dates", () => {
    const future = validateRegistration({ ...adultInput, birthDate: "2027-01-11" }, today, terms);
    expect(future.ok).toBe(false);
    if (!future.ok) expect(future.errors.birthDate).toBe("Data de nascimento inválida.");

    const malformed = validateRegistration({ ...adultInput, birthDate: "10/05/1990" }, today, terms);
    expect(malformed.ok).toBe(false);
    if (!malformed.ok) expect(malformed.errors.birthDate).toBe("Data de nascimento inválida.");
  });
});

describe("isValidCpf", () => {
  it("accepts a CPF with correct check digits", () => {
    expect(isValidCpf("529.982.247-25")).toBe(true);
  });

  it("rejects repeated digits and wrong check digits", () => {
    expect(isValidCpf("111.111.111-11")).toBe(false);
    expect(isValidCpf("529.982.247-24")).toBe(false);
  });
});

describe("normalizeBrPhone", () => {
  it("normalizes national and international forms to +55", () => {
    expect(normalizeBrPhone("(31) 99999-0000")).toBe("+5531999990000");
    expect(normalizeBrPhone("5531999990000")).toBe("+5531999990000");
  });

  it("returns null for too short numbers", () => {
    expect(normalizeBrPhone("9999")).toBeNull();
  });
});

describe("validateRegistration", () => {
  it("accepts a complete adult registration and normalizes it", () => {
    const result = validateRegistration(adultInput, today, terms);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.cpf).toBe("52998224725");
      expect(result.data.whatsapp).toBe("+5531999990000");
      expect(result.data.emergencyPhone).toBe("+5531988880000");
      expect(result.data.minor).toBe(false);
      expect(result.data.guardian).toBeUndefined();
    }
  });

  it("fails a minor without a guardian", () => {
    const result = validateRegistration({ ...minorInput, guardian: undefined }, today, terms);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors.guardian).toBe("Preencha os dados do responsável.");
  });

  it("accepts a minor with a complete guardian and marks the registration as minor", () => {
    const result = validateRegistration(minorInput, today, terms);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.minor).toBe(true);
      expect(result.data.guardian?.cpf).toBe("52998224725");
      expect(result.data.guardian?.phone).toBe("+5531977770000");
    }
  });

  it("rejects a guardian with an invalid CPF", () => {
    const input = { ...minorInput, guardian: { ...minorInput.guardian!, cpf: "529.982.247-24" } };
    const result = validateRegistration(input, today, terms);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors.guardian).toBe("Preencha os dados do responsável.");
  });

  it.each([
    ["one-word guardian name", { fullName: "Maria" }],
    ["invalid guardian phone", { phone: "9999" }],
    ["invalid guardian email", { email: "maria-sem-arroba" }],
    ["guardian who is a minor", { birthDate: "2015-01-01" }],
  ])("rejects a guardian with %s", (_label, override) => {
    const input = { ...minorInput, guardian: { ...minorInput.guardian!, ...override } };
    const result = validateRegistration(input, today, terms);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors.guardian).toBe("Preencha os dados do responsável.");
  });

  it("drops the guardian when the pilot is an adult", () => {
    const result = validateRegistration({ ...adultInput, guardian: minorInput.guardian }, today, terms);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.data.guardian).toBeUndefined();
  });

  it("requires every required term to be accepted", () => {
    const result = validateRegistration({ ...adultInput, acceptedTermIds: ["regulamento-2027"] }, today, terms);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors.terms).toBe("Aceite o regulamento e a autorização de imagem.");
  });

  it("requires a full name with at least two words", () => {
    const result = validateRegistration({ ...adultInput, fullName: "Ana" }, today, terms);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors.fullName).toBe("Coloque nome e sobrenome.");
  });

  it("rejects an unknown category and invalid WhatsApp", () => {
    const result = validateRegistration(
      { ...adultInput, categorySlug: "outra", whatsapp: "9999" },
      today,
      terms,
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.categorySlug).toBe("Escolha a categoria.");
      expect(result.errors.whatsapp).toBe("WhatsApp com DDD, só números.");
    }
  });

  it("rejects non-object input without throwing", () => {
    const result = validateRegistration(null, today, terms);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(Object.keys(result.errors).length).toBeGreaterThan(0);
  });
});
