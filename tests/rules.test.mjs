import test from 'node:test'
import assert from 'node:assert/strict'
import {
  cards, buffs, rarity, names, LIMIT, DT, DURATION,
  newGame, lanes, xOf, zOf, towerX, energy, budget, swapsLeft, used,
  place, recall, move, reroll, auto, accept, commit, blessing, stats, level,
  battle, step, finish, learn, total, down
} from '../src/rules.js'

const solo = (seed = 42) => newGame('solo', 1, seed)
const duel = (seed = 42) => newGame('duel', 1, seed)
const unique = xs => assert.equal(new Set(xs).size, xs.length)
const slot = (id, idx = 0) => id == null ? null : { id, idx }
function validHand(team) {
  unique(team.hand)
  for (const id of team.hand) assert.ok(Number.isInteger(id) && cards[id])
  for (const u of team.slots) if (u && u.idx >= 0) assert.equal(team.hand[u.idx], u.id)
}

// Isolated matchups do not depend on the random shop or the price of a particular card.
function versus(left, right, boons = [[], []]) {
  const g = duel()
  g.buffs = boons
  for (const [s, ids] of [left, right].entries()) {
    accept(g)
    const team = g.teams[s]
    team.slots = team.slots.map((_, i) => slot(ids[i], i))
    commit(g)
  }
  return { g, b: battle(g) }
}
function resolve(g, b) {
  for (let i = 0; i <= Math.ceil(DURATION / DT) && !b.done; i++) step(g, b)
  assert.ok(b.done)
  assert.ok(b.time > 0 && b.time <= DURATION + DT)
  for (const a of [...b.heroes, ...b.towers]) {
    assert.ok(Number.isFinite(a.x))
    assert.ok(a.hp >= 0 && a.hp <= a.max)
    if (a.tower) assert.equal(a.hp + b.loss[a.side][a.lane], g.towers[a.side][a.lane])
  }
}

test('卡牌与稀有度完整，种子可重现，两个存档互不影响', () => {
  assert.equal(cards.length, 20)
  unique(cards.map(c => c.name))
  unique(cards.map(c => c.skill))
  cards.forEach((c, i) => {
    assert.equal(c.id, i)
    assert.ok(c.role && c.desc && rarity[c.rank])
    for (const n of [c.cost, c.hp, c.atk, c.range, c.cd, c.speed]) assert.ok(n > 0 && Number.isFinite(n))
  })
  assert.equal(new Set(cards.map(c => c.rank)).size, rarity.length)
  const a = solo(), b = solo()
  assert.deepEqual(a, b)
  auto(a)
  assert.notDeepEqual(a, b)
  assert.deepEqual(b, solo())
  auto(b)
  assert.deepEqual(a, b)
})

test('召唤扣费、换位、撤回与守卫限制，非法操作保持原状', () => {
  const g = solo(), t = g.teams[0]
  const home = t.slots.findIndex(u => u?.idx < 0), cost = cards[t.hand[0]].cost
  assert.equal(energy(g), budget(g, 0))
  assert.equal(place(g, 0, 0), true)
  assert.equal(energy(g), budget(g, 0) - cost)
  const before = structuredClone(g)
  assert.equal(place(g, 0, 1), false)
  assert.equal(place(g, 1, 0), false)
  assert.equal(place(g, -1, 1), false)
  assert.equal(move(g, 0, t.slots.length), false)
  assert.equal(recall(g, home), false)
  assert.deepEqual(g, before)
  assert.ok(move(g, 0, home))
  assert.equal(t.slots[home].id, t.hand[0])
  assert.equal(t.slots[0].idx, -1)
  assert.ok(recall(g, home))
  assert.equal(energy(g), budget(g, 0))
  assert.equal(used(t, 0), false)
})

test('一侧塔倒即封路，自动布阵不会挪走已有棋子、超支或重复使用卡牌', () => {
  const g = solo(), t = g.teams[0]
  g.towers[1][0] = 0
  assert.equal(place(g, 0, 0), false)
  assert.equal(move(g, 2, 1), false)
  assert.ok(place(g, 0, 4))
  const first = t.slots[4]
  auto(g)
  assert.equal(t.slots[4], first)
  assert.deepEqual(t.slots.slice(0, 2), [null, null])
  assert.ok(energy(g) >= 0)
  const played = t.slots.filter(Boolean)
  unique(played.map(u => u.idx))
  validHand(t)
  const copy = structuredClone(g)
  auto(g)
  assert.deepEqual(g, copy)
})

