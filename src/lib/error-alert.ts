import { createHash } from "node:crypto";
import nodemailer from "nodemailer";
import { and, count, eq, gt } from "drizzle-orm";
import { db, schema } from "@/db";
import { BRAND_NAME } from "@/lib/brand";

/**
 * Server errors, emailed to the team. Loaded only from instrumentation.ts, outside React, so it cannot use the
 * server-only helpers in src/server; it does the same few things itself.
 */

const PER_DAY = 30;
const HOUR = 3_600_000;

/** Records one alert and says whether it may be sent: once an hour per error, PER_DAY in all. */
async function mayAlert(fingerprint: string): Promise<boolean> {
  const e = schema.authEvents;
  const since = (ms: number) => gt(e.createdAt, new Date(Date.now() - ms));
  const [[same], [all]] = await Promise.all([
    db.select({ n: count() }).from(e).where(and(eq(e.kind, "error-alert"), eq(e.keyHash, fingerprint), since(HOUR))),
    db.select({ n: count() }).from(e).where(and(eq(e.kind, "error-alert"), since(24 * HOUR))),
  ]);
  if ((same?.n ?? 0) > 0 || (all?.n ?? 0) >= PER_DAY) return false;
  await db.insert(e).values({ kind: "error-alert", keyHash: fingerprint });
  return true;
}

export async function reportServerError(error: unknown, method: string, path: string, routePath: string, routeType: string): Promise<void> {
  const to = process.env.ALERT_EMAIL || process.env.SMTP_USER;
  const { SMTP_HOST: host, SMTP_USER: user, SMTP_PASSWORD: pass } = process.env;
  if (process.env.EMAIL_PROVIDER !== "smtp" || !to || !host || !user || !pass) return;

  const message = error instanceof Error ? error.message : String(error);
  const digest = typeof error === "object" && error !== null && "digest" in error ? String(error.digest) : "";
  const stack = error instanceof Error ? (error.stack ?? "").split("\n").slice(0, 12).join("\n") : "";
  const fingerprint = createHash("sha256").update(`${routePath}\0${message.slice(0, 200)}`).digest("hex");
  if (!(await mayAlert(fingerprint))) return;

  const port = Number(process.env.SMTP_PORT ?? 465);
  const transport = nodemailer.createTransport({ host, port, secure: port === 465, auth: { user, pass }, connectionTimeout: 10_000, socketTimeout: 15_000 });
  await transport.sendMail({
    from: process.env.EMAIL_FROM || `${BRAND_NAME} <${user}>`,
    to,
    subject: `${BRAND_NAME} error: ${routePath} — ${message.slice(0, 80)}`,
    text: [
      `A request on the live site failed. The same error is reported at most once an hour.`,
      ``,
      `When:   ${new Date().toISOString()}`,
      `Where:  ${method} ${path.split("?")[0]}`,
      `Route:  ${routePath} (${routeType})`,
      `Error:  ${message.slice(0, 1000)}`,
      digest ? `Digest: ${digest} (search for it in the Vercel logs)` : ``,
      ``,
      stack,
    ].join("\n"),
  });
}
