/**
 * Every figure the README and the page's meta tags quote is held to the scores.
 * The sentences below are built from src/generated/measure.json and must be found
 * word for word, so a number typed into prose fails the build the moment the
 * scores move. The answers the README quotes must be the ones the models gave.
 */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url))
const m = JSON.parse(readFileSync(here('../src/generated/measure.json'), 'utf8'))
const readme = readFileSync(here('../README.md'), 'utf8')
const html = readFileSync(here('../index.html'), 'utf8')
const f = (n: number) => n.toLocaleString('en-US')
const pct = (x: number) => `${(x * 100).toFixed(1)}%`
const B = m.summary.base, T = m.summary.tuned, TR = m.training, W = m.worst
const minutes = Math.round(TR.seconds / 60)
const row = (g: { right: number; of: number; rate: number }) => `${g.right} of ${g.of} (${pct(g.rate)})`
type Q = { base: { right: boolean }; tuned: { right: boolean } }
const fixed = (m.questions as Q[]).filter((q) => !q.base.right && q.tuned.right).length
const broke = (m.questions as Q[]).filter((q) => q.base.right && !q.tuned.right).length
const trainedKinds = (m.families as { trained: boolean }[]).filter((x) => x.trained).length

const headline = `A LoRA adapter, trained in ${minutes} minutes on ${f(TR.examples)} examples, took a 1.5B model from ${pct(B.all.rate)} to ${pct(T.all.rate)} right on one shop's questions. On the kinds of question it never trained on: ${pct(B.split.unseen.rate)} to ${pct(T.split.unseen.rate)}.`
const claims = [
  `### ${headline}`,
  `${f(m.test.questions)} test questions about a seeded shop`,
  `| kinds of question it trained on, wordings it trained on, new values | ${row(B.split.seen)} | **${row(T.split.seen)}** |`,
  `| kinds of question it trained on, a wording it never saw | ${row(B.split.reworded)} | **${row(T.split.reworded)}** |`,
  `| kinds of question it never trained on | ${row(B.split.unseen)} | **${row(T.split.unseen)}** |`,
  `| all | ${row(B.all)} | ${row(T.all)} |`,
  `| answers that would not even run | ${B.all.errors} | ${T.all.errors} |`,
  `It fixed ${fixed} answers the base model got wrong and broke ${broke} it got right.`,
  `> ${W.question}`,
  `-- the base model, right\n${W.base}\n-- the tuned model, wrong\n${W.tuned}\n`,
  `The base model got this kind right ${W.baseRight} times in ${W.of}, and the tuned one ${W.tunedRight}.`,
  `${minutes} minutes of training on ${trainedKinds} kinds of question`,
  `${m.families.length} kinds of question, each asked three ways`,
  `the ${f(m.trainExamples)} training examples and the ${f(m.test.questions)} test questions`,
  `the trained LoRA adapter, ${(TR.adapterBytes / 1e6).toFixed(1)} MB`,
  `about ${minutes} minutes, writes adapter/`,
  `The counts above are for these ${f(m.test.questions)} questions and this run.`,
]
const fails = [
  ...claims.filter((x) => !readme.includes(x)).map((x) => `README does not say: "${x.replace(/\n/g, ' / ')}"`),
]
/*
 * And the h1 itself, by equality. The sentence is in the meta tags too, so
 * `html.includes(headline)` was satisfied by those while the h1 shipped empty,
 * and would be satisfied again by a figure typed into the h1 alone. The `<em>`
 * the page writes around one number is stripped before comparing, because the
 * markup carries it and the gate's sentence does not.
 */
const shippedH1 = (() => {
  const m1 = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)
  return m1 === null ? null : m1[1].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim()
})()
if (shippedH1 === null) fails.push('index.html has no h1, so the page ships no headline to a reader without javascript')
else if (shippedH1 === '') fails.push('index.html ships an empty h1, so a reader without javascript has no headline')
else if (shippedH1 !== headline) fails.push(`the h1 in index.html says\n      "${shippedH1}"\n      and the measurement says\n      "${headline}"`)

/*
 * And what a reader gets, which is not the same as what the markup contains.
 * Three breaks the auditor got past the check above on 2026-12-24.
 *
 * `hidden`, or display none, leaves every gate green and every reader without
 * a headline, which is the defect the h1 check exists for, arrived at from the
 * other side. A second h1 passes because only the first match is read. And the
 * head's own prose carries the same figures: it was held by an includes() of
 * the headline, loosely, and that line went out with this change, so for a few
 * hours the meta tags were held by nothing at all.
 */
const everyH1 = [...html.matchAll(/<h1\b([^>]*)>([\s\S]*?)<\/h1>/g)]
if (everyH1.length > 1) {
  fails.push(`index.html has ${everyH1.length} h1 elements and only the first one is held`)
}
for (const [, attrs] of everyH1) {
  if (/\bhidden\b/.test(attrs) || /display\s*:\s*none/i.test(attrs) || /visibility\s*:\s*hidden/i.test(attrs)) {
    fails.push('the h1 is hidden, so the sentence is in the file and no reader gets it')
  }
}

/*
 * The card's alt text is composed from the headline, so it is held to exactly
 * that: the fixed opening, then a prefix of the headline and nothing else.
 */
const altPrefix = 'The first screen of the sqltune page, headed: '
const alt = /<meta[^>]+property="og:image:alt"[^>]+content="([^"]*)"/.exec(html)
if (alt === null) {
  fails.push('index.html has no og:image:alt, so a paste into Slack describes the card to nobody')
} else if (!alt[1].startsWith(altPrefix)) {
  fails.push(`og:image:alt does not open with ${JSON.stringify(altPrefix)}`)
} else {
  const tail = alt[1].slice(altPrefix.length)
  const bare = headline.replace(/<[^>]+>/g, '')
  if (!bare.startsWith(tail.replace(/\.*$/, '')) && !bare.startsWith(tail)) {
    fails.push(`og:image:alt says it is headed ${JSON.stringify(tail)} and the headline is ${JSON.stringify(bare)}`)
  }
}

/*
 * And every number in the head's prose is one this gate can produce from the
 * measurement. Same rule as the workspace's check-head, sourced from the files
 * rather than from a screenshot, because these five have no card.json for that
 * gate to read.
 */
{
  const sayable = new Set()
  for (const claim of [...claims, headline].join(' ').match(/\d[\d,]*(?:\.\d+)?/g) ?? []) {
    sayable.add(claim)
    sayable.add(claim.replace(/,/g, ''))
  }
  for (const key of ['name="description"', 'property="og:description"', 'property="og:title"', 'property="og:image:alt"']) {
    const tag = new RegExp(`<meta[^>]+${key}[^>]+content="([^"]*)"`).exec(html)
    if (tag === null) continue
    for (const figure of tag[1].match(/\d[\d,]*(?:\.\d+)?/g) ?? []) {
      if (sayable.has(figure) || sayable.has(figure.replace(/,/g, ''))) continue
      fails.push(`${key.split('"')[1]} says ${figure}, which is not a figure this measurement produces`)
    }
  }
}

const DASHES = new RegExp(`[${String.fromCharCode(0x2013, 0x2014)}]| -{1,2} `)
if (DASHES.test(readme.replace(/```[\s\S]*?```/g, '').replace(/`[^`]*`/g, ''))) fails.push('README uses a dash as punctuation')
if (fails.length) { console.error(fails.map((x) => 'FAIL  ' + x).join('\n')); process.exit(1) }
console.log(`check:claims ok: ${claims.length} figures and quoted answers found in the README, the headline in index.html`)