test('换牌只替换未使用的卡，次数耗尽后保持原状', () => {
  const g = solo(), t = g.teams[0]
  assert.ok(place(g, 0, 0))
  const before = t.hand.slice(), remaining = energy(g)
  assert.ok(reroll(g))
  validHand(t)
  assert.equal(t.hand[0], before[0])
  assert.ok(t.hand.slice(1).every(id => !before.includes(id)))
  assert.equal(energy(g), remaining)
  for (let n = swapsLeft(g); n > 0; n--) assert.ok(reroll(g))
  assert.equal(swapsLeft(g), 0)
  const copy = structuredClone(g)
  assert.equal(reroll(g), false)
  assert.deepEqual(g, copy)
})

test('换牌时所有一费英雄均在原手牌中，低费池空也要发出有效牌', () => {
  const g = solo(), t = g.teams[0]
  const cheap = cards.filter(c => c.cost === 1 && c.id !== 0)
  const others = cards.filter(c => c.cost > 1 && c.id !== 0).sort((a, b) => b.cost - a.cost)
  const selected = []
  let remain = energy(g)
  for (const c of others) {
    if (c.cost > remain) continue
    selected.push(c)
    remain -= c.cost
    if (remain <= 1) break
  }
  t.hand = [...new Set([...selected, ...cheap, ...others])].slice(0, t.hand.length).map(c => c.id)
  for (const [i] of selected.entries()) assert.ok(place(g, i, t.slots.indexOf(null)))
  assert.ok(energy(g) <= 1)
  assert.ok(cheap.every(c => t.hand.includes(c.id)))
  assert.ok(reroll(g))
  validHand(t)
})

test('祝福只能从当轮选项中选择一次，城垒不会复活毁塔或超过耐久上限', () => {
  const g = solo()
  g.phase = 'boon'
  g.offers = [4]
  const full = g.towers[0][0]
  g.towers[0] = [0, 1, full - 1]
  const before = structuredClone(g)
  assert.equal(blessing(g, 0), false)
  assert.equal(reroll(g), false)
  assert.equal(place(g, 0, 0), false)
  assert.deepEqual(g, before)
  assert.ok(blessing(g, 4))
  assert.equal(g.phase, 'plan')
  assert.equal(blessing(g, 4), false)
  assert.deepEqual(g.buffs, [[4], []])
  assert.equal(g.towers[0][0], 0)
  assert.ok(g.towers[0][1] > 1)
  assert.equal(g.towers[0][2], full)
  assert.deepEqual(g.towers[1], before.towers[1])
})

test('能量、换牌次数和英雄加成只作用于符合条件的一方', () => {
  const g = solo()
  const base = energy(g), swaps = swapsLeft(g)
  g.buffs[0] = [0, 9]
  assert.ok(energy(g) > base)
  assert.ok(swapsLeft(g) > swaps)
  assert.equal(swapsLeft(g, 1), swaps)
  const melee = cards.find(c => c.range < 2).id, ranged = cards.find(c => c.range > 2).id
  for (const [buff, field, id, paired, direction] of [
    [1, 'hp', ranged], [2, 'atk', melee], [3, 'cd', ranged, false, -1],
    [5, 'hp', melee], [7, 'atk', ranged, true], [8, 'speed', melee], [11, 'atk', melee]
  ]) {
    g.buffs[0] = []
    const before = stats(g, 0, id, paired)
    g.buffs[0] = [buff]
    assert.ok((stats(g, 0, id, paired)[field] - before[field]) * (direction ?? 1) > 0, buffs[buff][0])
    if ([7, 11].includes(buff)) assert.deepEqual(stats(g, 0, id, !paired), before)
    if ([3, 5].includes(buff)) {
      const other = id === ranged ? melee : ranged
      const withBoon = stats(g, 0, other)
      g.buffs[0] = []
      assert.deepEqual(stats(g, 0, other), withBoon)
    }
  }
})

