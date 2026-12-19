const $ = (id) => document.getElementById(id)
const svg = (name) =>
  `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2">${icons[name]}</svg>`
document.querySelectorAll('[data-icon]').forEach((el) => (el.outerHTML = svg(el.dataset.icon)))
function applyTheme(theme) {
  document.documentElement.dataset.theme = theme
  const dark = theme === 'dark'
  const toggle = $('theme')
  toggle.title = dark ? 'Switch to light theme' : 'Switch to dark theme'
  toggle.setAttribute('aria-label', toggle.title)
  toggle.innerHTML = svg(dark ? 'sun' : 'moon')
}
applyTheme(document.documentElement.dataset.theme)
$('theme').onclick = () => {
  preferredTheme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'
  applyTheme(preferredTheme)
  try {
    localStorage.setItem('wumpusTheme', preferredTheme)
  } catch {}
}
colorPreference.addEventListener('change', (event) => {
  if (!preferredTheme) applyTheme(event.matches ? 'dark' : 'light')
})

logo($('logo'))
const dialog = document.querySelector('dialog')
const list = (arr) => new Intl.ListFormat('en').format(arr.map(coord))
let cave,
  game,
  timer,
  auto = true,
  learning = true,
  reveal = false,
  loop = false,
  speed = 1
function loadProgram(key, fallback) {
  try {
    const text = JSON.parse(localStorage.getItem(key))
    if (typeof text === 'string') {
      parseRules(text)
      return text
    }
  } catch {}
  return fallback
}
const programs = {
  wumpusKB: loadProgram('wumpusKB', defaultSource),
  wumpusLesson: loadProgram('wumpusLesson', basicSource),
}
let source = programs.wumpusLesson,
  rules = parseRules(source)
