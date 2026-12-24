// Bundles the library and the command-line tool with esbuild and emits type declarations.
import { execFileSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';

const quiet = process.argv.includes('--quiet');
let esbuild;
try {
  esbuild = await import('esbuild');
} catch {
  // Installed without dev dependencies: nothing to build, the published package already contains lib/ and bin/.
  process.exit(0);
}

/** Lets Vite-style `import x from './file?raw'` work identically in Node/esbuild bundles. */
const rawQueryPlugin = {
  name: 'raw-query',
  setup(build) {
    build.onResolve({ filter: /\?raw$/ }, (args) => ({
      path: relative(process.cwd(), resolve(dirname(args.importer), args.path.replace(/\?raw$/, ''))),
      namespace: 'raw-text',
    }));
    build.onLoad({ filter: /.*/, namespace: 'raw-text' }, (args) => ({
      contents: readFileSync(args.path, 'utf8'),
      loader: 'text',
    }));
  },
};

mkdirSync('lib', { recursive: true });
mkdirSync('bin', { recursive: true });
const shared = {
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node20',
  logLevel: quiet ? 'error' : 'info',
  loader: { '.csv': 'text', '.txt': 'text', '.tsv': 'text' },
  plugins: [rawQueryPlugin],
};
await esbuild.build({
  ...shared,
  platform: 'neutral',
  entryPoints: { index: 'src/core/index.ts', proof: 'src/proof/checks.ts', harness: 'src/proof/harness.ts' },
  outdir: 'lib',
});
if (existsSync('src/cli/main.ts')) {
  await esbuild.build({
    ...shared,
    entryPoints: ['src/cli/main.ts'],
    outfile: 'bin/cli.js',
    banner: { js: '#!/usr/bin/env node' },
  });
  chmodSync('bin/cli.js', 0o755);
}
execFileSync('npx', ['tsc', '-p', 'tsconfig.lib.json'], { stdio: 'inherit' });
