// Puts the page, its scripts and the Wasm module into one file that opens without a server.
import { readFile, writeFile } from 'node:fs/promises'

const read = name => readFile(new URL(`web/${name}`, import.meta.url), 'utf8')
const wasm = await readFile(new URL('dist/smirk.wasm', import.meta.url))
const notices = await readFile(new URL('THIRD-PARTY-NOTICES.md', import.meta.url), 'utf8')
const licence = await readFile(new URL('LICENSE', import.meta.url), 'utf8')

let page = await read('index.html')
for (const [tag, name] of page.matchAll(/<link rel="stylesheet" href="([^"]+)">/g)) {
  const css = await read(name)
  page = page.replace(tag, () => `<style>\n${css}</style>`)
}
for (const [tag, attributes, name] of page.matchAll(/<script([^>]*?) src="([^"]+)"><\/script>/g)) {
  const code = await read(name)
  page = page.replace(tag, () => `<script${attributes}>\n${code}</script>`)
}
page = page.replace(' data-inline="smirk.wasm">', () => `>${wasm.toString('base64')}`)
page = page.replace('<html', () => `<!--\n${licence}\n${notices}-->\n<html`)

await writeFile(new URL('dist/index.html', import.meta.url), page)
console.log(`dist/index.html: ${Math.round(page.length / 1024)} KB, of which Wasm ${Math.round(wasm.length / 1024)} KB`)
