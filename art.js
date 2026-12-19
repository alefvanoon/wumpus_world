const palette = {
  '#': '#20182e',
  a: '#3b2942',
  b: '#784327',
  c: '#b0612f',
  d: '#ef912c',
  e: '#ffc943',
  f: '#fff59c',
  w: '#fffef2',
  s: '#a6c8de',
  t: '#4077ab',
  u: '#294776',
  v: '#6bd2eb',
  p: '#6846ad',
  q: '#9162dc',
  r: '#bf8afe',
  o: '#ff7941',
  x: '#f13c25',
  g: '#3c9565',
}
const hero = [
  '         #######',
  '       ##eeeeeee##',
  '      #deefffeeeed#',
  '     #deffeeee###ed#',
  '     #deeeee##sss##d#',
  '    #cdeeeee#swwws#d#',
  '    #cdddddd#swffs#d#',
  '   #eeeeeeeee#sss#eee#',
  '   #cdddddddddddddddc#',
  '    ###aaaaaaaaaaaa##',
  '    #db#####a#######',
  '    #cb###ww####ww##',
  '    #bb###wf####wf##',
  '     #b############',
  '   ####bb#########',
  '  #dc##tvvvvvvvvt#',
  '  #bc#ctttttttttuc##',
  '  #bc#buuvtttuuub#de#',
  '  #bc#bb#uuuuuuu##ff#',
  '  #bb#dc#bbbeebb#dwwd#',
  '   ###bb#uuueeuu#effe#',
  '     ####uu###uu#dddd#',
  '     #cbcb#  #bcc####',
  '    #bcccc#  #bccc#',
  '    #######  ######',
]
const beast = [
  '  ##           ##',
  ' #w#           #w#',
  ' #w#   ## ##   #w#',
  ' #sw###rr#rq###ws#',
  ' #ss#rrrqqqqqq#ss#',
  '  ##rqqqqqqqqqp##',
  '  #qq#########qp#',
  ' #rq##ww###ww##qq#',
  ' #qq##we###ew##qp#',
  ' #qp###########pp#',
  '#qqp#w#######w#pqp#',
  '#qpq##w#####w##pqp#',
  '#ppqq#########qppp#',
  ' ##pqqqqqqqqqppp##',
  '  #ppp#ppppp#ppp#',
  '  #### ##### ####',
]
const treasure = [
  '    ####',
  '   #wffe#',
  '  #ffeedd#',
  ' #eedddddc#',
  ' ##########',
  '   #deee#',
  '  #ffeedc#',
  ' #feeddccc#',
  ' ##########',
]
const mystery = [
  ' ##### ',
  '#######',
  '##   ##',
  '     ##',
  '   ### ',
  '  ###  ',
  '  ##   ',
  '       ',
  '  ##   ',
  '  ##   ',
]
function drawSprite(ctx, sprite, x, y, scale = 1, color) {
  sprite.forEach((line, j) =>
    [...line].forEach((pixel, i) => {
      if (pixel === ' ') return
      ctx.fillStyle = color || palette[pixel]
      ctx.fillRect(x + scale * i, y + scale * j, scale, scale)
    }),
  )
}
function logo(canvas) {
  canvas.width = 19
  canvas.height = 17
  drawSprite(canvas.getContext('2d'), beast, 0, 0)
}
function paint(canvas, frame, reveal, cave) {
  const ctx = canvas.getContext('2d')
  let seed = 84
  function rand(n) {
    seed = (seed * 16807) % 2147483647
    return seed % n
  }
  function box(x, y, w, h, c) {
    ctx.fillStyle = c
    ctx.fillRect(x, y, w, h)
  }
  function oval(x, y, w, h, c) {
    for (let i = -h; i <= h; i++) {
      const r = Math.round(w * Math.sqrt(1 - (i * i) / h / h))
      box(x - r, y + i, 2 * r + 1, 1, c)
    }
  }
  box(0, 0, 200, 200, '#171526')
  function brick(x, y, w, h) {
    const c = ['#514c68', '#5c5875', '#48465f', '#545169'][rand(4)]
    box(x, y, w, h, '#322f46')
    box(x, y, w, h - 2, c)
    box(x + 1, y, w - 2, 1, '#77738b')
    box(x, y + 1, 1, h - 4, '#6c6982')
    box(x + w - 2, y + 2, 2, h - 4, '#423e58')
    for (let i = 0; i < 5; i++) box(x + 1 + rand(w - 4), y + 1 + rand(h - 4), 2, 1, '#27243b44')
  }
  for (let j = 0; j < 10; j++) {
    for (const y of [1, 190]) brick(1 + j * 20, y, 18, 9)
    for (const x of [1, 190]) brick(x, 11 + j * 18, 9, 16)
  }
  for (const x of [1, 187]) for (const y of [1, 187]) brick(x, y, 12, 12)
  for (const [x, y] of [
    [3, 3],
    [23, 1],
    [72, 2],
    [124, 2],
    [181, 2],
    [2, 72],
    [1, 139],
    [188, 92],
    [187, 153],
    [6, 189],
    [46, 191],
    [137, 190],
    [173, 192],
  ]) {
    for (let i = 0; i < 10; i++) {
      let a = x + rand(10),
        b = y + rand(5)
      box(a, b, 3, rand(7) + 2, '#253334')
      box(a, b, 3, 3, '#427056')
      box(a, b, 2, 1, '#86ae60')
    }
  }
  for (const i of cells) {
    const x = 12 + (i % 4) * 44,
      y = 144 - Math.floor(i / 4) * 44
    const state = reveal
      ? cave.pits.includes(i)
        ? 'pit'
        : i === cave.w && !frame.shot?.hit
          ? 'wumpus'
          : 'safe'
      : frame.model.status[i]
    const here = i === frame.i && !died(frame),
      visited = frame.visited.has(i),
      unknown = state === 'unknown'
    const [edge, base, shine, shade] = here
      ? ['#b1823f', '#ffe3a1', '#fff4c6', '#f6bd60']
      : visited
        ? ['#958879', '#e4d8c0', '#fff3da', '#cbb99e']
        : unknown
          ? ['#28263b', '#343249', '#46435b', '#2f2d43']
          : state === 'safe'
            ? ['#539d80', '#a3e1bb', '#c3f5cf', '#84cda2']
            : ['#a45350', '#ef9585', '#ffc1a7', '#d27c74']
    box(x + 1, y + 1, 42, 42, edge)
    box(x + 2, y + 2, 40, 39, base)
    box(x + 2, y + 2, 40, 1, shine)
    box(x + 2, y + 3, 1, 36, shine)
    box(x + 3, y + 40, 38, 1, shade)
    for (let j = 0; j < 45; j++) {
      const a = x + 3 + rand(36),
        b = y + 4 + rand(35)
      box(a, b, rand(3) + 1, rand(2) + 1, j % 3 ? '#1309320d' : '#ffffff0c')
    }
    for (let j = 0; j < 3; j++) {
      const a = x + 4 + rand(31),
        b = y + 5 + rand(32)
      box(a, b, 3, 1, shade)
      box(a + 2, b - 1, 2, 1, shade)
      box(a + 4, b + 1, 1, 1, shade)
    }
    if (here) {
      // A compass pointer marks the direction of the next forward move.
      ctx.save()
      ctx.translate(x + 22, y + 22)
      ctx.rotate((-frame.dir * Math.PI) / 2)
      drawSprite(
        ctx,
        ['#', '##', '###', '####', '#####', '####', '###', '##', '#'],
        16,
        -4,
        1,
        '#5527ae',
      )
      ctx.restore()
      oval(x + 22, y + 36, 13, 3, '#aa6c3b80')
      drawSprite(ctx, hero, x + 9, y + 11)
      for (const [a, b] of [
        [6, 12],
        [34, 6],
        [36, 26],
      ]) {
        box(x + a, y + b, 5, 1, '#fff')
        box(x + a + 2, y + b - 2, 1, 5, '#fff')
      }
      if (frame.carrying || frame.obs.glitter) drawSprite(ctx, treasure, x + 30, y + 5)
    } else if (unknown) drawSprite(ctx, mystery, x + 19, y + 17, 1, '#75718c')
    else if (state === 'pit') {
      oval(x + 22, y + 24, 15, 9, '#af594d')
      oval(x + 22, y + 22, 15, 9, '#452837')
      oval(x + 22, y + 24, 13, 7, '#1b1525')
    } else if (state === 'wumpus') drawSprite(ctx, beast, x + 3, y + 6, 2)
    else if (state === 'danger') drawSprite(ctx, mystery, x + 19, y + 17)
    else if (reveal && !frame.carrying && i === cave.gold) drawSprite(ctx, treasure, x + 10, y + 13, 2)
    else if (visited) {
      drawSprite(
        ctx,
        ['     ##', ' ##  ##', ' ##  ##', ' ##    ', '     ##', ' ##    '],
        x + 15,
        y + 14,
        2,
        '#958673',
      )
    } else {
      drawSprite(
        ctx,
        ['       #', '      ##', '     ## ', '#   ##  ', '## ##   ', ' ###    ', '  #     '],
        x + 14,
        y + 15,
        2,
        '#287958',
      )
    }
  }
  for (const x of [6, 194])
    for (const y of [56, 144]) {
      box(x - 2, y, 5, 10, '#1d172b')
      box(x - 1, y, 2, 9, '#ae6336')
      box(x - 4, y, 9, 3, '#232035')
      const glow = ctx.createRadialGradient(x, y - 4, 0, x, y - 4, 22)
      glow.addColorStop(0, '#ffac33b0')
      glow.addColorStop(1, '#ff772000')
      box(x - 22, y - 26, 44, 44, glow)
      drawSprite(
        ctx,
        [
          '     o',
          '    oo',
          '  x oo',
          '  xoexo',
          ' xoeexo',
          ' xoeeeoox',
          'xoefeeoox',
          'xoefwfeox',
          ' xoefeeo',
          '  oeeeo',
        ],
        x - 4,
        y - 10,
      )
    }
}
