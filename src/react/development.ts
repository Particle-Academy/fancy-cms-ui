// Bundlers replace `process.env.NODE_ENV` textually; without one, the
// `process` lookup throws in a browser, which means "not a development build".
/** @internal Whether this is a development build, where a mistake earns a console warning. */
export function isDevelopment(): boolean {
  try {
    return process.env.NODE_ENV !== "production";
  } catch {
    return false;
  }
}
