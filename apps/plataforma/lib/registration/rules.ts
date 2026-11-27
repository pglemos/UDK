export type GuardianData = {
  fullName: string;
  birthDate: string;
  cpf: string;
  email: string;
  phone: string;
};

export type RegistrationInput = {
  fullName: string;
  sportName: string;
  cpf: string;
  whatsapp: string;
  birthDate: string;
  emergencyName: string;
  emergencyPhone: string;
  guardian?: GuardianData;
  categorySlug: "insanos" | "rapidos";
  acceptedTermIds: string[];
};

export type ValidRegistration = RegistrationInput & {
  cpf: string;
  whatsapp: string;
  emergencyPhone: string;
  minor: boolean;
};

export type RegistrationErrors = Partial<Record<string, string>>;

const MSG = {
  name: "Coloque nome e sobrenome.",
  sportName: "Coloque seu nome de piloto.",
  cpf: "CPF inválido.",
  phone: "WhatsApp com DDD, só números.",
  birthDate: "Data de nascimento inválida.",
  guardian: "Preencha os dados do responsável.",
  category: "Escolha a categoria.",
  terms: "Aceite o regulamento e a autorização de imagem.",
} as const;

const CATEGORY_SLUGS = ["insanos", "rapidos"] as const;
const SAO_PAULO = "America/Sao_Paulo";

type YMD = { year: number; month: number; day: number };

function parseYmd(value: string): YMD | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const probe = new Date(Date.UTC(year, month - 1, day));
  if (
    probe.getUTCFullYear() !== year ||
    probe.getUTCMonth() !== month - 1 ||
    probe.getUTCDate() !== day
  ) {
    return null;
  }
  return { year, month, day };
}

function saoPauloToday(today: Date): YMD {
  const formatted = new Intl.DateTimeFormat("en-CA", { timeZone: SAO_PAULO }).format(today);
  const parsed = parseYmd(formatted);
  if (!parsed) throw new Error(`Unexpected date format: ${formatted}`);
  return parsed;
}

function compareYmd(a: YMD, b: YMD): number {
  if (a.year !== b.year) return a.year - b.year;
  if (a.month !== b.month) return a.month - b.month;
  return a.day - b.day;
}

function ageOn(birth: YMD, on: YMD): number {
  let age = on.year - birth.year;
  if (on.month < birth.month || (on.month === birth.month && on.day < birth.day)) age -= 1;
  return age;
}

/** Valid calendar date, not after `today` (in America/Sao_Paulo). */
function isValidBirthDate(value: string, today: Date): boolean {
  const birth = parseYmd(value);
  if (!birth) return false;
  return compareYmd(birth, saoPauloToday(today)) <= 0;
}

export function isMinor(birthDate: string, today: Date): boolean {
  const birth = parseYmd(birthDate);
  if (!birth) return false;
  return ageOn(birth, saoPauloToday(today)) < 18;
}

export function isValidCpf(value: string): boolean {
  const digits = value.replace(/\D/g, "");
  if (digits.length !== 11 || /^(\d)\1{10}$/.test(digits)) return false;
  const check = (length: number): number => {
    let sum = 0;
    for (let i = 0; i < length; i += 1) sum += Number(digits[i]) * (length + 1 - i);
    const rest = (sum * 10) % 11;
    return rest === 10 ? 0 : rest;
  };
  return check(9) === Number(digits[9]) && check(10) === Number(digits[10]);
}

export function normalizeBrPhone(value: string): string | null {
  let digits = value.replace(/\D/g, "");
  if ((digits.length === 12 || digits.length === 13) && digits.startsWith("55")) {
    digits = digits.slice(2);
  }
  if (digits.length !== 10 && digits.length !== 11) return null;
  return `+55${digits}`;
}

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function hasFullName(value: string): boolean {
  return value.split(/\s+/).filter(Boolean).length >= 2;
}

function validGuardian(
  raw: unknown,
  today: Date,
): GuardianData | null {
  if (typeof raw !== "object" || raw === null) return null;
  const g = raw as Record<string, unknown>;
  const guardian = {
    fullName: text(g.fullName),
    birthDate: text(g.birthDate),
    cpf: text(g.cpf),
    email: text(g.email),
    phone: text(g.phone),
  };
  if (!hasFullName(guardian.fullName) || !guardian.birthDate || !guardian.cpf || !guardian.email || !guardian.phone) {
    return null;
  }
  if (!isValidCpf(guardian.cpf)) return null;
  const phone = normalizeBrPhone(guardian.phone);
  if (!phone) return null;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(guardian.email)) return null;
  if (!isValidBirthDate(guardian.birthDate, today)) return null;
  if (isMinor(guardian.birthDate, today)) return null;
  return {
    ...guardian,
    cpf: guardian.cpf.replace(/\D/g, ""),
    phone,
  };
}

export function validateRegistration(
  input: unknown,
  today: Date,
  requiredTermIds: string[],
):
  | { ok: true; data: ValidRegistration }
  | { ok: false; errors: RegistrationErrors } {
  const raw = (typeof input === "object" && input !== null ? input : {}) as Record<string, unknown>;
  const errors: RegistrationErrors = {};

  const fullName = text(raw.fullName);
  const sportName = text(raw.sportName);
  const cpf = text(raw.cpf);
  const whatsapp = normalizeBrPhone(text(raw.whatsapp));
  const birthDate = text(raw.birthDate);
  const emergencyName = text(raw.emergencyName);
  const emergencyPhone = normalizeBrPhone(text(raw.emergencyPhone));
  const categorySlug = raw.categorySlug;
  const acceptedTermIds = Array.isArray(raw.acceptedTermIds)
    ? raw.acceptedTermIds.filter((id): id is string => typeof id === "string")
    : [];

  if (!hasFullName(fullName)) errors.fullName = MSG.name;
  if (sportName.length < 2) errors.sportName = MSG.sportName;
  if (!isValidCpf(cpf)) errors.cpf = MSG.cpf;
  if (!whatsapp) errors.whatsapp = MSG.phone;
  if (!isValidBirthDate(birthDate, today)) errors.birthDate = MSG.birthDate;
  if (!hasFullName(emergencyName)) errors.emergencyName = MSG.name;
  if (!emergencyPhone) errors.emergencyPhone = MSG.phone;
  if (!CATEGORY_SLUGS.includes(categorySlug as (typeof CATEGORY_SLUGS)[number])) {
    errors.categorySlug = MSG.category;
  }

  const minor = !errors.birthDate && isMinor(birthDate, today);
  let guardian: GuardianData | undefined;
  if (minor) {
    const valid = validGuardian(raw.guardian, today);
    if (valid) guardian = valid;
    else errors.guardian = MSG.guardian;
  }

  const missingTerm = requiredTermIds.some((id) => !acceptedTermIds.includes(id));
  if (missingTerm) errors.terms = MSG.terms;

  if (Object.keys(errors).length > 0 || !whatsapp || !emergencyPhone) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    data: {
      fullName,
      sportName,
      cpf: cpf.replace(/\D/g, ""),
      whatsapp,
      birthDate,
      emergencyName,
      emergencyPhone,
      ...(guardian ? { guardian } : {}),
      categorySlug: categorySlug as RegistrationInput["categorySlug"],
      acceptedTermIds,
      minor,
    },
  };
}
