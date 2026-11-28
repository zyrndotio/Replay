const ERROR_MESSAGES: Array<[RegExp, string]> = [
  [/incorrect|didn.t match|backup code.*(?:invalid|incorrect|could not be verified)|could not be verified.*backup code/i, "Incorrect backup code — please try again."],
  [/too many.*attempt|locked.*minute/i, "Too many incorrect attempts. Please wait a minute and try again."],
  [/passkey verification expired/i, "Passkey verification expired. Please try again."],
  [/could not find public function|function .* not found/i, "The security service is updating. Refresh Replay and try again."],
  [/must be signed in/i, "Please sign in again to continue."],
];

export function friendlyErrorMessage(error: unknown, fallback: string) {
  const raw = error instanceof Error ? error.message : "";
  const uncaught = raw.match(/Uncaught (?:Error|ConvexError):\s*([^\r\n]+)/i);
  const message = (uncaught?.[1] ?? raw.split(/\r?\n/)[0] ?? "").trim();

  for (const [pattern, friendly] of ERROR_MESSAGES) {
    if (pattern.test(message)) return friendly;
  }

  if (!message || /^\[?CONVEX\b/i.test(message) || /stack| at .*:\d+:\d+/i.test(message)) {
    return fallback;
  }
  return message.length > 180 ? `${message.slice(0, 177)}…` : message;
}