function storeRules(text) {
  rules = parseRules(text)
  source = text
  const key = learning ? 'wumpusLesson' : 'wumpusKB'
  programs[key] = source
  try {
    localStorage.setItem(key, JSON.stringify(source))
  } catch {}
  updateKnowledge(game, rules)
  loop = false
  render()
}
function changeLine(index, first) {
  const lines = source.split('\n')
  if (index >= 0) lines.splice(index, 1)
  if (first) lines.unshift(first)
  storeRules(lines.join('\n'))
}
const ruleText = ({ condition, task }) => condition + ' ⇒ ' + task
const endings = {
  win: 'Escaped with gold',
  pit: 'Fell into a pit',
  wumpus: 'Eaten by the Wumpus',
  empty: 'Left without gold',
}
function explain(g) {
  const { model, obs } = g,
    last = g.log.at(-1)
  if (g.end === 'win')
    return [
      'Gold recovered in ' + g.log.length + ' actions.',
      'Open the knowledge base to inspect the final proof.',
    ]
  if (g.end)
    return [
      last.rule
        ? 'Line ' + (last.rule.index + 1) + ' · ' + ruleText(last.rule)
        : 'Manual action from ' + coord(last.from),
      died(g)
        ? 'Entered ' +
          coord(g.i) +
          ' with the KB verdict “' +
          last.verdict +
          '”. The proof shows the evidence before entry.'
        : 'Climbing without gold ends the game.',
    ]
  if (model.conflict)
    return [model.conflict, 'Resolve the contradiction before continuing in Automatic.']
  const result = []
  const local = neighbors(g.i)
  const safe = local.filter((i) => model.status[i] === 'safe')
  const hazards = cells.filter((i) => ['pit', 'wumpus'].includes(model.status[i]))
  if (last?.event) result.push(last.event)
  result.push(
    '<strong>TELL</strong> · ' +
      [obs.breeze ? 'B' : '¬B', obs.stench ? 'S' : '¬S'].map((n) => symbol(n, g.i)).join(' ∧ '),
  )
  if (learning && !safe.length) {
    const exclusions = local
      .flatMap((i) => ['P', 'W'].map((n) => '¬' + symbol(n, i)))
      .filter((l) => model.facts.has(l))
    if (exclusions.length) result.push('Ruled out · ' + exclusions.join(', '))
  }
  if (model.pending.length)
    result.push('Unresolved · ' + model.pending.map((c) => c.open.join(' ∨ ')).join(' · '))
  if (hazards.length)
    result.push(
      'Inferred · ' + hazards.map((i) => symbol(model.status[i] === 'pit' ? 'P' : 'W', i)).join(', '),
    )
  result.push(
    safe.length ? '<span class="safe">OK</span> · ' + list(safe) : 'No adjacent square has an OK proof.',
  )
  return result
}
function recommendation() {
  const g = game,
    r = g.log.at(-1)?.rule
  if (g.end === 'win') return null
  if (g.tipApplied) return { text: 'Rule updated', detail: 'Retry to test the change.' }
  if (g.end && r) {
    const unsafe = g.model.facts.get(symbol('OK', g.i))?.clause?.index
    if (died(g) && unsafe !== undefined) {
      return {
        text: 'Review the OK proof on line ' + (unsafe + 1),
        detail:
          'Your KB marked the fatal square safe. Trace the premises before retrying. Require both pit and live Wumpus exclusion.',
      }
    }
    const row = rules.choices.find(
      (row) => row.index === r.index && row.condition === r.condition && row.action === r.action,
    )
    if (row)
      return {
        text: 'Delete line ' + (row.index + 1) + ' · ' + ruleText(row),
        detail: died(g)
          ? 'Check the proof of OK before moving. A wrong premise can make a dangerous cell look safe.'
          : 'Require Gold before climbing.',
        apply: () => changeLine(row.index),
      }
  }
  if (g.model.conflict)
    return {
      text: 'Conflicting knowledge',
      detail: 'Inspect the clauses and edit the conflicting rule.',
    }
  if (g.end)
    return {
      text: 'Check your movement rule',
      detail:
        'Use Ahead(x,y) ∧ OK(x,y) ⇒ Forward for safe entry. Require Gold ∧ At(1,1) before climbing.',
    }
  if (!g.log.length && (g.obs.breeze || g.obs.stench)) {
    const reason = g.obs.breeze
      ? 'A breeze means at least one of (2,1) and (1,2) contains a pit. Turning gives no new evidence.'
      : 'The Wumpus is in one of the two neighboring squares. A shot could narrow it down.'
    return {
      text: 'Neither first step is proven safe',
      detail: reason + ' Start a practice cave or take over manually.',
    }
  }
  const addition = g.obs.glitter
    ? 'Glitter ⇒ Grab'
    : g.carrying && !g.i
      ? 'Gold ∧ At(1,1) ⇒ Climb'
      : !rules.clauses.some((c) => c.literals.some((l) => l.startsWith('OK(')))
        ? '¬P(x,y) ∧ (¬W(x,y) ∨ Dead) ⇒ OK(x,y)'
        : g.model.status[ahead(g.i, g.dir)] === 'safe'
          ? 'Ahead(x,y) ∧ OK(x,y) ⇒ Forward'
          : null
  if (addition)
    return {
      text: 'Add ' + addition,
      detail: 'Check the premises in your knowledge base.',
      apply: () => changeLine(-1, addition),
    }
  return {
    text: 'No rule selects an action',
    detail:
      'Check the proof and your action rules. You can also switch to Manual without losing progress.',
  }
}
function render() {
  const g = game,
    r = decide(g, rules)
  const visible = reveal || !!g.end
  paint($('board'), g, visible, cave)
  renderTargets(g)
  const annotations = $('annotations')
  annotations.replaceChildren()
  for (const i of cells) {
    const labels = []
    if (visible) {
      if (cave.pits.includes(i) && cave.w === i && !g.shot?.hit) labels.push('W!')
      if (cave.gold === i && !g.carrying && (cave.pits.includes(i) || (cave.w === i && !g.shot?.hit)))
        labels.push('Gold')
    } else {
      const record = g.history.find((o) => o.i === i)
      if (record?.breeze) labels.push('B')
      if (record?.stench) labels.push('S')
      for (const name of ['P', 'W']) {
        if (g.model.pending.some((c) => c.open.includes(symbol(name, i)))) labels.push(name + '?')
      }
    }
    if (!labels.length) continue
    const tag = document.createElement('span')
    tag.style.gridColumn = (i % 4) + 1
    tag.style.gridRow = 4 - Math.floor(i / 4)
    tag.textContent = labels.join(' ')
    annotations.append(tag)
  }
  $('board').ariaLabel =
    'Player at ' +
    coord(g.i) +
    ' facing ' +
    directions[g.dir] +
    '. ' +
    cells
      .map(
        (j) =>
          coord(j) +
          ' ' +
          (!visible
            ? g.model.status[j]
            : cave.pits.includes(j)
              ? 'pit'
              : cave.w === j && !g.shot?.hit
                ? 'Wumpus'
                : cave.gold === j && !g.carrying
                  ? 'gold'
                  : 'safe'),
      )
      .join(', ')
  $('reveal').innerHTML =
    svg(visible ? 'eye-off' : 'eye') + (g.end ? 'Revealed' : visible ? 'Hide world' : 'Reveal world')
  $('reveal').disabled = !!g.end
  $('reveal').setAttribute('aria-pressed', visible)
  $('score').textContent = 'Score ' + score(g)
  $('learn').setAttribute('aria-pressed', learning)
  $('manual').setAttribute('aria-pressed', !auto)
  $('auto').setAttribute('aria-pressed', auto && !learning)
  $('step').textContent = g.log.length + ' action' + (g.log.length === 1 ? '' : 's')
  $('direction').textContent = ['→', '↑', '←', '↓'][g.dir] + ' ' + directions[g.dir]
  $('arrow').textContent = (g.shot ? '0 arrows' : '1 arrow') + (g.carrying ? ' · Gold' : '')
  $('position').textContent = (died(g) ? 'before loss at ' : 'at ') + coord(g.obs.i)
  $('chips').innerHTML = [
    ['wind', 'breeze'],
    ['waves-vertical', 'stench'],
    ['sparkles', 'glitter'],
    ['triangle-alert', 'bump'],
    ['waves-vertical', 'scream'],
  ]
    .map(
      ([icon, key]) =>
        '<span class="chip ' +
        (g.obs[key] ? 'active' : '') +
        '">' +
        svg(icon) +
        (g.obs[key] ? key[0].toUpperCase() + key.slice(1) : 'No ' + key) +
        '</span>',
    )
    .join('')
  $('summary').innerHTML = svg(g.end ? 'flag' : 'brain-circuit') + (endings[g.end] || 'Knowledge base')
  $('facts').innerHTML = explain(g)
    .map((s) => '<li>' + s + '</li>')
    .join('')
  const lesson = learning ? nextLesson(g) : null
  document.body.classList.toggle('guiding', Boolean(lesson))
  $('result').hidden = true
  const tip = !lesson && (g.end || (auto && !r)) ? recommendation() : null
  const action = $('action')
  if (lesson) {
    const count = source.split('\n').filter((l) => l.split('#')[0].trim()).length
    action.innerHTML =
      svg('brain-circuit') +
      '<div><small>Learn · ' +
      count +
      ' rule' +
      (count === 1 ? '' : 's') +
      '</small><strong>' +
      lesson.title +
      '</strong><div>' +
      lesson.why +
      '</div></div>'
  } else if (tip) {
    action.innerHTML =
      svg('list-checks') +
      '<div><small>Rule tip</small><strong>' +
      tip.text +
      '</strong><div>' +
      tip.detail +
      '</div></div>' +
      (tip.apply ? '<button id="apply">Apply</button>' : '')
    if (tip.apply)
      $('apply').onclick = () => {
        if (g.end) g.tipApplied = true
        tip.apply()
        editRules()
      }
  } else {
    const heading = g.end
      ? 'Final score'
      : loop
        ? 'Paused · repeated state'
        : r
          ? 'Line ' + (r.index + 1) + ' · ' + r.condition
          : 'No matching rule'
    const message = g.end
      ? score(g) + ' points'
      : loop
        ? 'Change your rule order'
        : r
          ? names[r.action] + (r.i === null ? '' : ' · ' + coord(r.i))
          : 'Choose a manual action'
    action.innerHTML =
      svg(g.end ? 'flag' : 'move-right') +
      '<div><small>' +
      heading +
      '</small><strong>' +
      message +
      '</strong></div>'
  }
  const controls = $('controls')
  const stalled = auto && !g.end && (!r || lesson)
  controls.className = g.end || stalled ? 'ended' : auto ? 'automatic' : 'manual'
  if (g.end)
    controls.innerHTML =
      '<button data-do="retry">Retry cave</button><button class="primary" data-do="new">New cave</button>'
  else if (lesson) {
    controls.innerHTML =
      '<button data-do="lesson" class="primary">Choose a rule</button><button data-do="write">Write my own</button>'
    controls.querySelector('[data-do=lesson]').onclick = () => openLesson(lesson)
  } else if (stalled)
    controls.innerHTML =
      !g.log.length && !g.obs.breeze && !g.obs.stench
        ? '<button data-do="edit" class="primary">Edit rules</button><button data-do="manual">Play manually</button>'
        : '<button data-do="new" class="primary">New practice cave</button><button data-do="manual">Play manually</button>'
  else if (auto)
    controls.innerHTML =
      '<button data-do="play" class="primary">' +
      svg(timer ? 'pause' : 'play') +
      (timer ? 'Pause' : 'Play') +
      '</button><button data-do="step">' +
      svg('step-forward') +
      'Step</button><button data-do="speed" aria-label="Change playback speed">' +
      speed +
      '×</button>'
  else
    controls.innerHTML = ['left', 'forward', 'right', 'shoot', 'grab', 'climb']
      .map(
        (a) =>
          '<button data-do="' +
          a +
          '" ' +
          (a === 'shoot' && g.shot ? 'disabled' : '') +
          ' class="' +
          (a === 'forward' ? 'primary' : '') +
          '">' +
          names[a] +
          (shortcuts[a] ? '<kbd>' + shortcuts[a] + '</kbd>' : '') +
          '</button>',
      )
      .join('')
}
const shortcuts = { left: 'Q', right: 'E', shoot: 'F', grab: 'G', climb: 'C' }
const movementKeys = {
  arrowright: 0,
  d: 0,
  arrowup: 1,
  w: 1,
  arrowleft: 2,
  a: 2,
  arrowdown: 3,
  s: 3,
}
const keys = Object.fromEntries(
  Object.entries(shortcuts).map(([action, key]) => [key.toLowerCase(), action]),
)
function manualAction(actions) {
  if (auto || game.end || dialog.open) return
  for (const action of actions) act(game, cave, action)
  render()
}
document.addEventListener('keydown', (e) => {
  if (
    auto ||
    game.end ||
    dialog.open ||
    e.defaultPrevented ||
    e.isComposing ||
    e.ctrlKey ||
    e.metaKey ||
    e.altKey ||
    e.shiftKey ||
    e.target.isContentEditable ||
    e.target.closest('textarea, input, select')
  )
    return
  const key = e.key.toLowerCase()
  const direction = movementKeys[key]
  if (direction === undefined && !keys[key]) return
  e.preventDefault()
  if (e.repeat) return
  if (direction === undefined) return manualAction([keys[key]])
  const target = ahead(game.i, direction)
  if (target !== null) manualAction(moveToNeighbor(game, target))
})

