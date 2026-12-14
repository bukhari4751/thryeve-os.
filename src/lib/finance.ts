/**
 * Loan maths. All money is handled in integer paise (minor units) to avoid
 * floating-point drift; rates are monthly-compounded reducing balance (standard
 * Indian EMI convention). Results are planning estimates, not lender quotes.
 */

export type Money = number; // rupees, 2dp

const toPaise = (r: number) => Math.round(r * 100);
const fromPaise = (p: number) => p / 100;

export function calcEmi(principal: Money, annualRatePct: number, tenureMonths: number): Money {
  const P = principal;
  const r = annualRatePct / 12 / 100;
  if (tenureMonths <= 0) return 0;
  if (r === 0) return fromPaise(Math.ceil(toPaise(P) / tenureMonths));
  const emi = (P * r * Math.pow(1 + r, tenureMonths)) / (Math.pow(1 + r, tenureMonths) - 1);
  return fromPaise(Math.round(emi * 100));
}

export type ScheduleRow = {
  month: number;
  date: string; // ISO yyyy-mm-dd
  opening: Money;
  emi: Money;
  interest: Money;
  principal: Money;
  extra: Money;
  closing: Money;
};

function addMonths(iso: string, n: number) {
  const d = new Date(iso + "T00:00:00Z");
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + n);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  return d.toISOString().slice(0, 10);
}

export type ScheduleInput = {
  principal: Money;
  annualRatePct: number;
  tenureMonths: number;
  startDate: string;
  emi?: Money | null;
  /** extra prepayment per month (rupees) */
  monthlyExtra?: Money;
  /** one-time lump-sum prepayments keyed by month index (1-based) */
  lumpSums?: Record<number, Money>;
};

export function buildSchedule(input: ScheduleInput): ScheduleRow[] {
  const r = input.annualRatePct / 12 / 100;
  const emiP = toPaise(input.emi && input.emi > 0 ? input.emi : calcEmi(input.principal, input.annualRatePct, input.tenureMonths));
  let bal = toPaise(input.principal);
  const rows: ScheduleRow[] = [];
  const extraP = toPaise(input.monthlyExtra ?? 0);
  for (let m = 1; m <= input.tenureMonths * 2 && bal > 0; m++) {
    const interest = Math.round(bal * r);
    let principalPart = Math.min(emiP - interest, bal);
    if (principalPart < 0) principalPart = 0; // negative amortisation guard
    let extra = extraP + toPaise(input.lumpSums?.[m] ?? 0);
    extra = Math.min(extra, bal - principalPart);
    const remaining = bal - principalPart - extra;
    // Absorb minor rounding dust on the scheduled final installment (e.g. a few paise)
    if (remaining > 0 && remaining <= Math.max(100, Math.round(emiP * 0.005)) && (m === input.tenureMonths || extra > 0)) {
      principalPart += remaining;
    }
    const opening = bal;
    bal = bal - principalPart - extra;
    rows.push({
      month: m,
      date: addMonths(input.startDate, m),
      opening: fromPaise(opening),
      emi: fromPaise(principalPart + interest),
      interest: fromPaise(interest),
      principal: fromPaise(principalPart),
      extra: fromPaise(extra),
      closing: fromPaise(bal),
    });
    if (emiP - interest <= 0 && extra === 0) break;
  }
  return rows;
}

export function summarise(rows: ScheduleRow[]) {
  const totalInterest = rows.reduce((s, r) => s + toPaise(r.interest), 0);
  const totalPaid = rows.reduce((s, r) => s + toPaise(r.emi) + toPaise(r.extra), 0);
  return {
    months: rows.length,
    totalInterest: fromPaise(totalInterest),
    totalPaid: fromPaise(totalPaid),
    payoffDate: rows.at(-1)?.date ?? null,
  };
}

export type Txn = { paid_on: string; amount: number | string; kind: string };

/**
 * Replays actual recorded payments against the loan to estimate outstanding principal today.
 * Interest accrues monthly on the reducing balance; each payment first clears accrued interest.
 */
export function outstandingFromPayments(principal: Money, annualRatePct: number, startDate: string, txns: Txn[], asOf = new Date()) {
  const r = annualRatePct / 12 / 100;
  let bal = toPaise(principal);
  let accrued = 0;
  let interestPaid = 0;
  let principalPaid = 0;
  const payments = txns
    .filter((t) => t.kind === "emi" || t.kind === "prepayment")
    .map((t) => ({ date: t.paid_on, amt: toPaise(Number(t.amount)) }))
    .sort((a, b) => a.date.localeCompare(b.date));
  let cursor = startDate;
  let i = 0;
  const asOfIso = asOf.toISOString().slice(0, 10);
  for (let m = 1; m < 1200; m++) {
    const next = addMonths(startDate, m);
    // apply payments before this accrual date
    while (i < payments.length && payments[i].date < next) {
      const p = payments[i].amt;
      const toInterest = Math.min(p, accrued);
      accrued -= toInterest;
      interestPaid += toInterest;
      const toPrincipal = Math.min(p - toInterest, bal);
      bal -= toPrincipal;
      principalPaid += toPrincipal;
      i++;
    }
    if (next > asOfIso || bal <= 0) break;
    accrued += Math.round(bal * r);
    cursor = next;
  }
  void cursor;
  return {
    outstanding: fromPaise(bal),
    accruedInterest: fromPaise(accrued),
    interestPaid: fromPaise(interestPaid),
    principalPaid: fromPaise(principalPaid),
  };
}

export type LumpSumFrequency = "one_time" | "quarterly" | "semi_annual" | "annual";

export function expandRecurringLumpSums(
  amount: Money,
  startMonth: number,
  frequency: LumpSumFrequency,
  maxMonths: number,
): Record<number, Money> {
  const out: Record<number, Money> = {};
  if (!amount || amount <= 0 || startMonth < 1) return out;
  const step = frequency === "quarterly" ? 3 : frequency === "semi_annual" ? 6 : frequency === "annual" ? 12 : 0;
  if (step === 0) {
    out[startMonth] = amount;
    return out;
  }
  for (let m = startMonth; m <= maxMonths; m += step) {
    out[m] = amount;
  }
  return out;
}

export function monthsBetween(fromIso: string, to = new Date()) {
  const a = new Date(fromIso + "T00:00:00Z");
  return (to.getUTCFullYear() - a.getUTCFullYear()) * 12 + (to.getUTCMonth() - a.getUTCMonth());
}
