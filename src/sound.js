// Original 6/8 miniature in G. Each measure pairs a voicing with six eighth notes.
// The same harmony carries through deployment and battle, even halfway through a bar.
const voicings = {
  G: [43, 55, 59, 62, 69], D: [38, 54, 57, 62, 66],
  E: [40, 55, 59, 62, 66], C: [36, 55, 60, 64, 71],
  A: [45, 57, 60, 64, 67], B: [47, 54, 59, 62, 69],
  F: [42, 57, 62, 66, 69], H: [47, 55, 59, 62, 67]
}
const score = [
  ['G', 71, 0, 74, 76, 0, 74], ['F', 69, 0, 0, 0, 66, 69],
  ['E', 71, 0, 74, 78, 76, 0], ['C', 67, 0, 0, 0, 0, 0],
  ['A', 69, 0, 71, 72, 0, 76], ['H', 74, 0, 71, 67, 0, 0],
  ['C', 64, 0, 67, 71, 0, 69], ['D', 69, 0, 0, 0, 0, 0],
  ['B', 0, 66, 69, 71, 0, 74], ['E', 76, 0, 0, 71, 0, 0],
  ['C', 0, 64, 67, 69, 0, 71], ['G', 62, 0, 0, 0, 0, 0],
  ['A', 0, 0, 69, 72, 0, 76], ['B', 78, 0, 74, 71, 0, 0],
  ['C', 76, 0, 74, 72, 0, 71], ['D', 69, 0, 0, 0, 0, 74],
  ['G', 79, 0, 78, 76, 0, 74], ['F', 69, 0, 0, 0, 0, 66],
  ['E', 67, 0, 71, 74, 0, 78], ['C', 76, 0, 0, 74, 0, 71],
  ['A', 72, 0, 69, 67, 0, 69], ['H', 71, 0, 74, 79, 0, 0],
  ['C', 76, 0, 0, 71, 0, 69], ['D', 74, 0, 0, 0, 0, 0],
  ['E', 0, 0, 0, 0, 0, 0], ['B', 0, 0, 0, 71, 0, 66],
  ['C', 67, 0, 0, 0, 64, 67], ['G', 62, 0, 0, 0, 0, 0],
  ['A', 64, 0, 67, 69, 0, 72], ['D', 74, 0, 69, 66, 0, 0],
  ['G', 67, 0, 0, 0, 0, 0], ['G', 0, 0, 0, 0, 62, 69]
]

// Amplitudes of the fundamental and its overtones, followed by attack time.
const instruments = {
  harp: [[1, .42, .17, .1, .048, .028, .017], .006],
  wood: [[1, .075, .025, .22, .032, .018, .028], .004],
  flute: [[1, .14, .12, .022, .03], .055],
  bass: [[1, .36, .18, .048], .013],
  air: [[1, .22, .045], .27],
  bell: [[1, .03, .27, .034, .015, .12], .005],
  drum: [[1, .12, .08], .003]
}
const hz = note => 440 * 2 ** ((note - 69) / 12)
const cooldown = { hit: .085, magic: .145, tower: .14, heal: .21, break: .16 }

