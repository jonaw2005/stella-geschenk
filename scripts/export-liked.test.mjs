import assert from 'node:assert/strict'
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { createPdf, exportLiked } from './export-liked.mjs'

const state = { decisions: { kos: 'liked', malta: 'passed', unknown: 'liked' }, updatedAt: '2026-12-08T12:00:00Z' }
const destinations = [{ id: 'kos', title: 'Kos für zwei', country: 'Griechenland', activities: ['Strand'], description: 'Schöne Küste (Meer)' }, { id: 'malta', title: 'Malta' }]
function extractText(pdf) {
  return [...pdf.toString().matchAll(/<([0-9a-f]*)> Tj/g)].map((match) => Buffer.from(match[1], 'hex').toString('latin1')).join('\n')
}

test('exports only likes, retains unknown IDs and German characters; valid xref offsets', () => {
  const pdf = createPdf(state, destinations)
  const text = extractText(pdf)
  assert.match(text, /Kos für zwei/)
  assert.match(text, /Schöne Küste \(Meer\)/)
  assert.match(text, /unknown/)
  assert.doesNotMatch(text, /Malta/)
  const source = pdf.toString()
  const xref = Number(source.match(/startxref\n(\d+)/)[1])
  assert.equal(source.slice(xref, xref + 4), 'xref')
  const entries = [...source.matchAll(/^(\d{10}) 00000 n /gm)]
  entries.forEach((entry, index) => assert.ok(source.slice(Number(entry[1])).startsWith(`${index + 1} 0 obj\n`)))
  for (const match of source.matchAll(/\/Length (\d+) >>\nstream\n([\s\S]*?)endstream/g)) {
    assert.equal(Buffer.byteLength(match[2]), Number(match[1]))
  }
})

test('handles empty selections and paginates long content', () => {
  assert.match(extractText(createPdf({ ...state, decisions: {} }, [])), /Noch keine/)
  const pdf = createPdf(state, [{ ...destinations[0], description: 'Langer Text '.repeat(2000) }])
  assert.ok(Number(pdf.toString().match(/\/Count (\d+)/)[1]) > 1)
  assert.throws(() => createPdf({ decisions: { kos: 'invalid' }, updatedAt: '' }, []), /Ungültiger/)
})

test('never modifies source and creates independent byte-exact backups on repeated exports', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'reise-export-test-'))
  try {
    const stateFile = join(directory, 'selection-state.json')
    const destinationsFile = join(directory, 'destinations.json')
    const raw = JSON.stringify(state, null, 2) + '\n'
    await writeFile(stateFile, raw)
    await writeFile(destinationsFile, JSON.stringify(destinations))
    const options = { stateFile, destinationsFile, outputDir: directory }
    const first = await exportLiked(options)
    const second = await exportLiked(options)
    assert.notEqual(first, second)
    assert.equal(await readFile(stateFile, 'utf8'), raw)
    assert.equal(await readFile(join(first, 'selection-state.json'), 'utf8'), raw)
    assert.match(await readFile(join(first, 'liked-locations.pdf'), 'utf8'), /^%PDF-1.4/)
    await assert.rejects(exportLiked({ ...options, stateFile: join(directory, 'missing') }), /ENOENT/)
    await writeFile(stateFile, '{broken')
    await assert.rejects(exportLiked(options), SyntaxError)
    assert.equal(await readFile(stateFile, 'utf8'), '{broken')
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})