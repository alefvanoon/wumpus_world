const cells = Array.from({ length: 16 }, (_, i) => i)
const coord = (i) => '(' + ((i % 4) + 1) + ', ' + (1 + Math.floor(i / 4)) + ')'
const neighbors = (i) =>
  [i + 1, i + 4, i - 1, i - 4].filter(
    (j) => j >= 0 && j < 16 && (Math.abs(i - j) === 4 || Math.floor(i / 4) === Math.floor(j / 4)),
  )
const bit = (i) => 1 << i
const mask = (list) => list.reduce((m, i) => m | bit(i), 0)
const adjacent = cells.map((i) => mask(neighbors(i)))

function perceive(cave, i) {
  return {
    i,
    breeze: !!(adjacent[i] & mask(cave.pits)),
    stench: !!(adjacent[i] & bit(cave.w)),
    glitter: i === cave.gold,
  }
}

const directions = ['East', 'North', 'West', 'South']
function ahead(i, dir) {
  const j = i + [1, 4, -1, -4][dir]
  return neighbors(i).includes(j) ? j : null
}
// Board taps use the shortest sequence of ordinary turns and one move.
function moveToNeighbor(g, target) {
  if (!neighbors(g.i).includes(target)) return []
  const direction = [1, 4, -1, -4].indexOf(target - g.i)
  const turns = [[], ['left'], ['left', 'left'], ['right']]
  return [...turns[(direction - g.dir + 4) % 4], 'forward']
}
function ray(i, dir) {
  let line = 0
  while ((i = ahead(i, dir)) !== null) line |= bit(i)
  return line
}
function randomCave() {
  const pick = (a) => a[Math.floor(Math.random() * a.length)]
  const squares = cells.slice(1)
  return { w: pick(squares), gold: pick(squares), pits: squares.filter(() => Math.random() < 0.2) }
}

// Screen practice layouts before play. Only the layout survives this
// check. A new game starts with no trace of the trial or its decisions.
function practiceCave() {
  const starter = defaults()
  for (let attempt = 0; attempt < 40; attempt++) {
    const cave = randomCave()
    if (cave.pits.includes(cave.gold) || cave.gold === cave.w) continue
    const entrance = perceive(cave, 0)
    if (entrance.breeze || entrance.stench) continue
    const trial = start(cave, starter)
    while (!trial.end && trial.log.length < 150) {
      const rule = decide(trial)
      if (!rule) break
      act(trial, cave, rule.action, rule)
    }
    if (trial.end === 'win') return cave
  }
  // Bounded fallback even with a degenerate random source. The first
  // eastward step reaches the gold and both entrance neighbors are safe.
  const cave = randomCave()
  cave.gold = 1
  cave.pits = cave.pits.filter((i) => i !== 1 && i !== 4)
  if (cave.w === 1 || cave.w === 4) cave.w = 15
  return cave
}

function observe(g, cave) {
  const last = g.log.at(-1)
  const obs = {
    ...perceive(cave, g.i),
    afterKill: !!g.shot?.hit,
    time: g.log.length,
    bump: last?.action === 'forward' && last.from === g.i,
    scream: last?.action === 'shoot' && g.shot?.time === g.log.length && !!g.shot.hit,
  }
  if (!g.visited.has(g.i)) {
    g.visited.add(g.i)
    g.history.push(obs)
    if (last) g.parents[g.i] = last.from
  }
  g.obs = { ...obs, glitter: obs.glitter && !g.carrying }
  updateKnowledge(g, g.rules)
}
function start(cave, rules = defaults()) {
  const g = {
    rules,
    parents: [],
    i: 0,
    dir: 0,
    visited: new Set(),
    history: [],
    carrying: false,
    shot: null,
    log: [],
    end: null,
  }
  observe(g, cave)
  return g
}
const names = {
  forward: 'Forward',
  left: 'Turn left',
  right: 'Turn right',
  shoot: 'Shoot',
  grab: 'Grab',
  climb: 'Climb',
}
const died = (g) => g.end === 'pit' || g.end === 'wumpus'
const score = (g) => (g.end === 'win' ? 1000 : died(g) ? -1000 : 0) - g.log.length - (g.shot ? 10 : 0)