function ensemble(ctx) {
  const waves = {}
  for (const [name, [harmonics]] of Object.entries(instruments)) {
    waves[name] = ctx.createPeriodicWave(new Float32Array(harmonics.length + 1),
      Float32Array.of(0, ...harmonics))
  }
  const master = ctx.createGain(), music = ctx.createGain()
  const limiter = ctx.createDynamicsCompressor()
  limiter.threshold.value = -12
  limiter.ratio.value = 12
  limiter.knee.value = 6
  limiter.attack.value = .003
  limiter.release.value = .22
  music.connect(master)
  master.connect(limiter).connect(ctx.destination)
  master.gain.value = 0

  // A quiet reflection behind the instruments leaves the front of the mix for moves.
  const echo = ctx.createDelay(1), filter = ctx.createBiquadFilter(), wet = ctx.createGain()
  echo.delayTime.value = .21
  filter.type = 'lowpass'
  filter.frequency.value = 2900
  wet.gain.value = .14
  music.connect(echo).connect(filter).connect(wet).connect(master)
  const voices = new Set()

  function tone(bus, name, key, t, length, level, pan, endKey) {
    const osc = ctx.createOscillator(), amp = ctx.createGain()
    osc.setPeriodicWave(waves[name])
    osc.frequency.setValueAtTime(hz(key), t)
    if (endKey != null) {
      osc.frequency.exponentialRampToValueAtTime(hz(endKey), t + length * .65)
    }
    const attack = Math.min(instruments[name][1], length * .3)
    const gain = amp.gain
    gain.setValueAtTime(0, t)
    gain.linearRampToValueAtTime(level, t + attack)
    if (name === 'flute' || name === 'air') {
      gain.linearRampToValueAtTime(level * .78, t + length * .68)
      if (name === 'flute') {
        osc.detune.setValueAtTime(-16, t)
        osc.detune.linearRampToValueAtTime(0, t + attack)
        for (let i = 1; i * .1 < length; i++)
          osc.detune.linearRampToValueAtTime(i % 2 ? 4 : -4, t + i * .1)
      }
    }
    gain.exponentialRampToValueAtTime(.0001, t + length)
    osc.connect(amp)
    if (pan && ctx.createStereoPanner) {
      const panner = ctx.createStereoPanner()
      panner.pan.value = Math.max(-1, Math.min(1, pan))
      amp.connect(panner).connect(bus)
    } else amp.connect(bus)
    voices.add(osc)
    osc.onended = () => voices.delete(osc)
    osc.start(t)
    osc.stop(t + length + .005)
  }

  function beat(step, t, dt, battle) {
    const bar = Math.floor(step / 6), n = step % 6
    const [chord, ...melody] = score[bar % score.length]
    const notes = voicings[chord]
    const variation = Math.floor(bar / 8) % 4
    const pattern = battle ? [1, 2, 3, 1, 4, 2] :
      [[1, 2, 3, 0, 4, 2], [1, 0, 3, 4, 2, 0], [1, 3, 2, 0, 3, 4], [1, 2, 4, 3, 0, 2]][variation]
    if (n === 0) {
      tone(music, 'bass', notes[0], t, dt * 5.3, .067, -.08)
      for (const p of [2, 3]) tone(music, 'air', notes[p], t, dt * 7.4, .018, p === 2 ? -.42 : .42)
    }
    if (n === 3 && (battle || bar % 2 === 0))
      tone(music, 'bass', notes[0] + 12, t, dt * 2.8, .045, -.1)
    if (pattern[n]) tone(music, 'harp', notes[pattern[n]], t + .009,
      dt * 4.7, n % 3 === 0 ? .046 : .034, n % 2 ? -.37 : .27)
    if (melody[n]) {
      let span = 1
      while (span < 3 && n + span < 6 && !melody[n + span]) span++
      const wood = battle || (variation + Math.floor(bar / score.length)) % 2
      tone(music, wood ? 'wood' : 'flute', melody[n], t, wood ? dt * 4 : dt * (span + .3),
        wood ? .058 : .035, wood ? .24 : -.16)
    }
    if (battle && n % 3 === 0)
      tone(music, 'drum', n ? 51 : 47, t, .225, n ? .06 : .09, 0, n ? 39 : 33)
  }

  function effect(name, pan, now) {
    const sound = (kind, key, delay, length, volume, end) =>
      tone(master, kind, key, now + delay, length, volume, pan, end)
    const run = (keys, gap, kind = 'harp', vol = .103, length = .56) =>
      keys.forEach((pitch, i) => sound(kind, pitch, i * gap, length, vol))
    const thud = (pitch, delay = 0, strength = .155) =>
      sound('drum', pitch, delay, .225, strength, pitch - 20)
    switch (name) {
      case 'select': run([76, 79], .038, 'wood', .092, .25); break
      case 'place': thud(56); run([67, 74], .046, 'harp', .123, .4); break
      case 'undo': run([71, 66], .06, 'wood', .09, .28); break
      case 'merge':
        run([67, 71, 74, 79, 83], .068)
        sound('bell', 86, .31, .9, .055)
        break
      case 'reroll': run([74, 69, 76, 71, 79], .043, 'wood', .085, .23); break
      case 'start': thud(50); thud(55, .13); run([55, 62, 67, 74], .1, 'harp', .14, .8); break
      case 'hit':
        thud(58 + Math.random() * 5, 0, .095)
        sound('wood', 79, .005, .07, .058, 67)
        break
      case 'magic': sound('bell', 71, 0, .26, .052, 83); sound('harp', 81, .075, .41, .058); break
      case 'heal': run([74, 79, 83], .075, 'bell', .047, .57); break
      case 'tower': thud(50); sound('wood', 64, .018, .19, .08, 51); break
      case 'break':
        thud(52); thud(46, .135); thud(49, .26, .1)
        run([71, 64, 62, 55, 47], .064, 'wood', .09, .4)
        break
      case 'victory':
      case 'defeat': {
        const win = name === 'victory'
        const duck = music.gain
        duck.cancelScheduledValues(now)
        duck.setTargetAtTime(.1, now, .045)
        duck.setTargetAtTime(1, now + 2.25, .36)
        const line = win ? [67, 71, 74, 79, 78, 79, 83, 86] : [71, 69, 67, 64, 62, 59]
        run(line, win ? .128 : .195, 'harp', .14, .98)
        run(win ? [55, 62, 67, 71] : [52, 59, 64, 67], .036, 'air', .05, 2.42)
        sound('bell', win ? 79 : 64, 1.11, 1.35, .085)
        break
      }
      case 'round': run([62, 67, 71], .081); break
      case 'open': run([71, 74], .061, 'harp', .085, .4); break
    }
  }
  function fade(on) {
    const now = ctx.currentTime
    master.gain.cancelScheduledValues(now)
    master.gain.setTargetAtTime(on ? .86 : 0, now, .007)
    if (!on) {
      for (const source of voices) source.stop(now + .034)
      music.gain.cancelScheduledValues(now)
      music.gain.setValueAtTime(1, now)
    }
  }
  return { beat, effect, fade }
}