function renderTargets(g) {
  const targets = $('targets'),
    hint = $('boardHint')
  targets.hidden = auto || !!g.end
  $('keyHint').hidden = targets.hidden
  hint.hidden = auto && !g.end
  if (g.end) hint.textContent = endings[g.end] + ' · ' + score(g) + ' points'
  targets.replaceChildren()
  if (targets.hidden) return
  const self = g.obs.glitter ? 'Grab' : g.carrying && g.i === 0 ? 'Climb' : 'Actions'
  const clues = ['breeze', 'stench', 'glitter'].filter((key) => g.obs[key])
  hint.textContent =
    g.log.length === 0
      ? 'Tap a neighbor to move. Costs include turns. '
      : (g.log.at(-1).event || (clues.length ? 'Clues · ' + clues.join(', ') : 'No clues')) + ' '
  hint.textContent +=
    self === 'Actions'
      ? 'Tap the explorer for actions.'
      : 'Tap the explorer to ' + self.toLowerCase() + '.'
  for (const i of [g.i, ...neighbors(g.i)]) {
    const button = document.createElement('button')
    button.style.gridColumn = (i % 4) + 1
    button.style.gridRow = 4 - Math.floor(i / 4)
    const steps = moveToNeighbor(g, i)
    const label = steps.length
      ? 'Move to ' + coord(i) + ' · ' + steps.length + (steps.length === 1 ? ' point' : ' points')
      : self
    button.title = label
    button.setAttribute('aria-label', label)
    button.innerHTML =
      '<span>' + (steps.length ? '−' + steps.length : self === 'Actions' ? '•••' : self) + '</span>'
    button.onclick = () => {
      if (steps.length) manualAction(steps)
      else if (self !== 'Actions') manualAction([self.toLowerCase()])
      else showExplorer()
    }
    targets.append(button)
  }
}
function showExplorer() {
  show(
    'Facing ' + directions[game.dir],
    `
    <p>Turn to aim or shoot straight ahead. Each turn costs 1 point. Shooting costs 11.</p>
    <div id="explorer">${['left', 'right', 'shoot', 'grab', 'climb']
      .map(
        (action) =>
          '<button data-act="' +
          action +
          '" ' +
          ((action === 'shoot' && game.shot) ||
          (action === 'climb' && game.i) ||
          (action === 'grab' && !game.obs.glitter)
            ? 'disabled'
            : '') +
          '>' +
          names[action] +
          '</button>',
      )
      .join('')}</div>`,
  )
  $('explorer').onclick = (e) => {
    if (!e.target.dataset.act) return
    dialog.close()
    manualAction([e.target.dataset.act])
  }
}

