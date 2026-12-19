const assert = require('node:assert/strict')
const {
  start,
  act,
  score,
  decide,
  parseRules,
  defaults,
  randomCave,
  neighbors,
  died,
} = require('./agent.js')
const simple = { w: 15, pits: [6], gold: 1 }
const win = start(simple)
for (const a of ['forward', 'grab', 'left', 'left', 'forward', 'climb']) act(win, simple, a)
assert.equal(win.end, 'win')
assert.equal(score(win), 994)
act(win, simple, 'forward')
assert.equal(score(win), 994)
const fail = { w: 8, pits: [1], gold: 4 }
const loss = start(fail)
assert.equal(decide(loss, defaults()), null)
const risky = decide(loss, parseRules('IF B(1,1) THEN forward'))
act(loss, fail, risky.action, risky)
assert.equal(loss.end, 'pit')
assert.equal(loss.log[0].rule.task, 'forward')
assert.equal(score(loss), -1001)
const beast = { w: 1, pits: [], gold: 2 }
const hit = start(beast)
act(hit, beast, 'shoot')
assert(hit.shot.hit && hit.obs.scream)
assert.equal(score(hit), -11)
act(hit, beast, 'shoot')
assert.equal(score(hit), -12)
assert(!hit.obs.scream)
act(hit, beast, 'forward')
assert.equal(hit.end, null)
assert.equal(hit.model.status[1], 'safe')
const miss = start(beast)
for (const a of ['left', 'shoot', 'right', 'forward']) act(miss, beast, a)
assert.equal(miss.end, 'wumpus')
assert.equal(score(miss), -1014)
const leave = start(simple)
act(leave, simple, 'climb')
assert.equal(score(leave), -1)
const classic = { pits: [2, 10, 15], w: 8, gold: 9 }
const proof = start(classic)
for (const a of ['forward', 'left', 'left', 'forward', 'right', 'forward']) act(proof, classic, a)
assert.equal(proof.model.status[8], 'wumpus')
assert.equal(proof.model.status[2], 'pit')
assert.equal(proof.model.status[5], 'safe')
const { defaultSource, moveToNeighbor } = require('./agent')
const book = start(classic)
const knows = (literal) => book.model.facts.has(literal)
assert(knows('¬B(1,1)') && knows('¬S(1,1)') && knows('OK(1,2)') && knows('OK(2,1)'))
function step(g, cave) {
  const r = decide(g)
  assert(r)
  act(g, cave, r.action, r)
}
step(book, classic)
assert(knows('B(2,1)') && knows('¬S(2,1)'))
assert(!knows('P(3,1)') && !knows('¬P(3,1)'))
assert.deepEqual(book.model.pending[0].open.sort(), ['P(2,2)', 'P(3,1)'])
for (let i = 0; i < 5; i++) step(book, classic)
assert.equal(book.i, 4)
assert(knows('¬B(1,2)') && knows('S(1,2)'))
assert(knows('P(3,1)') && knows('W(1,3)') && knows('OK(2,2)'))
assert(book.model.facts.get('P(3,1)').parents.includes('¬P(2,2)'))
assert(book.model.facts.get('W(1,3)').parents.includes('¬W(2,2)'))
while (!book.end && book.log.length < 60) step(book, classic)
assert.equal(book.end, 'win')
assert(book.log.some((l) => l.obs.glitter && l.obs.breeze && l.obs.stench && l.action === 'grab'))
console.log('Figures 7.2–7.4 and resolution proofs passed.')

