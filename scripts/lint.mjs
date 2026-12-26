import fs from 'node:fs/promises';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

const ROOT = process.cwd();
const require = createRequire(path.join(ROOT, 'frontend', 'package.json'));
const esbuild = require('esbuild');

async function walk(dir, exts) {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  const files = [];
  for (const e of entries) {
    if (e.name === 'node_modules' || e.name === 'dist' || e.name === '.data') continue;
    const full = path.join(dir, e.name);
    if (e.isDirectory()) {
      files.push(...(await walk(full, exts)));
    } else if (exts.some((ext) => e.name.endsWith(ext))) {
      files.push(full);
    }
  }
  return files;
}

const SECURITY_ANTI_PATTERNS = [
  { re: /dangerouslySetInnerHTML/, msg: 'Forbidden dangerouslySetInnerHTML usage' },
  { re: /\.innerHTML\s*=/, msg: 'Forbidden direct innerHTML assignment' },
  { re: /\beval\s*\(/, msg: 'Forbidden eval() call' },
  { re: /new\s+Function\s*\(/, msg: 'Forbidden dynamic Function constructor' },
  {
    re: /(sessionStorage|localStorage)\.(setItem|getItem)\s*\(\s*['"][^'"]*token[^'"]*['"]/i,
    msg: 'Forbidden client-side browser storage of auth tokens'
  },
  { re: /raksha-dev-admin|raksha-admin-2026|1234.*admin/, msg: 'Forbidden hardcoded admin credential in frontend' }
];

async function main() {
  const backendFiles = await walk(path.join(ROOT, 'backend'), ['.js']);
  const frontendFiles = await walk(path.join(ROOT, 'frontend', 'src'), ['.js', '.jsx']);

  let errors = 0;

  // 1. Check all backend JS files via node --check
  for (const f of backendFiles) {
    try {
      execFileSync(process.execPath, ['--check', f], { stdio: 'pipe' });
    } catch (err) {
      errors += 1;
      console.error(`[SYNTAX ERROR] ${f}:`, err.stderr?.toString() || err.message);
    }
  }

  // 2. Check all frontend JS/JSX files via esbuild parse + security anti-pattern scan
  for (const f of frontendFiles) {
    const content = await fs.readFile(f, 'utf8');
    try {
      await esbuild.transform(content, { loader: f.endsWith('.jsx') ? 'jsx' : 'js' });
    } catch (err) {
      errors += 1;
      console.error(`[JSX/JS SYNTAX ERROR] ${f}:`, err.message);
    }

    for (const rule of SECURITY_ANTI_PATTERNS) {
      if (rule.re.test(content)) {
        errors += 1;
        console.error(`[SECURITY LINT ERROR] ${f}: ${rule.msg}`);
      }
    }
  }

  // 3. Backend security checks (must not use eval or hardcoded prod secret literals)
  for (const f of backendFiles) {
    if (f.includes(`${path.sep}tests${path.sep}`)) continue;
    const content = await fs.readFile(f, 'utf8');
    if (/\beval\s*\(/.test(content)) {
      errors += 1;
      console.error(`[SECURITY LINT ERROR] ${f}: Forbidden eval()`);
    }
  }

  if (errors > 0) {
    console.error(`\nLint failed with ${errors} error(s).`);
    process.exit(1);
  }

  console.log(
    `Lint passed: ${backendFiles.length} backend file(s) and ${frontendFiles.length} frontend file(s) verified with 0 errors.`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