test('同屏轮转需要交接，双方同手牌独立布阵，自动布阵不会偷看对方', () => {
  const g = duel(), initial = structuredClone(g)
  assert.equal(g.phase, 'pass')
  auto(g)
  commit(g)
  assert.equal(place(g, 0, 0), false)
  assert.equal(reroll(g), false)
  assert.deepEqual(g, initial)
  assert.deepEqual(g.teams[0], g.teams[1])
  accept(g)
  auto(g)
  const plan = structuredClone(g.teams[0])
  commit(g)
  assert.equal(g.phase, 'pass')
  assert.equal(g.turn, 1)
  assert.deepEqual(g.teams[1], initial.teams[1])
  assert.equal(recall(g, 0), false)
  accept(g)
  auto(g)
  assert.deepEqual(g.teams[1], plan)
  assert.deepEqual(g.teams[0], plan)
  commit(g)
  assert.equal(g.phase, 'battle')
  assert.equal(move(g, 2, 0), false)
})

test('同屏对局直到末轮保持三项独立可选祝福，上阵英雄积累经验并升星', () => {
  const g = duel(), id = g.teams[0].slots.find(Boolean).id
  const start = stats(g, 0, id), initial = level(g, 0, id)
  for (let round = 1; round <= LIMIT; round++) {
    assert.equal(g.round, round)
    assert.deepEqual(g.teams[0].hand, g.teams[1].hand)
    for (const s of [0, 1]) {
      assert.equal(g.phase, 'pass')
      assert.equal(g.turn, s)
      accept(g)
      if (round > 1) {
        assert.equal(g.phase, 'boon')
        const choices = g.teams[s].offers
        assert.equal(choices.length, 3)
        unique(choices)
        assert.ok(choices.every(i => buffs[i] && !g.buffs[s].includes(i)))
        assert.ok(blessing(g, choices[s]))
      }
      commit(g)
    }
    const b = battle(g)
    // Skip damage here to exercise the complete late-round draft irrespective of balance.
    b.done = true
    finish(g, b)
    assert.equal(g.history.length, round)
    for (const s of [0, 1]) {
      assert.equal(g.xp[s][id], round)
      assert.equal(total(g.xp[s]), round)
      unique(g.buffs[s])
    }
  }
  assert.equal(g.phase, 'over')
  assert.equal(g.winner, -1)
  assert.ok(level(g, 0, id) > initial)
  g.buffs[0] = []
  assert.ok(stats(g, 0, id).hp > start.hp)
  assert.ok(stats(g, 0, id).atk > start.atk)
  const old = level(g, 0, id)
  g.xp[0][id] = Number.MAX_SAFE_INTEGER
  assert.equal(level(g, 0, id), old)
})

test('战斗快照独立、坐标正确、塔损守恒，提前与重复结算均无效', () => {
  const g = solo()
  auto(g)
  commit(g)
  const before = structuredClone(g), b = battle(g)
  for (const u of b.heroes) {
    assert.equal(u.x, xOf(u.side, u.i))
    assert.equal(u.z, zOf(u.lane))
  }
  for (const t of b.towers) assert.equal(t.x, towerX(t.side))
  finish(g, b)
  resolve(g, b)
  assert.deepEqual(g, before)
  const result = structuredClone(b)
  step(g, b)
  assert.deepEqual(b, result)
  finish(g, b)
  for (const t of b.towers) assert.equal(g.towers[t.side][t.lane], t.hp)
  for (const u of b.heroes) assert.ok(g.xp[u.side][u.id] > 0)
  assert.deepEqual(g.history, [b.loss])
  const once = structuredClone(g)
  finish(g, b)
  assert.deepEqual(g, once)
})

test('镜像对战交换双方没有先手收益，覆盖单人、双人、吸血和治疗组合', () => {
  const backline = [null, ...cards.map(c => c.id)]
  for (const { id } of cards) for (const back of backline) {
    if (id === back) continue
    const formation = [id, back]
    const { g, b } = versus(formation, formation)
    resolve(g, b)
    const hp = s => b.heroes.filter(a => a.side === s).map(a => a.hp)
    assert.deepEqual(hp(0), hp(1), String(formation))
    assert.deepEqual(b.loss[0], b.loss[1], String(formation))
  }
})

test('开场时同路蜜蜂与狮王提供不同增益，跨路英雄不受影响', () => {
  const { g, b } = versus([9, 1, 14, 0, 2], [])
  const find = id => b.heroes.find(a => a.id === id)
  assert.ok(find(1).hp > stats(g, 0, 1, true).hp)
  for (const id of [14, 0]) assert.ok(find(id).atk > stats(g, 0, id, true).atk)
  const solitary = stats(g, 0, 2)
  assert.equal(find(2).atk, solitary.atk)
  assert.equal(find(2).hp, solitary.hp)
})