function act(g, cave, action, rule = null) {
  if (g.end || !Object.hasOwn(names, action)) return
  const entry = { action, rule, from: g.i, dir: g.dir, obs: g.obs, event: '' }
  g.log.push(entry)
  switch (action) {
    case 'forward': {
      const j = ahead(g.i, g.dir)
      if (j === null) {
        entry.event = 'Bump! A wall blocks the way.'
        break
      }
      entry.verdict = g.model.status[j]
      g.i = j
      if (cave.pits.includes(j)) g.end = 'pit'
      else if (!g.shot?.hit && j === cave.w) g.end = 'wumpus'
      break
    }
    case 'left':
      g.dir = (g.dir + 1) % 4
      break
    case 'right':
      g.dir = (g.dir + 3) % 4
      break
    case 'shoot': {
      if (g.shot) {
        entry.event = 'No arrow left.'
        break
      }
      const line = ray(g.i, g.dir)
      g.shot = { time: g.log.length, line, hit: !!(line & bit(cave.w)) }
      g.model = null
      entry.event = g.shot.hit ? 'Scream! The Wumpus is dead.' : 'No scream. The arrow missed.'
      break
    }
    case 'grab':
      if (g.obs.glitter) {
        g.carrying = true
        entry.event = 'Gold collected.'
      } else entry.event = 'No gold here.'
      break
    case 'climb':
      if (!g.i) g.end = g.carrying ? 'win' : 'empty'
      else entry.event = 'You can only climb at (1, 1).'
  }
  if (!g.end) observe(g, cave)
  entry.to = g.i
  entry.score = score(g)
}

const examples = {
  breeze: 'B(x,y) ⇔ P(x+1,y) ∨ P(x-1,y) ∨ P(x,y+1) ∨ P(x,y-1)',
  stench: 'S(x,y) ⇔ W(x+1,y) ∨ W(x-1,y) ∨ W(x,y+1) ∨ W(x,y-1)',
  safe: '¬P(x,y) ∧ (¬W(x,y) ∨ Dead) ⇒ OK(x,y)',
  grab: 'Glitter ⇒ Grab',
  climb: 'Gold ∧ At(1,1) ⇒ Climb',
  fresh: '¬Gold ∧ OK(x,y) ∧ ¬V(x,y) ⇒ Fresh(x,y)',
  forward: 'Fresh(x,y) ∧ Ahead(x,y) ⇒ Forward',
  left: 'Fresh(x,y) ∧ OnLeft(x,y) ⇒ TurnLeft',
  right: 'Fresh(x,y) ∧ OnRight(x,y) ⇒ TurnRight',
  behind: 'Fresh(x,y) ∧ Behind(x,y) ⇒ TurnLeft',
  returnStep: 'Parent(x,y) ∧ OK(x,y) ∧ Ahead(x,y) ⇒ Forward',
  returnRight: 'Parent(x,y) ∧ OK(x,y) ∧ OnRight(x,y) ⇒ TurnRight',
  returnLeft: 'Parent(x,y) ∧ OK(x,y) ∧ (OnLeft(x,y) ∨ Behind(x,y)) ⇒ TurnLeft',
}
const defaultSource = Object.values(examples).join('\n')
const basicSource = examples.breeze

const predicates = [
  'B',
  'S',
  'P',
  'W',
  'OK',
  'V',
  'At',
  'Ahead',
  'OnLeft',
  'OnRight',
  'Behind',
  'Parent',
]
const flags = [
  'Gold',
  'Glitter',
  'Dead',
  'Arrow',
  'Bump',
  'Scream',
  'Wall',
  'East',
  'North',
  'West',
  'South',
  'Always',
]
const actions = {
  forward: 'forward',
  left: 'left',
  right: 'right',
  turnleft: 'left',
  turnright: 'right',
  shoot: 'shoot',
  grab: 'grab',
  climb: 'climb',
}
const symbol = (name, i) => name + '(' + ((i % 4) + 1) + ',' + (1 + Math.floor(i / 4)) + ')'
const opposite = (l) => (l.startsWith('¬') ? l.slice(1) : '¬' + l)

