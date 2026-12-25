import { registerHooks } from 'node:module'
import { existsSync } from 'node:fs'
import { resolve as resolvePath } from 'node:path'
import { pathToFileURL } from 'node:url'

const projectRoot = process.cwd()

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith('@/')) {
      const base = resolvePath(projectRoot, specifier.slice(2))
      const candidates = [base, `${base}.ts`, `${base}.tsx`, `${base}.js`, resolvePath(base, 'index.ts')]
      for (const candidate of candidates) {
        if (existsSync(candidate)) {
          return nextResolve(pathToFileURL(candidate).href, context)
        }
      }
    }
    if (specifier === 'next/server' || specifier === 'next/navigation' || specifier === 'next/headers') {
      return nextResolve(`${specifier}.js`, context)
    }
    if (
      (specifier.startsWith('./') || specifier.startsWith('../')) &&
      context.parentURL?.startsWith('file://') &&
      !context.parentURL.includes('/node_modules/')
    ) {
      const parentDir = resolvePath(new URL(context.parentURL).pathname, '..')
      const base = resolvePath(parentDir, specifier)
      for (const candidate of [
        `${base}.ts`,
        `${base}.tsx`,
        `${base}.js`,
        resolvePath(base, 'index.ts'),
        resolvePath(base, 'index.js'),
      ]) {
        if (existsSync(candidate) && (!existsSync(base) || candidate.endsWith('index.js') || candidate.endsWith('index.ts'))) {
          return nextResolve(pathToFileURL(candidate).href, context)
        }
      }
    }
    return nextResolve(specifier, context)
  },
  load(url, context, nextLoad) {
    if (url.endsWith('.json') && !context.importAttributes?.type) {
      return nextLoad(url, {
        ...context,
        importAttributes: { ...context.importAttributes, type: 'json' },
      })
    }
    return nextLoad(url, context)
  },
})