test('首击、周期攻击、低血量触发、减伤、控场与吸血', () => {
  function strike(id, count = 1, { target = 5, wounded, weak } = {}) {
    const { g, b } = versus([id], [target])
    const [a, t] = b.heroes
    // Keep the two in reach away from towers, with the defender on cooldown.
    a.x = 0
    t.x = a.range / 2
    t.wait = t.cd
    a.hit = count - 1
    if (wounded) a.hp = Math.floor(a.max / 3)
    if (weak) t.hp = Math.floor(t.max / 3)
    const own = a.hp, other = t.hp
    step(g, b)
    return { damage: other - t.hp, delay: t.wait - (t.cd - DT), heal: a.hp - own }
  }
  assert.ok(stats(duel(), 0, 5).hp > cards[5].hp)
  assert.ok(strike(1, 1, { target: 0 }).damage < strike(1).damage)
  assert.ok(strike(1, 3).damage > strike(1).damage)
  assert.ok(strike(2, 3).delay > strike(2).delay)
  assert.ok(strike(8).delay > 0)
  for (const id of [6, 13, 15]) assert.ok(strike(id).damage > strike(id, 2).damage)
  assert.ok(strike(13, 4).damage > strike(13, 3).damage)
  assert.ok(strike(7, 1, { weak: true }).damage > strike(7).damage)
  assert.ok(strike(18, 1, { wounded: true }).damage > strike(18).damage)
  assert.ok(strike(10, 1, { wounded: true }).heal > 0)
  assert.equal(strike(10).heal, 0)
})

test('治疗目标遵守同路、全路、单体和群体范围', () => {
  function targets(id, count = 1) {
    const { g, b } = versus([id, 5, 1, null, 0], [2])
    const [a, friend, middle, , foe] = b.heroes
    a.x = 0
    foe.x = a.range / 2
    foe.wait = foe.cd
    a.hit = count - 1
    a.hp--
    friend.hp = middle.hp = 1
    const healed = []
    step(g, b, (name, from, to) => {
      if (name === 'heal') healed.push(to.id)
    })
    return healed.sort((x, y) => x - y)
  }
  assert.deepEqual(targets(4), [5])
  assert.deepEqual(targets(16), [5, 16])
  assert.deepEqual(targets(11), [])
  assert.deepEqual(targets(11, 2), [1, 5])
})

test('溅射只击中同路后排，凤凰单场只能复生一次', () => {
  for (const id of [3, 17]) {
    const { g, b } = versus([id], [19, 0, 1])
    const [caster, bird, rear, other] = b.heroes
    caster.x = bird.x - caster.range / 2
    const events = []
    for (const attempt of [1, 2]) {
      caster.wait = 0
      bird.hp = 1
      step(g, b, (name, from, to) => events.push([name, to]))
      assert.equal(bird.revived, true)
      assert.equal(bird.hp > 0, attempt === 1)
    }
    assert.equal(events.filter(([name, a]) => name === 'heal' && a === bird).length, 1)
    assert.ok(events.some(([name, a]) => name === 'splash' && a === rear))
    assert.equal(other.hp, other.max)
  }
})

test('守塔与摧城分别影响塔的攻击和伤害结算，英雄不会跨路打塔', () => {
  function probe(boons) {
    const { g, b } = versus([12], [], boons)
    const unit = b.heroes[0], tower = b.towers.find(t => t.side === 1 && t.lane === unit.lane)
    unit.x = tower.x - unit.range
    step(g, b)
    assert.equal(total(b.loss[1]), b.loss[1][unit.lane])
    assert.equal(total(b.loss[0]), 0)
    return { attack: tower.atk, loss: total(b.loss[1]) }
  }
  const normal = probe([[], []])
  assert.ok(normal.loss > 0)
  assert.ok(probe([[6], []]).loss > normal.loss)
  assert.ok(probe([[], [10]]).attack > normal.attack)
})

