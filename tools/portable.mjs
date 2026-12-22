// Package the production build without remote fonts, model fetches or module
// imports. The resulting attachment can run under file:// on a laptop.
import { readdirSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs'
const text = (path) => readFileSync(path, 'utf8')
const uri = (path, mime) =>
  'data:' + mime + ';base64,' + readFileSync('dist/' + path).toString('base64')
let credits =
  text('public/credits.txt') + '\nAshlar material textures\n' + text('public/timber/LICENSE.txt')
for (const dep of [
  'three',
  '@fontsource/great-vibes',
  '@fontsource-variable/literata',
  '@fontsource-variable/schibsted-grotesk',
]) {
  credits += '\n' + dep + '\n' + text('node_modules/' + dep + '/LICENSE') + '\n'
}
writeFileSync('dist/credits.txt', credits)
let html = text('dist/index.html')
const js = html.match(/<script [^>]*src="\.\/(assets\/[^"]+\.js)"[^>]*><\/script>/)
const css = html.match(/<link [^>]*href="\.\/(assets\/[^"]+\.css)"[^>]*>/)
if (!js || !css) throw Error('Expected one production script and one stylesheet')
const styles = text('dist/' + css[1]).replace(
  /url\(["']?(?:\.\/)?([\w-]+\.woff2)["']?\)/g,
  (_, path) => 'url(' + uri('assets/' + path, 'font/woff2') + ')',
)
const code = text('dist/' + js[1]).replace(/<\/script/gi, '<\\/script')
html = html
  .replace(js[0], '')
  .replace(css[0], () => '<style>' + styles.replaceAll('../cats.webp', './cats.webp') + '</style>')
for (const [path, mime] of Object.entries({
  'cats.webp': 'image/webp',
  'paw.svg': 'image/svg+xml',
  'credits.txt': 'text/plain',
}))
  html = html.replaceAll('./' + path, uri(path, mime))
const timber = Object.fromEntries(
  readdirSync('dist/timber')
    .filter((f) => f.endsWith('.webp'))
    .map((f) => [f, uri('timber/' + f, 'image/webp')]),
)
html = html.replace(
  '</body>',
  () =>
    '<script type="application/json" id="timber-data">' +
    JSON.stringify(timber) +
    '</script></body>',
)
const data = text('dist/model.json').replaceAll('<', '\\u003c')
html = html.replace(
  '</body>',
  () =>
    '<script type="application/json" id="brick-data">' +
    data +
    '</script><script type="module">' +
    code +
    '</script></body>',
)
mkdirSync('output', { recursive: true })
writeFileSync('output/God-jul.html', html)
