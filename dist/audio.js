// Local sound effects. Render the layers of each cue into one cached mono sample,
// so repeated impacts and rapid fire only cost one buffer source per sound.
const SR = 24000, TAU = 2 * Math.PI, sin = Math.sin;
const clip = x => Math.min(1, Math.max(0, x));
// Cruise in fifth, then hear two more shifts on the way to boost speed.
const gears = [0, 32, 60, 90, 121, 159, 192, 237, 293];

function makeCue(ctx, name) {
  const out = new Float32Array(SR * 1.5);
  let end = 0, level = .42;
  function layer(at, length, attack, volume, sample) {
    const start = Math.round(at * SR), n = Math.ceil(length * SR);
    end = Math.max(end, start + n);
    const rise = Math.max(1, attack * SR);
    for (let i = 0; i < n; i++) {
      const v = i < rise ? i / rise : (n - i) / (n - rise);
      out[start + i] += sample(i / SR) * volume * v * v;
    }
  }
  function sweep(at, length, from, to, volume, attack = .003, bite = 0) {
    let phase = 0, omega = TAU * from / SR;
    const ratio = (to / from) ** (1 / (SR * length));
    layer(at, length, attack, volume, () => {
      phase += omega;
      omega *= ratio;
      return sin(phase) + bite * sin(phase * 2.03 + .3) + .4 * bite * sin(phase * 4.21);
    });
  }
  // Bandpass noise. Filtering before applying the envelope keeps attacks crisp.
  function noise(at, length, freq, volume, attack = .002, q = .9) {
    const w = TAU * freq / SR, a = sin(w) / (2 * q);
    const b = 2 * Math.cos(w) / (1 + a), c = (a - 1) / (1 + a);
    const amp = Math.sqrt(a) / (1 + a);
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    layer(at, length, attack, volume, () => {
      const x = Math.random() * 2 - 1;
      const y = amp * (x - x2) + b * y1 + c * y2;
      x2 = x1; x1 = x; y2 = y1; y1 = y;
      return y;
    });
  }
  function lock(at, vol = 1) {
    noise(at, .08, 2300, .58 * vol);
    sweep(at, .105, 330, 94, .9 * vol, .001, .5);
    sweep(at, .09, 1770, 1460, .26 * vol);
  }
  function blast(at, len, vol) {
    // A sharp detonation, then the pressure wave and the rolling tail.
    noise(at, .11, 4180, .78 * vol);
    noise(at + .006, len * .57, 920, .96 * vol, .008);
    sweep(at + .009, len * .42, 195, 37, 1.35 * vol, .003, .67);
    noise(at + .018, len, 186, 1.58 * vol, .043);
  }
  if (name === 'select') {
    level = .25;
    sweep(0, .054, 660, 1010, .76);
    noise(0, .03, 3000, .28);
    sweep(.032, .072, 1620, 1450, .3);
  } else if (name === 'ready' || name === 'go') {
    const go = name === 'go', freq = go ? 1030 : 515;
    level = go ? .36 : .28;
    sweep(0, go ? .5 : .18, freq, freq, 1, .01, .1);
    if (go) {
      noise(0, .52, 1800, .35, .03);
      sweep(0, .42, 190, 54, .86);
    }
  } else if (name === 'toMech' || name === 'toCar') {
    const up = name === 'toMech';
    level = .52;
    // Unlatch, three ratcheting servos, then clamp the chassis shut.
    lock(0, .85);
    noise(.015, .45, 740, .48, .09);
    for (let i = 0; i < 3; ++i) {
      const a = 170 + 62*i, b = 675 + 225*i;
      sweep(.042 + .079*i, .149, up ? a : b, up ? b : a, .45, .016, .6);
      lock(.098 + .079*i, .39);
    }
    lock(.318, 1.15);
    sweep(.317, .285, 142, 55, 1.1, .009, .42);
    noise(.327, .32, 3200, .35);
  } else if (name === 'shot') {
    level = .34;
    noise(0, .066, 2700, .51);
    sweep(0, .095, 1380, 184, .83, .002, .23);
    sweep(.003, .106, 256, 71, .79);
    sweep(.047, .096, 900, 160, .2);
  } else if (name === 'target') {
    level = .27;
    for (const t of [0, .098]) {
      sweep(t, .079, 1170, 1860, .86, .008, .22);
      noise(t, .036, 3400, .2);
    }
  } else if (name === 'enemyShot') {
    level = .50;
    // The leading edge whips past, then drops in pitch as it recedes.
    noise(0, .27, 1820, .79, .031);
    sweep(0, .216, 980, 72, .86, .026, .59);
    sweep(.022, .25, 288, 52, 1.08, .009, .28);
    sweep(.049, .157, 1540, 155, .42, .007);
  } else if (name === 'roller') {
    level=.57;
    noise(0,.28,1950,.6);
    for(const t of [0,.026,.052])sweep(t,.118,440,80,.81,.034);
    sweep(.03,.56,230,1680,.98,.05,.32);
    sweep(.046,.81,287,2140,.59,.02,.21);
  } else if (name === 'barrage') {
    level = .36;
    // A single flyby with three staggered, progressively softer plasma cracks.
    noise(0, .393, 1190, .72, .085);
    sweep(0, .343, 330, 64, .83, .024, .33);
    for (let i = 0; i < 3; ++i) {
      const t = .087*i, v = 1 - .14*i;
      noise(t, .146, 3400 - 310*i, .72*v, .008);
      sweep(t, .166, 1720 - 256*i, 160, .89*v, .011, .39);
    }
  } else if (name === 'dodge') {
    level = .24;
    // Leave a short gap for the accompanying laser transient.
    sweep(.05, .115, 660, 1580, .87, .019, .14);
    sweep(.105, .149, 1620, 1710, .68, .006);
    noise(.106, .09, 3500, .24);
  } else if (name === 'shove') {
    level = .48;
    lock(0);
    noise(.007, .29, 562, 1.09);
    sweep(.028, .24, 798, 445, .49, .026, .48);
    lock(.077, .5);
  } else if (name === 'grind') {
    level = .36;
    // Wheel chatter and metal scraping concrete, with loose shards pinging off.
    noise(0, .83, 1970, .76, .25);
    noise(.01, .81, 397, .83, .35);
    let ph = 0;
    layer(0, .82, .31, .54, t => {
      ph += (568 + 249*t + 63*sin(82*t) + 84*Math.random()) * TAU / SR;
      return (sin(ph) + .58*sin(2.29*ph)) * (.68 + .32*sin(189*t));
    });
    for (let i = 0; i < 13; i++) {
      const at = i*.056 + Math.random()*.022;
      noise(at, .069, 3570, .55);
      sweep(at, .061, 1850 + Math.random()*1220, 977, .32, .002);
    }
  } else if (name === 'takedown') {
    level = .6;
    blast(0, .72, .96);
    sweep(.017, .49, 1020, 152, .79, .04, .67);
    for (const t of [.084, .16, .254, .394, .575]) lock(t, 1 - t);
    noise(.116, .71, 1870, .6, .108);
  } else if (name === 'boss') {
    level = .56;
    // Heavy counter-rotating fans spool down as the drone arrives.
    noise(0, 1.46, 495, .82, .24);
    sweep(0, 1.28, 243, 61, .97, .12, .85);
    sweep(.04, 1.37, 265, 79, .72, .114, .66);
    sweep(.087, .73, 977, 273, .39, .168, .29);
    lock(.4, .83);
    lock(.55);
    noise(.52, .85, 185, 1.08, .05);
  } else if (name === 'chase') {
    level = .46;
    lock(0);
    lock(.082, .81);
    noise(.067, .9, 763, 1.02, .112);
    sweep(.06, .82, 112, 544, .9, .134, .61);
    sweep(.09, .67, 594, 1830, .45, .18, .23);
  } else if (name === 'attack') {
    level = .45;
    // Shield latches snap back and the core vents.
    lock(0);
    noise(.02, .53, 3740, .89, .049);
    sweep(.028, .33, 1620, 320, .62, .026, .53);
    lock(.156, .81);
    sweep(.159, .38, 733, 1490, .84, .042, .14);
  } else if (name === 'mine') {
    level = .35;
    for (const t of [0, .132]) {
      sweep(t, .125, 1620, 818, .89, .012, .27);
      sweep(t, .086, 540, 352, .49, .004, .32);
    }
  } else if (name === 'laserFast' || name === 'laserSlow') {
    // The pitch follows the requested change in speed, even on a phone speaker.
    const fast = name === 'laserFast';
    level = .33;
    noise(0, .059, 3170, .39);
    sweep(0, .204, fast ? 540 : 1680, fast ? 1530 : 460, .96, .028, .22);
    sweep(.116, .199, fast ? 945 : 930, fast ? 2200 : 283, .78, .019, .28);
  } else if (name === 'laserOn') {
    level = .31;
    noise(0, .098, 3620, .95);
    sweep(0, .157, 2520, 319, .88, .004, .37);
    layer(.018, .41, .018, .67, t =>
      sin(TAU * 243*t + 1.6*sin(TAU * 497*t)) * (.71 + .29*sin(TAU * 68*t)));
  } else if (name === 'laserClear') {
    level = .23;
    noise(0, .176, 2100, .71, .028);
    sweep(.012, .12, 2150, 1530, .36, .009);
    sweep(.027, .183, 1310, 1640, .79, .019, .09);
  } else if (name === 'bomb') {
    level = .72;
    blast(0, 1.46, 1.13);
    blast(.17, 1.26, .88);
    blast(.423, .94, .69);
    sweep(.012, 1.39, 153, 27, 1.04, .061, .85);
    for (let i = 0; i < 9; i++) lock(.21 + i*.106, .74 - i*.064);
  } else if (name === 'bossKill') {
    level = .7;
    // Core rupture followed by secondary explosions and a turbine breaking free.
    blast(0, .69, .83);
    blast(.144, .64, .67);
    blast(.314, 1.14, 1.23);
    sweep(.041, .53, 440, 2075, .71, .099, .28);
    sweep(.324, .74, 1190, 123, .88, .043, .64);
    for (let i = 0; i < 12; i++) lock(.398 + i*.076 + Math.random()*.04, .83 - i*.06);
  } else if (name === 'jumpWarn') {
    level = .33;
    for (const t of [0, .122, .22]) {
      sweep(t, .125, 441, 1037, .88, .015, .49);
      noise(t, .08, 1250, .26, .019);
    }
    sweep(.225, .225, 909, 1640, .59, .056, .13);
  } else if (name === 'launch') {
    level = .44;
    noise(0, 1.18, 337, .95, .082);
    noise(.022, .96, 1240, .62, .186);
    noise(.16, .94, 3180, .3, .21);
    sweep(0, .32, 115, 52, .65, .022, .32);
    sweep(.045, .65, 358, 902, .23, .158);
  } else if (name === 'land') {
    level = .57;
    // Front suspension compresses, followed by the rear axle and tire scrub.
    sweep(0, .315, 174, 47, 1.29, .003, .48);
    noise(0, .258, 523, 1.04);
    lock(.058, .64);
    sweep(.06, .279, 136, 54, .79, .004, .24);
    noise(.072, .325, 1620, .55, .013);
  } else if (name === 'hit') {
    level = .22;
    noise(0, .091, 1180, 1.2);
    sweep(0, .083, 334, 105, .76, .001, .42);
    sweep(.001, .082, 2230, 1670, .36);
  } else if (name === 'boost' || name === 'stunt' || name === 'finish') {
    const boost = name === 'boost', finish = name === 'finish';
    level = boost ? .48 : finish ? .55 : .35;
    noise(0, .75, 450, 1, .061);
    noise(.035, .82, 2510, .39, .14);
    sweep(.026, .46, 193, 48, .87, .062, .24);
    sweep(.006, .503, 262, boost ? 1130 : 1880, boost ? .42 : .56, .094, .2);
    if (finish) {
      noise(.223, 1.21, 1660, .63, .091);
      sweep(.24, .84, 144, 33, 1.2, .013, .44);
      for (let i = 0; i < 11; ++i)
        sweep(.23 + .063*i, .38, 940 + Math.random()*1850, 3480, .13, .007);
    }
  } else if (name === 'roar') {
    // A rough, throaty growl with a slowly opening and closing jaw.
    level = .47;
    let ph = 0;
    noise(0, 1.25, 350, .56, .23);
    noise(.09, .97, 1520, .27, .21, 2.1);
    layer(0, 1.21, .19, .81, t => {
      const jaw = Math.min(t * 5, 1) * Math.max(0, 1 - t * .88);
      ph += (65 + 96 * jaw + 12 * sin(96*t) + 19 * Math.random()) * TAU / SR;
      const grit = ph + .88 * sin(ph * .46);
      return Math.tanh(1.8 * sin(grit) + .81 * sin(grit*3.07) + .65 * sin(grit*4.93))
        * (.77 + .23 * sin(159*t));
    });
  } else if (name === 'warn' || name === 'hurt') {
    const hurt = name === 'hurt';
    level = hurt ? .49 : .30;
    if (hurt) {
      sweep(0, .33, 210, 56, 1.2, .005, .6);
      noise(0, .32, 670, .85);
    }
    for (let i = 0; i < 2; ++i) {
      sweep(.128*i, .14, hurt ? 412 : 855, hurt ? 175 : 715,
        hurt ? .64 : .91, .009, .36);
    }
  } else if (name === 'crash' || name === 'kill') {
    const crash = name === 'crash';
    level = crash ? .68 : .54;
    sweep(0, crash ? .8 : .47, 130, 34, 1.34, .004, .49);
    noise(0, crash ? 1.2 : .65, 166, 1.5, .02);
    noise(.008, crash ? .86 : .49, 950, .8);
    noise(.003, .207, 3520, .69);
    if (crash) sweep(.044, .77, 830, 187, .63, .034, .72);
    for (let i = 0; i < (crash ? 9 : 5); ++i)
      lock(.035 + i * .066 + Math.random() * .051, .71 - i * .062);
  } else if (name === 'lose') {
    level = .41;
    noise(0, .95, 600, .44);
    sweep(0, .99, 424, 46, .82, .06, .65);
    sweep(.042, .87, 410, 77, .62, .03, .42);
    lock(.69, .55);
  } else return null;

  const data = ctx.createBuffer(1, end, SR), samples = data.getChannelData(0);
  let peak = .01;
  for (let i = 0; i < end; ++i) peak = Math.max(peak, Math.abs(out[i]));
  for (let i = 0; i < end; ++i) samples[i] = out[i] * (level / peak);
  return data;
}

