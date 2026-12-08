import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { resolve, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'

// Small, dependency-free text PDF (PDF 1.4, standard Courier font).
// Latin-1 characters are retained; other accents are transliterated.
function printable(value) {
  return String(value).replace(/[–—]/g, '-').replace(/[‘’]/g, "'")
    .replace(/[“”„]/g, '"').replace(/…/g, '...').replace(/€/g, 'EUR')
    .replace(/[^\x20-\x7e\xa0-\xff]/gu, (char) => char.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^\x20-\x7e]/g, '?'))
}

export function createPdf(state, destinations) {
  if (!state || !state.decisions || Array.isArray(state.decisions) || typeof state.decisions !== 'object'
    || typeof state.updatedAt !== 'string'
    || Object.values(state.decisions).some((value) => !['liked', 'passed', 'unseen'].includes(value))) {
    throw new Error('Ungültiger Auswahlstand; Export abgebrochen.')
  }
  const liked = Object.entries(state.decisions).filter(([, value]) => value === 'liked').map(([id]) => id)
  const byId = new Map(destinations.map((destination) => [destination.id, destination]))
  const lines = []
  function add(text = '') {
    const words = printable(text).split(/\s+/)
    let line = ''
    for (let word of words) {
      if (line && line.length + word.length + 1 > 84) { lines.push(line); line = '' }
      while (word.length > 84) { lines.push(word.slice(0, 84)); word = word.slice(84) }
      line += `${line ? ' ' : ''}${word}`
    }
    lines.push(line)
  }
  add('Unsere Lieblingsreiseziele')
  add(`${liked.length} Favoriten | Gespeicherter Stand: ${state.updatedAt}`)
  add('')
  if (!liked.length) add('Noch keine Reiseziele als Favoriten gespeichert.')
  for (const [index, id] of liked.entries()) {
    const destination = byId.get(id)
    add(`${index + 1}. ${destination?.title || id}`)
    if (!destination) {
      add('Dieses gespeicherte Ziel ist im aktuellen Katalog nicht enthalten.')
    } else {
      add(`${destination.country} | ${destination.duration} | ${destination.travelTime}`)
      add(destination.description)
      add(`Anreise: ${destination.originNote}`)
      for (const activity of destination.activities || []) add(`- ${activity}`)
      for (const [label, entries] of [['Unterkunft', destination.accommodations], ['Essen', destination.foodSpots]]) {
        for (const entry of entries || []) {
          add(`${label}: ${entry.text}`)
          if (entry.url) add(entry.url)
        }
      }
      add(`Planung: ${destination.planningNote}`)
      add(`Budget: ${destination.budgetNote}`)
      if (destination.officialUrl) add(destination.officialUrl)
    }
    add('')
  }
  const pages = []
  for (let index = 0; index < lines.length; index += 52) pages.push(lines.slice(index, index + 52))
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, index) => `${4 + index * 2} 0 R`).join(' ')}] >>`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Courier /Encoding /WinAnsiEncoding >>',
  ]
  pages.forEach((page, index) => {
    const text = [...page, ...Array(53 - page.length).fill(''), `Seite ${index + 1} / ${pages.length}`]
    const stream = `BT /F1 10 Tf 13.5 TL 42 795 Td\n${text.map((line) => `<${Buffer.from(line, 'latin1').toString('hex')}> Tj T*`).join('\n')}\nET\n`
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents ${5 + index * 2} 0 R >>`)
    objects.push(`<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}endstream`)
  })
  let pdf = '%PDF-1.4\n'
  const offsets = [0]
  objects.forEach((object, index) => {
    offsets.push(Buffer.byteLength(pdf))
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`
  })
  const xref = Buffer.byteLength(pdf)
  pdf += `xref\n0 ${offsets.length}\n0000000000 65535 f \n`
  pdf += offsets.slice(1).map((offset) => `${String(offset).padStart(10, '0')} 00000 n \n`).join('')
  pdf += `trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`
  return Buffer.from(pdf)
}

export async function exportLiked({ stateFile, destinationsFile, outputDir }) {
  // Read once: PDF and recoverable backup describe the exact same snapshot.
  const raw = await readFile(stateFile)
  const state = JSON.parse(raw.toString('utf8'))
  const destinations = JSON.parse(await readFile(destinationsFile, 'utf8'))
  const pdf = createPdf(state, destinations)
  await mkdir(outputDir, { recursive: true })
  const directory = await mkdtemp(join(outputDir, 'liked-'))
  await writeFile(join(directory, 'selection-state.json'), raw, { flag: 'wx', mode: 0o600 })
  await writeFile(join(directory, 'liked-locations.pdf'), pdf, { flag: 'wx', mode: 0o600 })
  return directory
}

if (process.argv[1] === '-' || (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url))) {
  try {
    const { values } = parseArgs({ options: {
      state: { type: 'string' }, content: { type: 'string' }, output: { type: 'string' },
    } })
    const root = process.argv[1] === '-' ? '/app' : fileURLToPath(new URL('..', import.meta.url))
    console.log(await exportLiked({
      stateFile: resolve(values.state || join(process.env.DATA_DIR || join(root, 'data'), 'selection-state.json')),
      destinationsFile: resolve(values.content || join(root, 'src/content/destinations.generated.json')),
      outputDir: resolve(values.output || join(root, 'exports')),
    }))
  } catch (error) {
    console.error(`Export fehlgeschlagen: ${error.message}`)
    process.exitCode = 1
  }
}