function pause() {
  clearInterval(timer)
  timer = null
}
function restart(fresh) {
  pause()
  if (fresh) cave = practiceCave()
  game = start(cave, rules)
  reveal = loop = false
  render()
}
function mode(value, guided = false) {
  learning = guided
  source = learning ? programs.wumpusLesson : programs.wumpusKB
  rules = parseRules(source)
  updateKnowledge(game, rules)
  game.tipApplied = false
  pause()
  auto = value
  loop = false
  render()
}
$('learn').onclick = () => mode(true, true)
$('manual').onclick = () => mode(false)
$('auto').onclick = () => mode(true)
$('new').onclick = () => restart(true)
$('reset').onclick = () => restart(false)
$('reveal').onclick = () => {
  reveal = !reveal
  render()
}
const seen = new Set()
function tick() {
  const r = decide(game, rules)
  const key = [
    game.i,
    game.dir,
    mask([...game.visited]),
    game.carrying,
    !!game.shot,
    game.obs.bump,
    game.obs.scream,
  ].join()
  if (timer && seen.has(key)) {
    loop = true
    pause()
  } else if (r) {
    seen.add(key)
    act(game, cave, r.action, r)
  }
  if (!decide(game, rules) || (learning && nextLesson(game))) pause()
  render()
}
function run() {
  timer = setInterval(tick, 1150 / speed)
}
$('controls').onclick = (e) => {
  const a = e.target.closest('button')?.dataset.do
  if (!a || a === 'lesson') return
  if (a === 'write') return editRules(true)
  loop = false
  if (a === 'manual') return mode(false)
  if (a === 'edit') return editRules()
  if (a === 'retry' || a === 'new') return restart(a === 'new')
  if (a === 'speed') {
    speed = speed === 2 ? 0.5 : speed * 2
    if (timer) {
      pause()
      run()
    }
  } else if (a === 'play') {
    if (timer) pause()
    else {
      seen.clear()
      run()
      tick()
    }
  } else if (a === 'step') {
    pause()
    tick()
  } else return manualAction([a])
  render()
}
$('close').onclick = () => dialog.close()
function show(title, html) {
  pause()
  render()
  $('title').textContent = title
  $('body').innerHTML = html
  if (!dialog.open) dialog.showModal()
  dialog.scrollTop = 0
}
restart(true)
function openLesson(lesson) {
  const options = [lesson.rule, lesson.wrong]
  if (Math.random() < 0.5) options.reverse()
  show(
    lesson.title,
    `
    <p>${lesson.why}</p>
    <p class="challenge">At ${coord(game.i)} you observe ${game.obs.breeze ? 'a breeze' : 'no breeze'} and ${game.obs.stench ? 'a stench' : 'no stench'}. ${lesson.key === 'stench' ? 'S means stench and W is the Wumpus. The symbol ⇔ connects both directions of a rule.' : lesson.key === 'safe' ? 'P means pit, W means Wumpus and ¬ means “no”.' : lesson.key === 'fresh' ? 'V means visited and Gold means carrying the gold.' : ''}</p>
    <p><strong>${lesson.detail}</strong></p>
    <h3>Which rule should we add?</h3>
    <div id="options">${options.map((rule) => '<button><code>' + rule + '</code></button>').join('')}</div>
    <div id="answer" role="status">Choose a rule to test it against the current evidence.</div>
    <div class="editbuttons"><button id="write">Write my own</button><button class="primary" id="accept" disabled>Add rule</button></div>`,
  )
  const answer = $('answer')
  const compiled = parseRules(lesson.source)
  const after = knowledge(game, compiled)
  const added = [...after.facts.keys()].filter((l) => !game.model.facts.has(l))
  const next = decide(game, compiled)
  const effect =
    after.conflict ||
    (added.length
      ? 'New facts · ' + added.slice(0, 5).join(', ') + (added.length > 5 ? ' …' : '')
      : next
        ? 'Next action · ' + names[next.action]
        : 'Rule saved for matching situations.')
  const buttons = [...$('options').querySelectorAll('button')]
  buttons.forEach(
    (button, i) =>
      (button.onclick = () => {
        const right = options[i] === lesson.rule
        buttons.forEach((b) => b.removeAttribute('aria-pressed'))
        button.setAttribute('aria-pressed', 'true')
        answer.textContent = right ? effect : lesson.feedback + ' Try again.'
        answer.className = right && !after.conflict ? 'valid' : 'invalid'
        $('accept').disabled = !right || !!after.conflict
      }),
  )
  $('write').onclick = () => editRules(true)
  $('accept').onclick = () => {
    dialog.close()
    storeRules(lesson.source)
    $('result').hidden = false
    $('result').textContent = 'Rule added. ' + effect
  }
}
function editRules(writing = false) {
  const lesson = learning ? nextLesson(game) : null
  show(
    learning ? 'Learning rules' : 'Logic rules',
    `
    ${learning ? '<p>Learn saves its own rules. Manual and Automatic keep your separate program.</p>' : ''}
    ${lesson ? '<p class="challenge">' + lesson.title + ' ' + lesson.detail + '</p>' : ''}
    <p>Write one sentence per line. The agent derives facts first, then takes the first action whose premises it can prove.</p>
    <div id="symbols" aria-label="Insert logic symbol" role="group">
      <button title="AND">∧</button><button title="OR">∨</button><button title="NOT">¬</button><button title="Implies">⇒</button><button title="Equivalent">⇔</button>
    </div>
    <div class="codebox"><pre id="numbers" aria-hidden="true"></pre><textarea id="editor" aria-label="Rule source" aria-describedby="feedback" spellcheck="false" autocapitalize="off" autocomplete="off" autocorrect="off" wrap="off"></textarea></div>
    <div id="feedback" role="status"></div>
    <div class="editbuttons"><button id="restore">${learning ? 'Basic rules' : 'Defaults'}</button><button id="undo">Revert</button><button class="primary" id="done">Save rules</button></div>
    <details open><summary>Write a knowledge base</summary>
      <p>Use ¬, ∧, ∨, ⇒ and ⇔. A rule can conclude a fact or command a single action. Unknown means neither sign has been derived. For example, an unvisited room does not automatically satisfy ¬B.</p>
      <pre class="example">B(1,1) ⇔ P(1,2) ∨ P(2,1)
¬P(2,1) ∧ ¬W(2,1) ⇒ OK(2,1)
OK(2,1) ∧ Ahead(2,1) ⇒ Forward</pre>
      <p>Use x and y to repeat a sentence across all rooms. Off-board atoms are false. For an implication using an offset, put a boundary check in the premise or use a neighbor disjunction as in Defaults.</p>
      <p>Define a new proposition with a rule such as <code>OK(x,y) ∧ ¬V(x,y) ⇒ Fresh(x,y)</code>. A # starts a comment. The text forms AND, OR, NOT and IF … THEN also work.</p>
    </details>
    <details><summary>Symbols and actions</summary>
      <p><b>B, S</b> record breeze and stench. <b>P, W</b> mean pit and Wumpus location. <b>OK</b> means safe under your rules. <b>V</b> means visited. Each takes (x,y).</p>
      <p><b>At, Ahead, OnLeft, OnRight, Behind</b> identify rooms relative to the explorer. <b>Parent(x,y)</b> is the room from which the current room was first entered.</p>
      <p>Current facts include Gold (carrying), Glitter, Arrow, Dead, Bump, Scream, Wall, East, North, West, South and Always.</p>
      <p>Actions are Forward, TurnLeft, TurnRight, Shoot, Grab and Climb. You can command an unsafe move. Only your knowledge rules justify safety.</p>
    </details>`,
  )
  const editor = $('editor'),
    feedback = $('feedback')
  try {
    const old = JSON.parse(localStorage.getItem('wumpusRules'))
    if (old) {
      const backup = document.createElement('details')
      backup.innerHTML =
        '<summary>Previous rule format · reference only</summary><pre class="example"></pre>'
      backup.querySelector('pre').textContent = typeof old === 'string' ? old : JSON.stringify(old)
      $('body').append(backup)
    }
  } catch {}
  function validate() {
    $('numbers').textContent = editor.value
      .split('\n')
      .map((_, i) => i + 1)
      .join('\n')
    $('numbers').scrollTop = editor.scrollTop
    try {
      const compiled = parseRules(editor.value)
      const check = knowledge(game, compiled)
      if (check.conflict) throw Error(check.conflict)
      const next = decide(game, compiled)
      feedback.textContent = game.end
        ? 'Valid · Retry to test these rules.'
        : next
          ? 'Next · Line ' + (next.index + 1) + ' → ' + names[next.action]
          : 'Valid · No available action. Automatic will pause.'
      $('done').disabled = false
      editor.setAttribute('aria-invalid', 'false')
      feedback.className = 'valid'
    } catch (e) {
      feedback.textContent = e.message
      feedback.className = 'invalid'
      editor.setAttribute('aria-invalid', 'true')
      $('done').disabled = true
    }
  }
  function load(text) {
    editor.value = text
    validate()
  }
  $('symbols').onmousedown = (e) => e.preventDefault()
  $('symbols').onclick = (e) => {
    const button = e.target.closest('button')
    if (!button) return
    const symbol = button.textContent
    const text = symbol === '¬' ? symbol : ' ' + symbol + ' '
    editor.focus()
    editor.setRangeText(text, editor.selectionStart, editor.selectionEnd, 'end')
    validate()
  }
  editor.oninput = validate
  editor.onscroll = () => ($('numbers').scrollTop = editor.scrollTop)
  $('restore').onclick = () => load(learning ? basicSource : defaultSource)
  $('undo').onclick = () => load(source)
  $('done').onclick = () => {
    const previous = game.model.facts
    storeRules(editor.value)
    dialog.close()
    if (learning) {
      const gained = [...game.model.facts.keys()].filter((l) => !previous.has(l))
      $('result').hidden = false
      $('result').textContent = gained.length
        ? 'New facts · ' + gained.slice(0, 5).join(', ')
        : 'Rules saved. ' +
          (decide(game) ? 'Next action · ' + names[decide(game).action] : 'No action is justified yet.')
    }
  }
  load(writing ? source.trimEnd() + '\n' : source)
  if (writing) {
    editor.focus()
    editor.setSelectionRange(editor.value.length, editor.value.length)
  }
}
$('rules').onclick = () => editRules()
const scoring = `<h3>AIMA scoring · 4th edition</h3><p>Climb out with gold for +1,000. Death costs 1,000. Every action costs 1 point, including turns, bumps, grabs and climbing. Shooting costs 10 extra. Climbing without gold ends the game without a bonus.</p>`
$('score').onclick = () =>
  show(
    'Score · ' + score(game),
    `<p>Actions −${game.log.length} · Arrow ${game.shot ? '−10' : '0'} · Outcome ${died(game) ? '−1,000' : game.end === 'win' ? '+1,000' : '0'}</p>` +
      scoring,
  )
