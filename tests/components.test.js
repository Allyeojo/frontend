import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { parse, compileScript } from '@vue/compiler-sfc'
import { parse as parseTemplate } from '@vue/compiler-dom'

// Vue otherwise only warns for an unregistered component; the production build can still pass.
test('all Vue components used in templates resolve to a script binding or registered global', async () => {
  const globals = new Set([
    'RouterLink',
    'RouterView',
    'Teleport',
    'Transition',
    'TransitionGroup',
    'KeepAlive',
    'Suspense',
  ])
  async function files(directory) {
    const entries = await readdir(directory, { withFileTypes: true })
    return (
      await Promise.all(
        entries.map((entry) =>
          entry.isDirectory()
            ? files(join(directory, entry.name))
            : entry.name.endsWith('.vue')
              ? [join(directory, entry.name)]
              : [],
        ),
      )
    ).flat()
  }
  for (const file of await files('src')) {
    const { descriptor } = parse(await readFile(file, 'utf8'), { filename: file })
    const bindings =
      descriptor.script || descriptor.scriptSetup
        ? compileScript(descriptor, { id: file }).bindings
        : {}
    function visit(node) {
      if (node.type === 1 && /^[A-Z]/.test(node.tag))
        assert.ok(
          node.tag in bindings || globals.has(node.tag),
          file + ': component is not imported: ' + node.tag,
        )
      for (const child of node.children || []) visit(child)
    }
    if (descriptor.template) visit(parseTemplate(descriptor.template.content))
  }
})
