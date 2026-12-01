import { createMiddleware, createStart } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";

/** Cabeçalhos de segurança em todas as respostas (vale na Vercel ou em qualquer servidor). */
const securityHeaders = createMiddleware().server(async ({ next }) => {
  setResponseHeader("X-Content-Type-Options", "nosniff");
  setResponseHeader("X-Frame-Options", "DENY");
  setResponseHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  setResponseHeader("Permissions-Policy", "geolocation=(), microphone=(), payment=()");
  setResponseHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  return next();
});

export const startInstance = createStart(() => ({
  requestMiddleware: [securityHeaders],
}));
