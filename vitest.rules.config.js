// Config separada para os testes das regras (emulador). Ver tests/rules/ e docs/REGRAS-FIRESTORE.md.
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/rules/**/*.test.js'],
    testTimeout: 20000,
  },
});