// Periodic cylinder pulses and broadband tire/air noise, pitch-shifted separately.
function drive(ctx, bus, wind) {
  const buf = ctx.createBuffer(1, SR * 2, SR), data = buf.getChannelData(0);
  if (wind) {
    let hiss = 0, rumble = 0, bass = 0;
    for (let i = 0; i < data.length; ++i) {
      const x = 2 * Math.random() - 1;
      hiss += .45 * (x - hiss);
      rumble += .061 * (hiss - rumble);
      bass += .017 * (rumble - bass);
      data[i] = .56 * (hiss - rumble) + 1.48 * (rumble - bass);
    }
  } else {
    for (let i = 0; i < data.length; ++i) {
      const t = TAU * i / SR;
      const p = 79*t + .13*sin(3*t) + .058*sin(12*t);
      data[i] = (.29 + .057*sin(9*t)) * sin(p) + .36*sin(2*p + .7) +
        .14*sin(3*p) + .088*sin(4*p + sin(2*t)) + .058*sin(7*p) + .036*sin(9*p);
    }
  }
  const source = ctx.createBufferSource(), volume = ctx.createGain();
  source.buffer = buf;
  source.loop = true;
  volume.gain.value = 0;
  source.connect(volume);
  volume.connect(bus);
  source.start();
  return (time, rate, gain) => {
    source.playbackRate.setTargetAtTime(rate, time, .048);
    volume.gain.setTargetAtTime(gain, time, .031);
  };
}