// Parse a propositional formula. x and y are placeholders for the 16
// ground instances. Off-board atoms are false, including at a corner.
function formula(text, known) {
  const tokens =
    text
      .replace(/\bNOT\b/gi, '¬')
      .replace(/\bAND\b/gi, '∧')
      .replace(/\bOR\b/gi, '∨')
      .match(/[a-z_][a-z_0-9]*|\d+|\S/gi) || []
  if (tokens.length > 180) throw Error('Split this formula into smaller sentences.')
  let pos = 0,
    variable = false
  const eat = (t) => tokens[pos] === t && !!++pos
  function expect(t) {
    if (!eat(t)) throw Error('Expected ' + t + '.')
  }
  function axis(v) {
    if (eat(v)) {
      variable = true
      const offset = eat('+') ? 1 : eat('-') ? -1 : 0
      if (offset) expect('1')
      return (n) => n + offset
    }
    const n = tokens[pos++]
    if (!/^[1-4]$/.test(n)) throw Error('Use 1–4 or ' + v + ' with an optional +1 or -1.')
    return () => Number(n)
  }
  function atom() {
    if (eat('¬')) return ['¬', atom()]
    if (eat('(')) {
      const child = parse(0)
      expect(')')
      return child
    }
    const word = tokens[pos++]
    const name = known.get(word?.toLowerCase())
    if (!name)
      throw Error('Unknown symbol “' + (word || '') + '”. Check the reference or define it first.')
    if (eat('(')) {
      if (flags.includes(name)) throw Error(name + ' has no coordinates.')
      const x = axis('x')
      expect(',')
      const y = axis('y')
      expect(')')
      return (i) => {
        const a = x((i % 4) + 1),
          b = y(Math.floor(i / 4) + 1)
        return a < 1 || a > 4 || b < 1 || b > 4 ? false : symbol(name, 4 * (b - 1) + a - 1)
      }
    }
    if (predicates.includes(name))
      throw Error('Add coordinates to ' + name + ', e.g. ' + name + '(x,y).')
    return () => name
  }
  function parse(min) {
    let node = atom()
    while (pos < tokens.length) {
      const op = tokens[pos],
        priority = ['⇔', '⇒', '∨', '∧'].indexOf(op)
      if (priority < min) break
      pos++
      node = [op, node, parse(priority + (op === '⇒' ? 0 : 1))]
    }
    return node
  }
  const tree = parse(0)
  if (pos !== tokens.length) throw Error('Unexpected ' + tokens[pos] + '.')
  return { tree, variable }
}

// Convert a grounded formula to conjunctive normal form. [] is true,
// [[]] is false. Limit expansion for large, nested custom expressions.
function cnf(tree, i, neg = false, budget = { left: 3000 }) {
  if (--budget.left < 0) throw Error('Split this formula into smaller sentences.')
  if (typeof tree === 'function') {
    const value = tree(i)
    if (value === false) return neg ? [] : [[]]
    return [[neg ? opposite(value) : value]]
  }
  const [op, a, b] = tree
  const rec = (node, invert = neg) => cnf(node, i, invert, budget)
  if (op === '¬') return rec(a, !neg)
  if (op === '⇔') return rec(['∧', ['⇒', a, b], ['⇒', b, a]])
  if (op === '⇒') return rec(['∨', ['¬', a], b])
  const left = rec(a),
    right = rec(b)
  if ((op === '∧') !== neg) return left.concat(right)
  budget.left -= left.length * right.length
  if (budget.left < 0) throw Error('Use a shorter disjunction.')
  return left
    .flatMap((l) => right.map((r) => [...new Set([...l, ...r])]))
    .filter((c) => !c.some((l) => c.includes(opposite(l))))
}