export function createSound() {
  let ctx, band, timer, sleep, nextTime, step = 0
  let wanted = false, fighting = false, active = false
  const last = new Map()
  function schedule() {
    if (!active || ctx.state !== 'running') return
    const now = ctx.currentTime
    if (nextTime < now) nextTime = now + .025 // never replay a backlog after a stall
    const dt = fighting ? .2 : .265
    while (nextTime < now + .23) {
      band.beat(step++, nextTime, dt, fighting)
      nextTime += dt
    }
  }
  function sync() {
    const audible = wanted && !document.hidden
    if (!ctx || audible === active) return
    active = audible
    clearInterval(timer)
    clearTimeout(sleep)
    band.fade(active)
    if (active) {
      last.clear()
      nextTime = ctx.currentTime + .035
      ctx.resume().then(schedule).catch(() => {})
      timer = setInterval(schedule, 55)
    } else {
      sleep = setTimeout(() => {
        if (!active) ctx.suspend().catch(() => {})
      }, 45)
    }
  }
  function enable(on) {
    if (on && !ctx) {
      const Audio = globalThis.AudioContext || globalThis.webkitAudioContext
      if (!Audio) return false
      try {
        ctx = new Audio()
        band = ensemble(ctx)
      } catch {
        ctx?.close().catch(() => {})
        ctx = null
        return false
      }
      document.addEventListener('visibilitychange', sync)
    }
    wanted = !!on
    if (ctx) sync()
    return wanted
  }
  function play(name, pan = 0) {
    if (!active) return
    const now = ctx.currentTime
    if (cooldown[name] && now - (last.get(name) ?? -1) < cooldown[name]) return
    if (cooldown[name]) last.set(name, now)
    band.effect(name, pan, now + .005)
  }
  return { enable, play, battle(on) { fighting = !!on } }
}
