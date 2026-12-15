// Central, typed access to environment configuration. Server-only.
const isProd = process.env["NODE_ENV"] === "production";

function read(name: string): string | undefined {
  const value = process.env[name];
  return value && value.trim() !== "" ? value.trim() : undefined;
}

export const env = {
  isProd,
  databaseUrl: () => {
    const url = read("DATABASE_URL");
    if (!url) {
      throw new Error("DATABASE_URL is not set. Copy .env.example to .env and configure PostgreSQL.");
    }
    return url;
  },
  databaseSsl: read("DATABASE_SSL") === "true",
  appUrl: read("APP_URL") ?? "http://localhost:3000",
  currency: read("APP_CURRENCY") ?? "INR",
  /** Secret used to sign temporary document links. Must be set in production. */
  appSecret: (() => {
    const secret = read("APP_SECRET");
    if (!secret && isProd) throw new Error("APP_SECRET must be set in production.");
    return secret ?? "dev-only-insecure-secret-change-me";
  })(),
  requireEmailVerification: read("REQUIRE_EMAIL_VERIFICATION") === "true",
  sessionDays: Number(read("SESSION_DAYS") ?? 14),

  // Email (Resend)
  resendApiKey: read("RESEND_API_KEY"),
  emailFrom: read("EMAIL_FROM") ?? "HajjEase <onboarding@resend.dev>",

  // Payments (Razorpay). With no keys, non-production builds use a clearly-labelled mock gateway.
  razorpayKeyId: read("RAZORPAY_KEY_ID"),
  razorpayKeySecret: read("RAZORPAY_KEY_SECRET"),
  razorpayWebhookSecret: read("RAZORPAY_WEBHOOK_SECRET"),

  // File storage (private). Local disk by default; Supabase Storage when configured.
  storageDir: read("STORAGE_DIR") ?? "./storage",
  supabaseUrl: read("SUPABASE_URL"),
  supabaseServiceKey: read("SUPABASE_SERVICE_ROLE_KEY"),
  supabaseBucket: read("SUPABASE_BUCKET") ?? "documents",
};

export const paymentMode = (): "razorpay" | "mock" | "off" => {
  if (env.razorpayKeyId && env.razorpayKeySecret) return "razorpay";
  if (!isProd || read("ALLOW_MOCK_PAYMENTS") === "true") return "mock";
  return "off";
};
