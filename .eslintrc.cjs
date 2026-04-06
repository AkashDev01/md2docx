/* eslint-env node */
module.exports = {
  root: true,
  ignorePatterns: ["dist/", "build/", "node_modules/"],
  parser: "@typescript-eslint/parser",
  parserOptions: {
    ecmaVersion: 2022,
    sourceType: "module",
  },
  plugins: ["@typescript-eslint"],
  extends: ["eslint:recommended", "plugin:@typescript-eslint/recommended"],
  overrides: [
    {
      files: ["*.cjs"],
      parserOptions: { sourceType: "script" },
      env: { node: true },
    },
  ],
};
