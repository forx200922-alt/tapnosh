interface Env {
  readonly BETTER_AUTH_SECRET: string;
  readonly TURNSTILE_SECRET_KEY: string;
  readonly TURNSTILE_SITE_KEY?: string;
  readonly CHIP_KEY: string;
  readonly TAPNOSH_WHATSAPP?: string;
}
