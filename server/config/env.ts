export type AppEnvironment = "development" | "preview" | "production" | "test";

const positiveInteger = (value: string | undefined, fallback: number): number => {
  const parsed = value ? Number(value) : fallback;
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : fallback;
};

const rawAppEnvironment = (process.env.APP_ENV ?? process.env.NODE_ENV ?? "development").toLowerCase();
const appEnvironment = (rawAppEnvironment === "prod" ? "production" : rawAppEnvironment) as AppEnvironment;

export const ENV = {
  appId: process.env.VITE_APP_ID ?? "",
  cookieSecret: process.env.JWT_SECRET ?? "",
  databaseUrl: process.env.DATABASE_URL ?? "",
  oAuthServerUrl: process.env.OAUTH_SERVER_URL ?? "",
  ownerOpenId: process.env.OWNER_OPEN_ID ?? "",
  forgeApiUrl: process.env.BUILT_IN_FORGE_API_URL ?? "",
  forgeApiKey: process.env.BUILT_IN_FORGE_API_KEY ?? "",
  environment: appEnvironment,
  isProduction: appEnvironment === "production",
  isPreview: appEnvironment === "preview",
  allowPreviewAuthFallback: appEnvironment !== "production",
  sessionTtlMs: positiveInteger(process.env.SESSION_TTL_MS, 1000 * 60 * 60 * 8),
  requestBodyLimit: process.env.REQUEST_BODY_LIMIT ?? "1mb",
  urlEncodedBodyLimit: process.env.URLENCODED_BODY_LIMIT ?? "100kb",
  allowedOrigins: (process.env.ALLOWED_ORIGINS ?? "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean),
  rateLimitStore: process.env.RATE_LIMIT_STORE ?? "memory",
  trustProxy: process.env.TRUST_PROXY === "true",
  mpesa: {
    environment: (process.env.MPESA_ENVIRONMENT ?? "sandbox") as "sandbox" | "production",
    consumerKey: process.env.MPESA_CONSUMER_KEY ?? "",
    consumerSecret: process.env.MPESA_CONSUMER_SECRET ?? "",
    shortcode: process.env.MPESA_SHORTCODE ?? "",
    passkey: process.env.MPESA_PASSKEY ?? "",
    callbackUrl: process.env.MPESA_CALLBACK_URL ?? "",
    callbackSecret: process.env.MPESA_CALLBACK_SECRET ?? "",
    mock: process.env.MPESA_MOCK === "true",
    payout: {
      enabled: process.env.MPESA_PAYOUT_ENABLED === "true",
      initiatorName: process.env.MPESA_PAYOUT_INITIATOR_NAME ?? "",
      securityCredential: process.env.MPESA_PAYOUT_SECURITY_CREDENTIAL ?? "",
      resultUrl: process.env.MPESA_PAYOUT_RESULT_URL ?? "",
      queueTimeoutUrl: process.env.MPESA_PAYOUT_QUEUE_TIMEOUT_URL ?? "",
      callbackSecret: process.env.MPESA_PAYOUT_CALLBACK_SECRET ?? "",
      encryptionKey: process.env.MPESA_PAYOUT_ENCRYPTION_KEY ?? "",
      timeoutMs: positiveInteger(process.env.MPESA_PAYOUT_TIMEOUT_MS, 15_000),
    },
  },
} as const;

export type RuntimeConfigDiagnostics = {
  environment: AppEnvironment;
  ready: boolean;
  checks: Record<string, boolean>;
  missing: string[];
  unsafe: string[];
};

export function getRuntimeConfigDiagnostics(): RuntimeConfigDiagnostics {
  const required = [
    ["VITE_APP_ID", ENV.appId],
    ["JWT_SECRET", ENV.cookieSecret],
    ["DATABASE_URL", ENV.databaseUrl],
    ["OAUTH_SERVER_URL", ENV.oAuthServerUrl],
  ] as const;
  const missing = required.filter(([, value]) => !value).map(([name]) => name);
  const paymentFields = [ENV.mpesa.consumerKey, ENV.mpesa.consumerSecret, ENV.mpesa.shortcode, ENV.mpesa.passkey, ENV.mpesa.callbackUrl, ENV.mpesa.callbackSecret];
  const paymentConfigured = paymentFields.some(Boolean);
  const paymentComplete = paymentFields.every(Boolean);
  const payoutFields = [ENV.mpesa.payout.initiatorName, ENV.mpesa.payout.securityCredential, ENV.mpesa.payout.resultUrl, ENV.mpesa.payout.queueTimeoutUrl, ENV.mpesa.payout.callbackSecret, ENV.mpesa.payout.encryptionKey];
  const payoutComplete = payoutFields.every(Boolean);
  const httpsOrigins = ENV.allowedOrigins.length > 0 && ENV.allowedOrigins.every((origin) => origin.startsWith("https://"));
  const checks: Record<string, boolean> = {
    requiredCoreConfiguration: missing.length === 0,
    sharedRateLimitStore: ENV.rateLimitStore !== "memory",
    explicitCorsOrigins: ENV.allowedOrigins.length > 0,
    httpsCorsOrigins: httpsOrigins,
    paymentConfigurationComplete: !paymentConfigured || paymentComplete,
    paymentCallbackUsesHttps: !ENV.mpesa.callbackUrl || ENV.mpesa.callbackUrl.startsWith("https://"),
    payoutConfigurationComplete: !ENV.mpesa.payout.enabled || payoutComplete,
    payoutCallbacksUseHttps: !ENV.mpesa.payout.enabled || (ENV.mpesa.payout.resultUrl.startsWith("https://") && ENV.mpesa.payout.queueTimeoutUrl.startsWith("https://")),
    mockPaymentsDisabled: !ENV.mpesa.mock,
  };
  const unsafe: string[] = [];
  if (ENV.isProduction && ENV.rateLimitStore === "memory") unsafe.push("RATE_LIMIT_STORE must use a shared atomic store");
  if (ENV.isProduction && ENV.allowedOrigins.length === 0) unsafe.push("ALLOWED_ORIGINS must explicitly list HTTPS storefront origins");
  if (ENV.isProduction && ENV.allowedOrigins.some((origin) => !origin.startsWith("https://"))) unsafe.push("ALLOWED_ORIGINS must contain HTTPS origins in production");
  if (ENV.isProduction && ENV.mpesa.mock) unsafe.push("MPESA_MOCK=true is forbidden in production");
  if (ENV.isProduction && paymentConfigured && !paymentComplete) unsafe.push("configured M-Pesa payment settings are incomplete");
  if (ENV.isProduction && ENV.mpesa.callbackUrl && !ENV.mpesa.callbackUrl.startsWith("https://")) unsafe.push("MPESA_CALLBACK_URL must use HTTPS");
  if (ENV.isProduction && ENV.mpesa.payout.enabled && !payoutComplete) unsafe.push("enabled M-Pesa payout settings are incomplete");
  if (ENV.isProduction && ENV.mpesa.payout.enabled && (!ENV.mpesa.payout.resultUrl.startsWith("https://") || !ENV.mpesa.payout.queueTimeoutUrl.startsWith("https://"))) unsafe.push("M-Pesa payout callback URLs must use HTTPS");
  return { environment: ENV.environment, ready: missing.length === 0 && unsafe.length === 0, checks, missing, unsafe };
}

export function validateRuntimeConfig(options: { strict?: boolean } = {}): void {
  const strict = options.strict ?? (ENV.isProduction && process.env.NODE_ENV === "production");
  const diagnostics = getRuntimeConfigDiagnostics();
  if (diagnostics.ready) return;
  const problems = [...diagnostics.missing.map((name) => `missing ${name}`), ...diagnostics.unsafe];
  const message = `Runtime configuration is not ready: ${problems.join("; ")}`;
  if (strict) throw new Error(message);
  console.warn(`[Config] ${message}`);
}
