import esbuild from 'esbuild';
import path from 'node:path';

const ROOT = process.cwd();

const watch = process.argv.includes('--watch');

/** @type {esbuild.BuildOptions} */
const baseConfig = {
  entryPoints: [path.join(ROOT, 'code.ts')],
  outfile: path.join(ROOT, 'code.js'),
  bundle: true,
  format: 'iife',
  platform: 'browser',
  target: ['es2017'],
  sourcemap: false,
};

async function run() {
  if (watch) {
    const ctx = await esbuild.context(baseConfig);
    await ctx.watch();
    // eslint-disable-next-line no-console
    console.log('Watching code.ts (and imports) with esbuild...');
  } else {
    await esbuild.build(baseConfig);
  }
}

run().catch((err) => {
  // eslint-disable-next-line no-console
  console.error(err);
  process.exit(1);
});

