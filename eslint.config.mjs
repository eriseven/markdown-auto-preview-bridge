import tseslint from 'typescript-eslint';
export default tseslint.config(
  { ignores: ['test/p0/**', 'test/fixtures/**'] },
  ...tseslint.configs.recommended,
  { files: ['**/*.ts'], languageOptions: { parserOptions: { project: './tsconfig.json' } },
    rules: { '@typescript-eslint/no-floating-promises': 'error', '@typescript-eslint/no-misused-promises': 'error' } }
);
