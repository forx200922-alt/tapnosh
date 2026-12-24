import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["dist/**", "node_modules/**", ".wrangler/**", "test-results/**", "playwright-report/**", "worker-configuration.d.ts", "src/page/public/games/**", "tmp-webpuzzle-source/**"] },
  ...tseslint.configs.recommended,
);