function parseRules(source) {
  const known = new Map([...predicates, ...flags].map((name) => [name.toLowerCase(), name]))
  const rules = { clauses: [], choices: [], source }
  for (const [index, raw] of source.split('\n').entries()) {
    const code = raw.split('#')[0].trim()
    if (!code) continue
    try {
      const normalized = code
        .replace(/^IF\s+(.+)\s+THEN\s+/i, '$1 ⇒ ')
        .replace(/^LET\s+(\w+)\s*=/i, '$1 ⇔ ')
      const choice = normalized.match(/^(.+)⇒\s*([a-z]+)$/i)
      const task = choice?.[2].toLowerCase()
      const action = Object.hasOwn(actions, task) ? actions[task] : null
      const condition = action ? choice[1].trim() : normalized
      // New propositions can be defined by implications or equivalences.
      const definition =
        normalized.match(/⇒\s*([a-z_]\w*)\s*\([^()]+\)\s*$/i) ||
        normalized.match(/^([a-z_]\w*)\s*(?:\([^()]+\))?\s*⇔/i)
      if (definition && !known.has(definition[1].toLowerCase()))
        known.set(definition[1].toLowerCase(), definition[1])
      const { tree, variable } = formula(condition, known)
      for (const i of variable ? cells : [0]) {
        const clauses = cnf(tree, i)
        if (action)
          rules.choices.push({ clauses, index, condition, action, task, i: variable ? i : null })
        else
          for (const literals of clauses)
            rules.clauses.push({ literals, reason: 'Line ' + (index + 1), index })
        if (rules.clauses.length + rules.choices.length > 8000) throw Error('Too many grounded clauses.')
      }
    } catch (error) {
      throw Error('Line ' + (index + 1) + ' · ' + error.message)
    }
  }
  return rules
}
const defaults = () => parseRules(defaultSource)

