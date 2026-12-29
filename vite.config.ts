import { globSync } from 'node:fs';
import { dirname, parse, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { defineConfig, lazyPlugins } from 'vite-plus';

const rootDir = dirname(fileURLToPath(import.meta.url));
const commandsDir = resolve(rootDir, 'src/commands');
const commandEntries = Object.fromEntries(
    globSync('*.ts', { cwd: commandsDir }).map((file) => [
        `commands/${parse(file).name}`,
        resolve(commandsDir, file),
    ]),
);

export default defineConfig({
    plugins: lazyPlugins(() => []),
    resolve: {
        alias: {
            '@': resolve(rootDir, 'src'),
        },
    },
    build: {
        ssr: true,
        outDir: 'dist',
        emptyOutDir: true,
        target: 'esnext',
        rolldownOptions: {
            input: {
                main: resolve(rootDir, 'src/main.ts'),
                ...commandEntries,
            },
            output: {
                format: 'cjs',
                entryFileNames: '[name].js',
                chunkFileNames: 'chunks/[name]-[hash].js',
            },
        },
    },
    lint: {
        ignorePatterns: ['.github/**', 'coverage/**', 'dist/**', 'logs/**', 'node_modules/**'],
        options: {
            denyWarnings: true,
            typeAware: true,
        },
    },
    fmt: {
        printWidth: 100,
        tabWidth: 4,
        singleQuote: true,
        semi: true,
        singleAttributePerLine: false,
        htmlWhitespaceSensitivity: 'css',
        ignorePatterns: ['.github/**', 'coverage/**', 'dist/**', 'logs/**', 'node_modules/**'],
    },
});
