// Runs the app's real TypeScript modules in Node: `npm test`.
// React Native / Expo packages are replaced by the in-memory versions in ./fakes.mjs. Nothing here talks to a server.
import { registerHooks } from 'node:module';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import ts from 'typescript';

process.env.EXPO_PUBLIC_API_URL = 'https://crm.test';
globalThis.__DEV__ = false;
for (const level of ['log', 'warn', 'error']) console[level] = () => {};

const FAKES = new URL('./fakes.mjs', import.meta.url).href;
const FAKED = new Set([
  'react-native', 'expo-constants', 'expo-secure-store', 'expo-notifications', 'expo-router',
  '@react-native-async-storage/async-storage', 'react-native-toast-message',
  'lucide-react-native',
]);
const src = new URL('../src/', import.meta.url).href;
/** Screens-only modules the session code imports but these tests don't need. */
const STUBBED = [/\/queryPersister$/, /\/queryClient$/, /\/store\/use\w+Store$/, /\/useRolePermissionsStore$/, /\/tenantStore$/, /\/permissionStore$/, /\/safeNavigation$/, /\/ThemeContext$/, /\/downloadService$/];

const fakes = await import(FAKES);
globalThis.require = (name) => fakes.modules[name];

const facade = (name) => {
  const names = Object.keys(fakes.modules[name]).filter((key) => key !== 'default');
  return `import { modules } from ${JSON.stringify(FAKES)}; const m = modules[${JSON.stringify(name)}];
export default m.default; ${names.map((n) => `export const ${n} = m.${n};`).join('\n')}`;
};

registerHooks({
  resolve(specifier, context, next) {
    if (FAKED.has(specifier)) return { url: `fake:${specifier}`, shortCircuit: true };
    if (specifier.startsWith('.') && context.parentURL?.startsWith(src)) {
      if (STUBBED.some((pattern) => pattern.test(specifier))) return { url: 'fake:stores', shortCircuit: true };
      const base = fileURLToPath(new URL(specifier, context.parentURL));
      for (const file of [base, `${base}.ts`, `${base}.tsx`, `${base}/index.ts`, `${base}/index.tsx`]) {
        if (/\.tsx?$/.test(file) && existsSync(file)) return { url: pathToFileURL(file).href, shortCircuit: true };
      }
    }
    return next(specifier, context);
  },
  load(url, context, next) {
    if (url.startsWith('fake:')) return { format: 'module', source: facade(url.slice(5)), shortCircuit: true };
    if (/\.tsx?$/.test(url)) {
      const source = ts.transpileModule(readFileSync(fileURLToPath(url), 'utf8'), {
        fileName: fileURLToPath(url),
        compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
      }).outputText;
      return { format: 'module', source, shortCircuit: true };
    }
    return next(url, context);
  },
});