test('塔数优先、同塔数比较剩余耐久，双边同损可平局', () => {
  function settle(left, right, round = LIMIT) {
    const g = solo()
    g.round = round
    commit(g)
    const b = battle(g)
    for (const t of b.towers) {
      const hp = [left, right][t.side][t.lane]
      b.loss[t.side][t.lane] = t.hp - hp
      t.hp = hp
    }
    b.done = true
    finish(g, b)
    return g
  }
  const max = solo().towers[0][0]
  assert.equal(settle([0, 0, max], [1, 1, 1], 1).winner, 1)
  assert.equal(settle([0, max, max], [1, 1, 1]).winner, 1)
  assert.equal(settle([max, max, max], [max, max, 1]).winner, 0)
  assert.equal(settle([0, 0, max], [max, 0, 0], 1).winner, -1)
  const g = settle([max, 0, max], [0, max, max], 1)
  assert.equal(g.phase, 'boon')
  assert.deepEqual(lanes(g), [2])
  for (const team of g.teams) assert.ok(team.slots.slice(0, 4).every(u => u == null))
})

test('本地学习按各路塔损及玩家布阵更新，未上场英雄与同屏对战不参与', () => {
  const g = solo(), b = {
    active: [0, 1],
    heroes: [
      { side: 0, lane: 0, id: 0 }, { side: 0, lane: 0, id: 1 },
      { side: 1, lane: 0, id: 3 }, { side: 1, lane: 1, id: 4 }
    ],
    loss: [[30, 0, 0], [0, 30, 0]]
  }
  const prior = { heroes: cards.map(() => 0), lanes: [0, 0, 1], rounds: 3 }
  const snapshot = structuredClone(prior)
  let memory = learn(g, b, prior)
  assert.deepEqual(prior, snapshot)
  assert.deepEqual(learn(duel(), b, prior), prior)
  assert.equal(memory.rounds, prior.rounds + 1)
  assert.ok(memory.heroes[3] > 0 && memory.heroes[4] < 0)
  assert.equal(memory.heroes[0], 0)
  assert.ok(memory.lanes[0] > memory.lanes[1])
  assert.equal(memory.lanes[2], prior.lanes[2])
  for (let n = 0; n < 100; n++) memory = learn(g, b, memory)
  assert.ok(memory.heroes.every(x => Math.abs(x) <= 1))
  assert.ok(memory.lanes.every(x => x >= 0 && x <= 2))
})

test('跨多个种子检验学习结果确实改变电脑选牌和分路倾向', () => {
  function tally(brain) {
    let heroes = 0, top = 0
    for (let seed = 1; seed <= 100; seed++) {
      const slots = newGame('solo', 2, seed, brain).teams[1].slots
      if (slots.some(u => u?.id === 0)) heroes++
      top += slots.slice(0, 2).filter(Boolean).length
    }
    return { heroes, top }
  }
  const scores = x => cards.map(c => c.id ? 0 : x)
  assert.ok(tally({ heroes: scores(1) }).heroes > tally({ heroes: scores(-1) }).heroes)
  assert.ok(tally({ lanes: [2, 0, 0] }).top > tally({ lanes: [0, 2, 0] }).top)
})

test('多种子跑完三档人机与同屏对局，所有回合均能合法布阵并在上限内结束', () => {
  for (const mode of ['solo', 'duel']) for (let seed = 0; seed < 12; seed++) {
    let memory = {}
    const g = newGame(mode, seed % 3, seed)
    for (let r = 1; r <= LIMIT && g.phase !== 'over'; r++) {
      assert.equal(g.round, r)
      for (const s of mode === 'solo' ? [0] : [0, 1]) {
        accept(g)
        const team = g.teams[s]
        if (g.phase === 'boon') {
          const options = team.offers || g.offers
          assert.ok(blessing(g, options[(seed + r + s) % options.length]))
        }
        assert.equal(g.phase, 'plan')
        assert.equal(g.turn, s)
        if ((r + seed + s) % 2) assert.ok(reroll(g))
        auto(g)
        assert.ok(energy(g) >= 0)
        validHand(team)
        commit(g)
      }
      assert.equal(g.phase, 'battle')
      const b = battle(g)
      assert.ok(b.heroes.every(u => b.active.includes(u.lane)))
      resolve(g, b)
      memory = learn(g, b, memory)
      finish(g, b, memory)
      assert.equal(g.history.length, r)
    }
    assert.equal(g.phase, 'over')
    assert.ok([-1, 0, 1].includes(g.winner))
    assert.ok(g.round === LIMIT || g.towers.some(t => down(t) >= 2))
    assert.equal(memory.rounds || 0, mode === 'duel' ? 0 : g.round)
    assert.ok(g.towers.every(t => t.length === names.length))
  }
})