// TELL a new snapshot. Static percepts persist, while pose and inventory
// belong to this time only. No cave or hidden layout enters this function.
function knowledge(g, rules) {
  const facts = new Map(),
    clauses = [...rules.clauses]
  let conflict = null
  function tell(literal, reason, parents = [], clause = null) {
    if (facts.has(literal)) return false
    facts.set(literal, { reason, parents, clause })
    if (facts.has(opposite(literal)))
      conflict = 'Both ' + literal + ' and ' + opposite(literal) + ' follow from the KB.'
    return true
  }
  const flag = (name, value, reason = 'State at t=' + (g.log.length - (g.end ? 1 : 0))) =>
    tell(value ? name : opposite(name), reason)
  tell('OK(1,1)', 'Initial fact · safe entrance')
  for (const obs of g.history) {
    const why = 'Percept at t=' + obs.time
    flag(symbol('B', obs.i), obs.breeze, why)
    flag(symbol('S', obs.i), obs.stench, why)
    flag(symbol('P', obs.i), false, 'Survived at t=' + obs.time)
    if (!obs.afterKill) flag(symbol('W', obs.i), false, 'Survived at t=' + obs.time)
  }
  const location = g.end ? g.log.at(-1).from : g.i
  const front = ahead(location, g.dir)
  for (const i of cells) {
    for (const [name, value] of Object.entries({
      V: g.visited.has(i),
      At: i === location,
      Ahead: i === front,
      OnLeft: i === ahead(location, (g.dir + 1) % 4),
      OnRight: i === ahead(location, (g.dir + 3) % 4),
      Behind: i === ahead(location, (g.dir + 2) % 4),
      Parent: i === g.parents[location],
    }))
      flag(symbol(name, i), value)
  }
  for (const [name, value] of Object.entries({
    Gold: g.carrying,
    Glitter: g.obs.glitter,
    Arrow: !g.shot,
    Dead: !!g.shot?.hit,
    Bump: g.obs.bump,
    Scream: g.obs.scream,
    Wall: front === null,
    Always: true,
  }))
    flag(name, value)
  directions.forEach((name, d) => flag(name, g.dir === d))
  const monsters = cells.map((i) => symbol('W', i))
  clauses.push({ literals: monsters, reason: 'One Wumpus exists' })
  for (const [i, w] of monsters.entries()) {
    for (const other of monsters.slice(i + 1))
      clauses.push({ literals: [opposite(w), opposite(other)], reason: 'At most one Wumpus' })
  }
  if (g.shot) {
    const line = monsters.filter((_, i) => bit(i) & g.shot.line)
    if (g.shot.hit) clauses.push({ literals: line, reason: 'Scream after shooting along this line' })
    else for (const w of line) flag(w, false, 'Arrow missed')
  }
  // Unit resolution. Keep the actual clause and complementary facts so
  // every derived literal can be traced back to percepts and rule lines.
  let changed = true
  while (changed && !conflict) {
    changed = false
    for (const clause of clauses) {
      const { literals, reason } = clause
      if (literals.some((l) => facts.has(l))) continue
      const open = literals.filter((l) => !facts.has(opposite(l)))
      if (!open.length) {
        conflict = reason + ' contradicts known facts: ' + (literals.join(' ∨ ') || 'false') + '.'
        break
      }
      if (open.length === 1) {
        const parents = literals.filter((l) => l !== open[0]).map(opposite)
        if (tell(open[0], reason, parents, clause)) changed = true
      }
    }
  }
  const has = (name, i) => facts.has(symbol(name, i))
  const status = cells.map((i) =>
    conflict
      ? 'unknown'
      : has('P', i)
        ? 'pit'
        : has('W', i) && !g.shot?.hit
          ? 'wumpus'
          : has('OK', i)
            ? 'safe'
            : 'unknown',
  )
  const pending = clauses
    .filter((c) => c.index !== undefined && !c.literals.some((l) => facts.has(l)))
    .map((c) => ({ ...c, open: c.literals.filter((l) => !facts.has(opposite(l))) }))
    .filter((c) => c.open.length > 1 && c.open.every((l) => /^[PW]\(/.test(l)))
  return { facts, conflict, status, pending }
}
function updateKnowledge(g, rules) {
  g.rules = rules
  g.model = knowledge(g, rules)
}
function decide(g, rules = g.rules) {
  if (g.end) return null
  const model = rules === g.rules ? g.model : knowledge(g, rules)
  if (model.conflict) return null
  for (const row of rules.choices) {
    const premises = row.clauses.map((c) => c.find((l) => model.facts.has(l)))
    if (premises.every(Boolean)) return { ...row, premises }
  }
  return null
}
// Hints only inspect the student's current KB. Every action is still selected
// by decide() using the rules the student actually saved.
const lessonText = {
  breeze: [
    'What does a breeze tell us?',
    'A pit makes every adjacent square breezy. Without this link, a quiet square tells us nothing about pits.',
    'B(x,y) ⇒ P(x+1,y)',
    'A breeze does not locate a pit to the east. Any side neighbor could explain it.',
  ],
  stench: [
    'Can we rule out the Wumpus?',
    'The breeze rule only tells us about pits. We also need to connect stench to neighboring Wumpus locations.',
    'S(x,y) ⇒ W(x+1,y) ∨ W(x-1,y) ∨ W(x,y+1) ∨ W(x,y-1)',
    'This direction alone says what a stench means. To use the absence of stench, we also need the reverse implication.',
  ],
  safe: [
    'When is a room safe?',
    'A safe room must exclude both a pit and a live Wumpus. A dead Wumpus cannot hurt us.',
    '¬P(x,y) ∨ ¬W(x,y) ⇒ OK(x,y)',
    'OR accepts a room with a pit just because it has no Wumpus. Both hazards must be excluded.',
  ],
  fresh: [
    'Where should we explore?',
    'Mark a safe, unvisited room as Fresh. Stop exploring once the gold is in hand.',
    'OK(x,y) ∧ V(x,y) ⇒ Fresh(x,y)',
    'V means visited. This rule would lead us back to rooms we already know.',
  ],
  forward: [
    'Can we step forward?',
    'A fresh room is directly ahead. Connect that proof to a single movement.',
    'Fresh(x,y) ⇒ Forward',
    'A fresh room could be beside you while a pit is ahead. Check the direction as well.',
  ],
  left: [
    'How do we face the next room?',
    'A fresh room is on the left. Turn to face it before moving.',
    'Fresh(x,y) ∧ OnLeft(x,y) ⇒ Forward',
    'Forward moves along your current heading. It cannot enter a room to the left.',
  ],
  right: [
    'How do we face the next room?',
    'A fresh room is on the right. Turn to face it before moving.',
    'Fresh(x,y) ∧ OnRight(x,y) ⇒ Forward',
    'Forward would enter a different square. Turn toward the proven room first.',
  ],
  behind: [
    'How do we turn around?',
    'The fresh room is behind you. Start with one quarter turn and check the new heading again.',
    'Fresh(x,y) ∧ Behind(x,y) ⇒ Forward',
    'Forward moves away from the target. A half turn takes two actions.',
  ],
  grab: [
    'What does glitter mean?',
    'Gold is in this room. Give collecting it priority over walking away.',
    'Gold ⇒ Grab',
    'Gold means you already carry it. Glitter is the signal to pick it up.',
  ],
  climb: [
    'How do we finish?',
    'You have the gold and are at the entrance. Both facts should be required to leave.',
    'At(1,1) ⇒ Climb',
    'That would also end the game at the very start, before collecting any gold.',
  ],
  returnStep: [
    'How can we retrace a step?',
    'Parent marks the room you first entered from. It is safe and directly ahead. Move back after checking for fresh rooms.',
    'Parent(x,y) ∧ OK(x,y) ⇒ Forward',
    'The parent could be behind you. Moving forward is justified only when it is ahead.',
  ],
  returnRight: [
    'Which way leads back?',
    'The room you entered from is on your right. Turn toward it so you can retrace your steps.',
    'Parent(x,y) ∧ OnRight(x,y) ⇒ Forward',
    'Forward would take you away from the room on your right.',
  ],
  returnLeft: [
    'Which way leads back?',
    'The room you entered from is left or behind. Turn left once, then check your heading again.',
    'Parent(x,y) ∧ Behind(x,y) ⇒ Forward',
    'Forward cannot reach the room behind you. Turn first.',
  ],
}

function lessonInsert(source, key) {
  const order = Object.values(examples)
  const rank = (line) => order.indexOf(line.split('#')[0].trim())
  const lines = source ? source.split('\n') : []
  const at = lines.findIndex((line) => rank(line) > rank(examples[key]))
  lines.splice(at < 0 ? lines.length : at, 0, examples[key])
  return lines.join('\n')
}

function nextLesson(g) {
  if (g.end || g.model.conflict) return null
  const lines = g.rules.source.split('\n').map((line) => line.split('#')[0].trim())
  const has = (name, i) => g.model.facts.has(symbol(name, i))
  const current = decide(g)
  const suggest = (key, detail) => {
    if (lines.includes(examples[key])) return null
    const [title, why, wrong, feedback] = lessonText[key]
    return {
      key,
      title,
      why,
      wrong,
      feedback,
      detail,
      rule: examples[key],
      source: lessonInsert(g.rules.source, key),
    }
  }
  if (g.obs.glitter && current?.action !== 'grab') return suggest('grab', 'Glitter at ' + coord(g.i))
  if (g.carrying && !g.i && current?.action !== 'climb') return suggest('climb', 'Gold ∧ At(1,1)')
  // Respect an explicitly programmed action. A learned fallback can still
  // be preempted by a newly discovered, higher-priority exploration rule.
  if (current && !Object.values(examples).includes(lines[current.index])) return null
  const adjacentRooms = neighbors(g.i)
  if (!g.carrying) {
    for (const [key, name] of [
      ['breeze', 'P'],
      ['stench', 'W'],
      ['safe', 'OK'],
      ['fresh', 'Fresh'],
    ]) {
      if (lines.includes(examples[key])) continue
      const lesson = suggest(key, '')
      const after = knowledge(g, parseRules(lesson.source))
      if (after.conflict) continue
      const added = adjacentRooms
        .flatMap((i) => [symbol(name, i), '¬' + symbol(name, i)])
        .filter((l) => after.facts.has(l) && !g.model.facts.has(l))
      if (added.length) {
        lesson.detail = 'Goal · derive ' + added[0]
        return lesson
      }
    }
    for (const [dir, key] of [
      ['Ahead', 'forward'],
      ['OnLeft', 'left'],
      ['OnRight', 'right'],
      ['Behind', 'behind'],
    ]) {
      const target = adjacentRooms.find((i) => has('Fresh', i) && has(dir, i))
      if (target !== undefined)
        return suggest(key, symbol('Fresh', target) + ' ∧ ' + symbol(dir, target))
    }
  }
  if (current) return null
  const parent = g.parents[g.i]
  if (parent === undefined || !has('OK', parent)) return null
  const direction = ['Ahead', 'OnRight', 'Behind', 'OnLeft'].find((d) => has(d, parent))
  const key =
    direction === 'Ahead' ? 'returnStep' : direction === 'OnRight' ? 'returnRight' : 'returnLeft'
  return suggest(key, symbol('Parent', parent) + ' ∧ ' + symbol(direction, parent))
}

if (typeof module !== 'undefined')
  module.exports = {
    nextLesson,
    start,
    act,
    score,
    decide,
    parseRules,
    defaults,
    defaultSource,
    examples,
    basicSource,
    randomCave,
    practiceCave,
    neighbors,
    died,
    moveToNeighbor,
    knowledge,
    updateKnowledge,
  }