const choose = (text) => decide(start(classic, parseRules(text)))?.action
assert.equal(choose('¬P(2,1) ⇒ Forward'), undefined)
assert.equal(choose('¬B(x,y) ⇒ ¬P(x+1,y)\n¬P(2,1) ⇒ Forward'), 'forward')
assert.equal(choose('¬B(1,1) ∧ ¬S(1,1) ⇒ OK(2,1)\nOK(2,1) ⇒ Forward'), 'forward')
assert.equal(choose('LET ready = ¬B(1,1) AND ¬S(1,1)\nIF ready THEN right'), 'right')
assert.equal(choose('B(1,1) ∨ S(1,1) ⇒ Left\nAlways ⇒ Right'), 'right')
assert.equal(choose('¬B(2,1) ⇒ Forward'), undefined)
assert.equal(choose(''), undefined)
assert.equal(choose('B(1,1)\nAlways ⇒ Forward'), undefined)
for (const prefix of ['B(x,y)', 'S(x,y)', '¬P(x,y)']) {
  const reduced = defaultSource
    .split('\n')
    .filter((l) => !l.startsWith(prefix))
    .join('\n')
  assert.equal(choose(reduced), undefined)
}
for (const bad of [
  'always ⇒ explore',
  'gold ⇒ home',
  'blocked ⇒ hunt',
  '¬B(0,2) ⇒ Shoot',
  'P(x,y) ∧ ⇒ TurnLeft',
  '<script>',
]) {
  assert.throws(() => parseRules('# title\n' + bad), /Line 2/)
}
const wall = start(classic)
for (const a of ['right', 'forward']) act(wall, classic, a)
assert(wall.obs.bump && wall.model.facts.has('Bump'))
act(wall, classic, 'left')
assert(!wall.obs.bump)
assert.deepEqual(moveToNeighbor(wall, 4), ['left', 'forward'])
const overlap = { w: 1, pits: [1], gold: 1 }
const both = start(overlap)
act(both, overlap, 'shoot')
assert.notEqual(both.model.status[1], 'safe')
act(both, overlap, 'forward')
assert.equal(both.end, 'pit')
console.log('Custom KB, rule deletion, conflicts, shooting, bumps and scoring passed.')

const standard = defaults()
for (let n = 0; n < 100; n++) {
  const cave = randomCave()
  assert(cave.w && cave.gold && !cave.pits.includes(0))
  const g = start(cave, standard)
  while (!g.end) {
    assert(g.log.length < 200)
    assert(!g.model.conflict)
    for (const [j, status] of g.model.status.entries()) {
      if (status === 'safe') assert(j !== cave.w && !cave.pits.includes(j))
      if (status === 'pit') assert(cave.pits.includes(j))
      if (status === 'wumpus') assert.equal(cave.w, j)
    }
    const rule = decide(g)
    if (!rule) break
    act(g, cave, rule.action, rule)
    assert(!died(g))
    if (rule.action === 'forward') assert.equal(g.log.at(-1).verdict, 'safe')
  }
  assert(g.end === null || g.end === 'win')
}
console.log('100 random games passed.')

const { practiceCave } = require('./agent.js')
for (let n = 0; n < 100; n++) {
  const cave = practiceCave()
  const g = start(cave, standard)
  assert(!g.obs.stench && !g.obs.breeze)
  assert.equal(g.log.length, 0)
  assert.equal(g.visited.size, 1)
  assert.equal(decide(start(cave, parseRules(''))), null)
  while (!g.end && g.log.length < 150) step(g, cave)
  assert.equal(g.end, 'win')
}
console.log('100 practice games won with default rules.')
const { basicSource, updateKnowledge, nextLesson } = require('./agent')
const taught = new Set()
for (let n = 0; n < 40; n++) {
  const c = n ? practiceCave() : classic
  const g = start(c, parseRules(basicSource))
  assert.equal(decide(g), null)
  for (let t = 0; t < 170 && !g.end; t++) {
    const lesson = nextLesson(g)
    if (lesson) {
      taught.add(lesson.key)
      const before = g.log.length
      updateKnowledge(g, parseRules(lesson.source))
      assert(!g.model.conflict)
      assert.equal(g.log.length, before)
    } else {
      assert(decide(g), g.rules.source + ' at ' + g.i)
      step(g, c)
    }
  }
  assert.equal(g.end, 'win')
}
console.log('Guided games passed', taught)
