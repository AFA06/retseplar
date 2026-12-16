import type { Instrumentation } from "next";

/**
 * Emails the team when the live site fails on the server (a page, an action or an API route), so a broken
 * sign-up or checkout is noticed before people complain. Each different error is sent at most once an hour,
 * and at most 30 emails go out a day. Nothing personal is sent: no headers, cookies or query string.
 * Goes to ALERT_EMAIL, or to the site's own mailbox (SMTP_USER) when that is not set.
 */
export const onRequestError: Instrumentation.onRequestError = async (error, request, context) => {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.NODE_ENV !== "production") return;
  try {
    const { reportServerError } = await import("@/lib/error-alert");
    await reportServerError(error, request.method, request.path, context.routePath, context.routeType);
  } catch (alertError) {
    console.error("error alert failed:", alertError instanceof Error ? alertError.message : alertError);
  }
};