export class GameAudio {
  constructor() {
    this.enabled = true;
    this.ctx = null;
  }

  // Call synchronously from a tap/key handler, including when resuming on iOS.
  unlock() {
    try {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio) return;
      if (!this.ctx || this.ctx.state === 'closed') {
        const ctx = this.ctx = new Audio({ latencyHint: 'interactive' });
        this.bank = new Map();
        this.master = ctx.createGain();
        this.master.gain.value = this.enabled ? .86 : 0;
        this.master.connect(ctx.destination);
        this.engine = drive(ctx, this.master, false);
        this.wind = drive(ctx, this.master, true);
        this.active = false;
        this.nextTick = 0;
        this.lastShot = -1;
        // Spread preparation over idle time during menus and the countdown.
        // Still allow immediate playback if the player beats the queue.
        const queue = ['go', 'boost', 'target', 'toMech', 'shot', 'hit', 'enemyShot',
          'dodge', 'kill', 'toCar', 'warn', 'hurt', 'stunt', 'jumpWarn', 'launch',
          'land', 'roar', 'crash', 'lose', 'finish', 'shove', 'grind', 'takedown',
          'boss', 'chase', 'attack', 'mine', 'bomb', 'bossKill',
          'laserFast', 'laserSlow', 'laserOn', 'laserClear', 'barrage', 'roller'];
        const schedule = () => {
          if (window.requestIdleCallback) window.requestIdleCallback(prep);
          else window.setTimeout(prep, 58);
        };
        const prep = () => {
          if (this.ctx !== ctx || ctx.state === 'closed' || !this.enabled) return;
          const name = queue.shift();
          if (!this.bank.has(name)) this.bank.set(name, makeCue(ctx, name));
          if (queue.length) schedule();
        };
        if (this.enabled && window.setTimeout) schedule();
      }
      if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
    } catch {
      // Unavailable audio must not block the race.
      this.ctx = null;
    }
  }

  setEnabled(enabled) {
    this.enabled = !!enabled;
    if (this.ctx) this.master.gain.setTargetAtTime(this.enabled ? .86 : 0, this.ctx.currentTime, .012);
  }

  play(name) {
    const ctx = this.ctx;
    if (!ctx || !this.enabled || ctx.state === 'closed') return;
    if (name === 'shot') {
      if (ctx.currentTime - this.lastShot < .048) return;
      this.lastShot = ctx.currentTime;
    }
    if (!this.bank.has(name)) this.bank.set(name, makeCue(ctx, name));
    const cue = this.bank.get(name);
    if (!cue) return;
    const source = ctx.createBufferSource();
    source.buffer = cue;
    if (name === 'shot' || name === 'hit' || name === 'kill' ||
        name === 'shove' || name === 'grind' || name === 'takedown')
      source.playbackRate.value = .93 + .14 * Math.random();
    source.connect(this.master);
    source.start();
  }

  update(dt, speed, morph, boost, active) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (!active || !this.enabled) {
      if (this.active) {
        this.engine(now, .63, 0);
        this.wind(now, .8, 0);
        this.active = false;
      }
      return;
    }
    if (!this.active) {
      this.active = true;
      this.gear = 0;
      this.prev = speed;
      this.dip = 0;
      this.nextTick = now;
    }
    if (now < this.nextTick) return;
    this.nextTick = now + .021;
    // Lower the shift point on deceleration to prevent chatter near thresholds.
    let g = this.gear;
    while (g < gears.length - 2 && speed >= gears[g+1]) ++g;
    while (g > 0 && speed < gears[g] - 4) --g;
    if (g > this.gear) this.dip = now + .115;
    this.gear = g;
    const shift = clip((this.dip - now) * 9);
    const rev = clip((speed - gears[g]) / (gears[g+1] - gears[g]));
    const v = clip(speed / 225), car = 1 - clip(morph), jet = clip(boost);
    const throttle = clip(speed - this.prev);
    this.prev = speed;
    const pitch = (g === 0 ? .62 + 1.12 * rev : 1.04 + .67 * rev) + .17 * jet + .13*v + .3*clip((speed-214)/75);
    this.engine(now, car * (pitch - shift*.18) + (1-car) * (.78 + v*.68),
      (.042 + car * (.075 + .036*v + .047*throttle)) * (1 - .45*shift));
    this.wind(now, .58 + .82*v + jet*.31,
      .016 + .205*v + .135*jet + .042*(1-car));
  }
}
