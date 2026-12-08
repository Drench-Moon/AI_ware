(function () {
  'use strict';

  function gearMarkup(className, style, reverse) {
    let teeth = '';
    for (let i = 0; i < 14; i += 1) {
      const a = (i / 14) * Math.PI * 2;
      const x1 = 50 + Math.cos(a) * 30;
      const y1 = 50 + Math.sin(a) * 30;
      const x2 = 50 + Math.cos(a) * 41;
      const y2 = 50 + Math.sin(a) * 41;
      teeth += `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}"/>`;
    }
    return `<svg class="gear ${className || ''}" style="${style}" viewBox="0 0 100 100">
      <g fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round">
        <circle cx="50" cy="50" r="24"/>
        <circle cx="50" cy="50" r="7"/>
        ${teeth}
      </g>
    </svg>`;
  }

  function chainMarkup() {
    let links = '';
    for (let i = 0; i < 9; i += 1) {
      const cy = 16 + i * 36;
      links += i % 2 === 0
        ? `<ellipse cx="40" cy="${cy}" rx="17" ry="10" transform="rotate(90 40 ${cy})"/>`
        : `<ellipse cx="40" cy="${cy}" rx="17" ry="10"/>`;
    }
    return `<svg class="chain" viewBox="0 0 80 340"><g fill="none" stroke="#5a4a32" stroke-width="4" opacity=".9">${links}</g></svg>`;
  }

  function magicCircleMarkup(extraClass) {
    let runes = '';
    for (let i = 0; i < 24; i += 1) {
      const a = (i / 24) * Math.PI * 2;
      const x = 150 + Math.cos(a) * 128;
      const y = 150 + Math.sin(a) * 128;
      runes += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${i % 3 === 0 ? 2.2 : 1.2}"/>`;
    }
    return `<svg class="magic-circle ${extraClass || ''}" viewBox="0 0 300 300">
      <g fill="none" stroke="#c9a227" stroke-width="1.3" stroke-linecap="round">
        <circle cx="150" cy="150" r="142" stroke-dasharray="9 8"/>
        <circle cx="150" cy="150" r="116"/>
        <circle cx="150" cy="150" r="86" stroke-dasharray="3 7"/>
        <path d="M150 8 L273 221 L27 221 Z"/>
        <path d="M150 292 L27 79 L273 79 Z"/>
        ${runes}
      </g>
    </svg>`;
  }

  function embersMarkup(count, className) {
    let items = '';
    for (let i = 0; i < count; i += 1) {
      const left = 6 + (i * 13) % 90;
      items += `<i style="left:${left}%;--dur:${7 + (i % 5) * 2}s;--delay:-${(i * 1.7).toFixed(1)}s;--drift:${(i % 2 === 0 ? 1 : -1) * (10 + i * 3)}px"></i>`;
    }
    return `<div class="embers ${className || ''}">${items}</div>`;
  }

  function batsMarkup() {
    const bat = `<svg viewBox="0 0 40 20"><path d="M20 8c-5-7-12-7-18-3 7 0 10 4 13 9 1-3 3-5 5-5s4 2 5 5c3-5 6-9 13-9-6-4-13-4-18 3z" fill="#1b1416"/></svg>`;
    return `<div class="bats"><span>${bat}</span><span>${bat}</span><span>${bat}</span></div>`;
  }

  function firefliesMarkup() {
    let items = '';
    for (let i = 0; i < 6; i += 1) {
      items += `<i style="left:${12 + i * 14}%;top:${30 + (i % 3) * 16}vh;animation-delay:-${i * 1.3}s"></i>`;
    }
    return `<div class="fireflies">${items}</div>`;
  }

  function bubblesMarkup() {
    let items = '';
    for (let i = 0; i < 8; i += 1) {
      items += `<i style="left:${8 + i * 11}%;--dur:${8 + (i % 4) * 2}s;animation-delay:-${i * 1.5}s"></i>`;
    }
    return `<div class="bubbles">${items}</div>`;
  }

  function tombMarkup(style, cross) {
    return `<div class="tomb" style="${style}">
      <svg viewBox="0 0 100 140">
        <path d="M15 138V55c0-22 16-38 35-38s35 16 35 38v83z" fill="#2b2d2b" stroke="#4b4f49" stroke-width="2"/>
        ${cross ? '<path d="M35 60h30M50 44v34" stroke="#6b6f64" stroke-width="3" opacity=".55"/>' : '<path d="M32 70h36M32 82h28M32 94h32" stroke="#5e635a" stroke-width="2" opacity=".4"/>'}
      </svg>
    </div>`;
  }

  const Backgrounds = {
    _raf: null,
    _resize: null,
    _mouse: null,
    _canvas: null,
    _theme: null,
    _sub: null,

    stop() {
      if (this._raf) cancelAnimationFrame(this._raf);
      this._raf = null;
      if (this._resize) window.removeEventListener('resize', this._resize);
      this._resize = null;
      if (this._mouse) document.removeEventListener('mousemove', this._mouse);
      this._mouse = null;
      this._canvas = null;
      this._theme = null;
      this._sub = null;
    },

    forceApply(theme, sub) {
      this._theme = null;
      this._sub = null;
      this.apply(theme, sub);
    },

    apply(theme, sub) {
      if (this._theme === theme && this._sub === sub) return;
      this.stop();
      this._theme = theme;
      this._sub = sub;
      const layer = document.getElementById('bg-layer');
      if (!layer) return;
      let html = '';
      if (theme === 'mint') html = this.mint();
      else if (theme === 'dark') html = this.dark(sub);
      else if (theme === 'medieval') html = this.medieval(sub);
      else if (theme === 'cyber') html = this.cyber(sub);
      layer.innerHTML = html;
      if (theme === 'cyber' && sub === 'cyber-mecha') this.startRain(layer);
      if (theme === 'dark' && sub === 'dark-abyss') this.startEyeTracking(layer);
    },

    mint() {
      const shapes = [
        { c: 'circle', l: '5%', t: '12%', s: 74, d: 17, dx: 24, dy: -30, r: 12 },
        { c: 'ring', l: '82%', t: '14%', s: 92, d: 22, dx: -22, dy: 26, r: -10 },
        { c: 'square', l: '12%', t: '68%', s: 58, d: 19, dx: 30, dy: -18, r: 18 },
        { c: 'tri', l: '70%', t: '58%', s: 82, d: 24, dx: -18, dy: -34, r: -14 },
        { c: 'plus', l: '48%', t: '8%', s: 30, d: 15, dx: 10, dy: 22, r: 10 },
        { c: 'circle', l: '88%', t: '78%', s: 44, d: 16, dx: -26, dy: -20, r: 8 },
        { c: 'ring', l: '30%', t: '34%', s: 38, d: 20, dx: 16, dy: 26, r: 6 },
        { c: 'square', l: '58%', t: '84%', s: 36, d: 23, dx: -22, dy: -24, r: -22 },
        { c: 'plus', l: '76%', t: '40%', s: 24, d: 13, dx: 12, dy: -12, r: 8 },
        { c: 'tri', l: '4%', t: '42%', s: 52, d: 21, dx: 22, dy: 18, r: 16 }
      ];
      return `<div class="scene scene-mint">
        <div class="orb a"></div><div class="orb b"></div>
        ${shapes.map((s) => `<div class="geo ${s.c}" style="left:${s.l};top:${s.t};width:${s.s}px;height:${s.s}px;--dur:${s.d}s;--dx:${s.dx}px;--dy:${s.dy}px;--rot:${s.r}deg"></div>`).join('')}
      </div>`;
    },

    dark(sub) {
      const shared = `<div class="fog f1"></div><div class="fog f2"></div><div class="ground-glow"></div>`;
      if (sub === 'dark-moon') {
        const crow = `<svg viewBox="0 0 30 18"><path d="M15 8c-4-6-9-6-13-3 5 0 7 3 9 7 1-3 2-4 4-4s3 1 4 4c2-4 4-7 9-7-4-3-9-3-13 3z" fill="#1a1416" stroke="#2c2325" stroke-width=".6"/></svg>`;
        return `<div class="scene scene-dark scene-moon">
          ${shared}
          <div class="blood-moon"></div>
          <svg class="dead-tree" viewBox="0 0 600 500">
            <path d="M290 500V270c0-40-30-60-60-80-20-14-30-36-30-58M290 310c40-20 70-30 100-66 14-18 20-40 18-60M290 250c-18-38-10-70 6-100 10-20 26-30 38-44M290 380c60-10 96-30 130-20M290 430c-50-14-90-10-120-36M250 210c-30-10-52-2-74-18M340 260c30 16 54 18 82 12" stroke="#241a1a" stroke-width="12" fill="none" stroke-linecap="round"/>
          </svg>
          <div class="crow c1" style="left:0;top:16vh">${crow}</div>
          <div class="crow c2" style="left:0">${crow}</div>
          <div class="crow c3" style="left:0">${crow}</div>
          ${batsMarkup()}
          ${embersMarkup(6, 'ash')}
        </div>`;
      }
      if (sub === 'dark-hospital') {
        return `<div class="scene scene-dark scene-hospital">
          ${shared}
          <div class="light l1"></div><div class="light l2"></div><div class="light l3"></div>
          <svg class="ecg" viewBox="0 0 1200 110" preserveAspectRatio="none">
            <path d="M0 62 H90 l16-4 l12 8 l10-46 l14 82 l12-70 l14 34 l18-4 H330 l16-3 l12 6 l10-38 l14 68 l12-58 l14 30 l18-5 H700 l16-3 l12 6 l10-42 l14 72 l12-62 l14 32 l18-3 H1200"/>
          </svg>
          <div class="paper p1" style="left:12%"></div>
          <div class="paper p2"></div>
          <div class="paper p3"></div>
          <div class="iv"><span class="bag"></span><span class="drip"></span></div>
          ${embersMarkup(4, 'ash')}
        </div>`;
      }
      if (sub === 'dark-abyss') {
        const tentacle = `<svg viewBox="0 0 220 420"><path d="M110 420C110 330 30 310 30 230c0-66 62-78 62-144 0-34-22-54-22-78" fill="none" stroke="#5d3a9a" stroke-width="30" stroke-linecap="round" opacity=".6"/><path d="M110 420C110 330 30 310 30 230c0-66 62-78 62-144 0-34-22-54-22-78" fill="none" stroke="#a78bfa" stroke-width="3" stroke-linecap="round" opacity=".25"/></svg>`;
        return `<div class="scene scene-dark scene-abyss">
          ${shared}
          <div class="tentacle t1">${tentacle}</div>
          <div class="tentacle t2">${tentacle}</div>
          <div class="tentacle t3">${tentacle}</div>
          <div class="eye e1"><div class="pupil"></div></div>
          <div class="eye e2"><div class="pupil"></div></div>
          <div class="eye e3"><div class="pupil"></div></div>
          <div class="eye e4"><div class="pupil"></div></div>
          ${bubblesMarkup()}
        </div>`;
      }
      return `<div class="scene scene-dark scene-grave">
        ${shared}
        <div class="moon"></div>
        ${tombMarkup('left:7vw;width:100px;height:140px;bottom:7vh', true)}
        ${tombMarkup('left:22vw;width:74px;height:104px;bottom:7vh', false)}
        ${tombMarkup('left:36vw;width:120px;height:166px;bottom:6vh', true)}
        <div class="coffin"><div class="base"></div><div class="glow"></div><div class="lid"></div></div>
        <svg class="skull" viewBox="0 0 100 100">
          <path d="M50 8C28 8 12 24 12 46c0 14 7 24 18 29v13h40V75c11-5 18-15 18-29C88 24 72 8 50 8z" fill="#c9c6b5" opacity=".78"/>
          <ellipse cx="35" cy="45" rx="9" ry="11" fill="#0b0a08"/>
          <ellipse cx="65" cy="45" rx="9" ry="11" fill="#0b0a08"/>
          <circle class="eye-glow" cx="35" cy="46" r="3.6" fill="#9cff6b"/>
          <circle class="eye-glow" cx="65" cy="46" r="3.6" fill="#9cff6b"/>
          <path d="M45 63h10l-1 12h-8z" fill="#0b0a08"/>
          <path d="M38 79h24M42 85h16" stroke="#6f6b5e" stroke-width="2" stroke-linecap="round"/>
        </svg>
        <div class="zombie">
          <svg viewBox="0 0 100 170">
            <path d="M44 12c9 0 15 6 15 14 0 7-4 11-8 13l3 18 20 10-8 24-14-4v22l8 22-12 6-9-24-7 24-12-4 7-26V80l-14-7 6-22 18-2 1-13c-3-3-5-7-5-12 0-8 6-12 11-12z" fill="#596049" opacity=".85"/>
            <circle cx="49" cy="24" r="2.4" fill="#a7ff6b"/>
            <path d="M18 58l-12 22M78 62l14 18" stroke="#596049" stroke-width="9" stroke-linecap="round" opacity=".85"/>
          </svg>
        </div>
        ${batsMarkup()}
        ${firefliesMarkup()}
        <div class="ghost"></div>
      </div>`;
    },

    medieval(sub) {
      let extra = '';
      if (sub === 'medieval-knight') {
        extra = `${chainMarkup()}
          <svg class="crest" viewBox="0 0 200 240">
            <path d="M100 8l78 28v62c0 60-36 106-78 134-42-28-78-74-78-134V36z" fill="none" stroke="#6e2f2f" stroke-width="6"/>
            <path d="M100 30l54 20v46c0 44-24 78-54 100-30-22-54-56-54-100V50z" fill="none" stroke="#c9a227" stroke-width="2.5"/>
            <path d="M100 62v92M72 96h56M84 118h32" stroke="#6e2f2f" stroke-width="5" stroke-linecap="round"/>
          </svg>
          <svg class="sword" viewBox="0 0 44 240">
            <path d="M22 8l8 30v104l-8 22-8-22V38z" fill="none" stroke="#9aa0a8" stroke-width="2.4"/>
            <path d="M8 168h28M22 154v58M17 210h10" stroke="#6e2f2f" stroke-width="4.5" stroke-linecap="round"/>
          </svg>
          <div class="banner"></div>`;
      } else if (sub === 'medieval-alchemy') {
        extra = `${magicCircleMarkup('outer')}${magicCircleMarkup('inner')}
          <svg class="needle" viewBox="0 0 160 160">
            <g fill="none" stroke="#6f4a2c" stroke-width="2">
              <circle cx="80" cy="80" r="70"/><circle cx="80" cy="80" r="52" stroke-dasharray="4 6"/>
              <path d="M80 80L80 20M80 80L24 112"/>
              <circle cx="80" cy="80" r="6" fill="#c9a227" stroke="none"/>
            </g>
          </svg>
          <div class="flask"><i class="bub b1"></i><i class="bub b2"></i><i class="bub b3"></i></div>`;
      } else {
        extra = `<div class="steam s1" style="left:70%;bottom:7vh"></div>
          <div class="steam s2" style="left:78%;bottom:12vh;animation-delay:-3s"></div>
          <div class="steam s3" style="left:62%;bottom:4vh;animation-delay:-6s"></div>
          <div class="candle"><div class="body"></div><div class="flame"></div></div>
          <div class="lantern"><span class="cage"></span><span class="glow"></span></div>`;
      }
      return `<div class="scene scene-medieval">
        <div class="parchment-grain"></div>
        ${gearMarkup('g1', 'left:5vw;top:10vh;width:210px;height:210px', false)}
        ${gearMarkup('g2', 'left:15vw;top:30vh;width:130px;height:130px', true)}
        ${gearMarkup('g3', 'right:7vw;top:52vh;width:170px;height:170px', false)}
        ${extra}
        ${embersMarkup(8)}
        <div class="vignette"></div>
      </div>`;
    },

    cyber(sub) {
      const mecha = sub === 'cyber-mecha';
      const particles = `<div class="cyber-particles">${Array.from({ length: 10 }, (_, i) => `<i style="left:${6 + i * 9}%;bottom:-2vh;animation-delay:-${(i * 0.9).toFixed(1)}s"></i>`).join('')}</div>`;
      return `<div class="scene scene-cyber ${mecha ? 'mecha' : 'neon'}">
        <div class="grid"></div>
        <div class="neon-orb cyan"></div><div class="neon-orb magenta"></div>
        <div class="hud-ring r1"></div><div class="hud-ring r2"></div>
        <div class="hud-corner c1"></div><div class="hud-corner c2"></div>
        <div class="glitch-bars"><i></i><i></i><i></i><i></i></div>
        <div class="wire tri"></div><div class="wire hex"></div>
        <div class="glyphs"><span>∑</span><span>∞</span><span>01</span><span>α</span><span>lim</span></div>
        <div class="beams"><i></i><i></i></div>
        ${particles}
        ${mecha ? '<canvas class="data-rain"></canvas>' : ''}
        <div class="scanlines"></div>
      </div>`;
    },

    startRain(layer) {
      const canvas = layer.querySelector('.data-rain');
      if (!canvas || document.body.dataset.anim === 'off') return;
      const ctx = canvas.getContext('2d');
      let width = 0;
      let height = 0;
      let columns = [];
      const chars = '01アカサタナハマヤラワABCDEFGHIJKLMNOPQRSTUVWXYZ{}[]<>/\\|=+*#$%';
      const fontSize = 14;
      const setup = () => {
        width = canvas.width = window.innerWidth;
        height = canvas.height = window.innerHeight;
        const count = Math.floor(width / fontSize);
        columns = Array.from({ length: count }, () => Math.floor(Math.random() * height / fontSize));
      };
      setup();
      this._resize = setup;
      window.addEventListener('resize', setup);
      let last = 0;
      const draw = (time) => {
        if (!canvas.isConnected) return;
        if (document.body.dataset.anim === 'off') {
          this._raf = requestAnimationFrame(draw);
          return;
        }
        if (time - last > 48) {
          last = time;
          ctx.fillStyle = 'rgba(5,6,13,.16)';
          ctx.fillRect(0, 0, width, height);
          ctx.font = `${fontSize}px Consolas, monospace`;
          for (let i = 0; i < columns.length; i += 1) {
            const text = chars[Math.floor(Math.random() * chars.length)];
            const x = i * fontSize;
            const y = columns[i] * fontSize;
            ctx.fillStyle = Math.random() > 0.92 ? '#ff2bd6' : (Math.random() > 0.6 ? '#00e5ff' : '#1d8fa3');
            ctx.fillText(text, x, y);
            if (y > height && Math.random() > 0.975) columns[i] = 0;
            else columns[i] += 1;
          }
        }
        this._raf = requestAnimationFrame(draw);
      };
      this._raf = requestAnimationFrame(draw);
    },

    startEyeTracking(layer) {
      const eyes = Array.from(layer.querySelectorAll('.eye'));
      if (!eyes.length) return;
      this._mouse = (event) => {
        const cx = window.innerWidth / 2;
        const cy = window.innerHeight / 2;
        const dx = Math.max(-1, Math.min(1, (event.clientX - cx) / (window.innerWidth / 2)));
        const dy = Math.max(-1, Math.min(1, (event.clientY - cy) / (window.innerHeight / 2)));
        eyes.forEach((eye) => {
          eye.style.setProperty('--eye-x', dx.toFixed(2));
          eye.style.setProperty('--eye-y', dy.toFixed(2));
        });
      };
      document.addEventListener('mousemove', this._mouse);
    }
  };

  window.Backgrounds = Backgrounds;
})();