$('help').onclick = () => {
  show(
    'How it works',
    `
<p>Find the gold, grab it, return to (1, 1) and climb out. New cave generates a random practice map that the default rules can solve. Your own rules stay active and may behave differently. Retry keeps the layout and resets the score.</p>
<h3>Learn</h3><p>Begin with the breeze rule. Choose a rule or write your own, then check what the agent can prove. Step takes one action. Play pauses at the next question. Learn saves your progress separately. To start over, open Logic rules, select Basic rules, save and retry.</p>
<h3>Manual play</h3><p>The purple pointer shows your heading. Turn 90° or move forward one square. Your single arrow flies straight to the wall. A scream confirms a kill. Entering a pit or live Wumpus ends the game.</p>
<p>Use the four arrow keys or WASD to move one square in that map direction. Turns happen automatically and count toward your score. Use Q and E to aim without moving. Press F to shoot, G to grab or C to climb.</p>
<p>Tap a neighboring square to face it and move. The number includes the cost of any turns. Tap the explorer to grab gold, climb out with gold at the entrance or open the action menu.</p>
<h3>Read the clues</h3><p>Breeze means a pit is next door. Stench marks a neighbor of the Wumpus, even after death. Only shared edges count. Glitter means gold here. P? and W? mark unresolved alternatives. View proof traces a conclusion back to your clauses and observations. Reveal world does not change the agent’s knowledge.</p>
<h3>Automatic play</h3><p>Write knowledge and action rules, then press Play or Step. OK reflects your own premises. An incorrect rule can lead to death. Edit the rules or switch to Manual when the agent pauses.</p>
<h3>Unrestricted textbook cave</h3><p>This starts a new random game without checking solvability. The entrance may have no provably safe move, and gold can be inside a pit.</p><button id="unrestricted">Start unrestricted cave</button>
${scoring}
<h3>AIMA · Figures 7.2–7.4</h3><p>This starts a new game with the book’s layout and your current rules. In Automatic with Defaults, step east once, then backtrack to (1,2). Inspect the proof of P(3,1), W(1,3) and OK(2,2).</p><button id="bookCave">Try Figure 7.2</button>`,
  )
  $('unrestricted').onclick = () => {
    dialog.close()
    cave = randomCave()
    restart(false)
  }
  $('bookCave').onclick = bookCave
}
$('log').onclick = () =>
  show(
    'Action history',
    game.log.length
      ? `<ol>${game.log.map((l) => `<li><strong>${names[l.action]} · ${l.score} pts</strong><br>${coord(l.from)} facing ${directions[l.dir]} · ${l.rule ? 'Line ' + (l.rule.index + 1) + ' · ' + ruleText(l.rule) : 'Manual'}<br>${['stench', 'breeze', 'glitter', 'bump', 'scream'].map((k) => (l.obs[k] ? k : '–')).join(' · ')} ${l.event}</li>`).join('')}</ol>`
      : '<p>Take an action to see its clues, rule and score here.</p>',
  )
