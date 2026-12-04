import { defineConfig, globalIgnores } from "eslint/config";
import tseslint from "typescript-eslint";

const withNodePrefix = (names) => names.flatMap((name) => [name, `node:${name}`]);

const networkModules = withNodePrefix([
  "dgram",
  "dns",
  "dns/promises",
  "http",
  "http2",
  "https",
  "net",
  "tls",
]);
const processModules = withNodePrefix(["child_process", "cluster"]);

const restrictImports = (names) => [
  "error",
  {
    paths: names.map((name) => ({
      name,
      message: "The scan must work offline and must not start processes.",
    })),
  },
];

export default defineConfig(
  globalIgnores(["**/dist/", "**/coverage/"]),
  {
    files: ["**/*.ts"],
    extends: [tseslint.configs.strictTypeChecked],
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },
  {
    files: ["**/*.{js,ts}"],
    rules: {
      "no-console": "error",
      "no-restricted-syntax": [
        "error",
        {
          selector: "ExportDefaultDeclaration, ExportSpecifier[exported.name='default']",
          message: "Use named exports.",
        },
      ],
    },
  },
  {
    files: ["**/*.config.{js,ts}"],
    rules: { "no-restricted-syntax": "off" },
  },
  {
    files: ["packages/*/src/**/*.ts"],
    rules: { "no-restricted-imports": restrictImports([...networkModules, ...processModules]) },
  },
  {
    // Tests may start the built CLI, but still must not use the network.
    files: ["packages/*/src/**/*.test.ts"],
    rules: { "no-restricted-imports": restrictImports(networkModules) },
  },
);