function proofView() {
  const { facts, pending, conflict } = game.model
  const next = decide(game)
  const time = game.end ? game.log.length - 1 : game.log.length
  const shown = new Set()
  function trace(literal) {
    const fact = facts.get(literal)
    if (!fact || shown.has(literal)) return ''
    shown.add(literal)
    const previous = fact.parents.map(trace).join('')
    const justification = fact.clause
      ? '<br><code>' +
        fact.clause.literals.join(' ∨ ') +
        '</code>' +
        (fact.parents.length ? '<br>Resolve with ' + fact.parents.join(', ') : '')
      : ''
    return previous + '<li><strong>' + literal + '</strong> · ' + fact.reason + justification + '</li>'
  }
  const targets = cells.flatMap((i) => ['P', 'W', 'OK'].map((n) => symbol(n, i)))
  const consequences = targets.filter((l) => facts.has(l))
  const literals = [...facts.keys()].filter((l) => facts.get(l).clause)
  const options = [...new Set([...consequences, ...literals, ...targets])]
    .map((l) => '<option>' + l + '</option>')
    .join('')
  const entries = game.history
    .map(
      (o) =>
        '<tr><td>' +
        o.time +
        '</td><td>' +
        coord(o.i) +
        '</td><td>' +
        (o.breeze ? 'B' : '¬B') +
        '</td><td>' +
        (o.stench ? 'S' : '¬S') +
        '</td></tr>',
    )
    .join('')
  show(
    'Knowledge base · t=' + time,
    `
    <p>Each action advances time by one. TELL records the percept. ASK checks which conclusions your clauses support.</p>
    ${conflict ? '<p class="invalid">' + conflict + '</p>' : ''}
    <h3>ASK · next action</h3>
    ${next ? '<p>Line ' + (next.index + 1) + ' · <code>' + ruleText(next) + '</code></p><p>' + next.premises.join(' ∧ ') + ' ⇒ <strong>' + names[next.action] + '</strong></p>' : '<p>' + (game.end ? 'Game finished.' : 'No enabled action.') + '</p>'}
    <h3>Trace a conclusion</h3>
    <select aria-label="Query a proposition" id="query">${options}</select>
    <div id="trace"></div>
    <h3>Unresolved alternatives</h3>
    <p>${pending.map((c) => 'Line ' + (c.index + 1) + ' · ' + c.open.join(' ∨ ')).join('<br>') || 'No unresolved positive hazard clauses.'}</p>
    <h3>TELL · first visits</h3>
    <table><thead><tr><th>t</th><th>Square</th><th>Breeze</th><th>Stench</th></tr></thead><tbody>${entries}</tbody></table>
    <p>Surviving excludes a pit and, before the scream, a Wumpus in that square. One Wumpus exists. A miss excludes its location along the shot. A hit makes it harmless.</p>
    <details><summary>All established literals</summary><p>${[...facts.keys()].join(' · ')}</p></details>
    <details><summary>Ground clauses from your rules</summary>${rules.clauses.map((c) => '<p>Line ' + (c.index + 1) + ' · ' + c.literals.join(' ∨ ') + '</p>').join('')}</details>
    <p>Each formula is expanded into clauses. Unit resolution removes alternatives contradicted by known facts. If one literal remains it follows. This procedure can leave some logical consequences undecided.</p>
    <button id="bookCave">Start new game · Figure 7.2</button>`,
  )
  const query = $('query')
  function refresh() {
    shown.clear()
    const literal = query.value
    const actual = facts.has(literal) ? literal : opposite(literal)
    $('trace').innerHTML = conflict
      ? '<p>Resolve the contradiction first.</p>'
      : facts.has(actual)
        ? '<ol>' + trace(actual) + '</ol>'
        : '<p>Unknown. Neither ' + literal + ' nor ' + opposite(literal) + ' has been derived.</p>'
  }
  if (next) {
    const option = document.createElement('option')
    option.textContent = 'Why ' + names[next.action] + '?'
    option.value = 'action'
    query.prepend(option)
    query.value = 'action'
  }
  query.onchange = () => {
    if (query.value !== 'action') return refresh()
    shown.clear()
    $('trace').innerHTML =
      '<ol>' +
      next.premises.map(trace).join('') +
      '<li>Line ' +
      (next.index + 1) +
      ' ⇒ <strong>' +
      names[next.action] +
      '</strong></li></ol>'
  }
  query.onchange()
  $('bookCave').onclick = bookCave
}
function bookCave() {
  dialog.close()
  cave = { pits: [2, 10, 15], w: 8, gold: 9 }
  restart(false)
}
$('proof').onclick = proofView
