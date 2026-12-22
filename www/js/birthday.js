/* ============================================================
   Birthday theme — a paid add-on (ToddlStore 'birthday').

   While it is on, the home title reads "Happy Birthday <name>!"
   in big candy letters, a pair of balloons bob beside it, and the
   grown-up's recorded birthday message plays:
     - once when Toddl opens, and
     - whenever the child presses the title. The letters sink into
       the page under the finger like a soft key, then spring back
       up in a little wave with a puff of confetti. There is no
       button shape around them; the words themselves are the key.
   With no recording yet, Toddl's own "Happy birthday" plays.
   ============================================================ */

(function () {
  'use strict';

  var LINE = 'birthday message';
  // letter colour and the deeper ledge it stands on
  var COLORS = [['#d98b80', '#b5685e'], ['#d9b45a', '#b08e3c'], ['#8fae7c', '#6d8a5b'],
                ['#7f9db8', '#5f7d98'], ['#a08fb8', '#7f6e98']];

  var home = document.getElementById('screen-home');
  var title = home && home.querySelector('.home-title');
  var text = title && title.querySelector('.home-title-text');
  if (!title || !text) return;

  var balloons = null;
  var shown = '';

  function letters(str, from) {
    var out = '';
    for (var i = 0; i < str.length; i++) {
      var ch = str.charAt(i);
      if (ch === ' ') { out += ' '; continue; }
      var k = from + i;
      var c = COLORS[k % COLORS.length];
      out += '<span class="bday-letter" style="--i:' + k + ';--c:' + c[0] + ';--d:' + c[1] + '">' +
        escapeHtml(ch) + '</span>';
    }
    return out;
  }

  function escapeHtml(ch) {
    return ch.replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; });
  }

  function balloonSvg(color, deep) {
    return '<svg viewBox="0 0 60 120" aria-hidden="true">' +
      '<path d="M30 74 C26 86 36 96 30 108 C26 114 30 118 32 120" fill="none" stroke="#b5aa9c" stroke-width="1.6"/>' +
      '<ellipse cx="30" cy="38" rx="24" ry="30" fill="' + color + '"/>' +
      '<path d="M26 70 L34 70 L31 66 L29 66 Z" fill="' + deep + '"/>' +
      '<ellipse cx="21" cy="25" rx="5" ry="9" fill="#ffffff" opacity="0.45" transform="rotate(-20 21 25)"/>' +
    '</svg>';
  }

  function render() {
    var on = ToddlTheme.birthdayActive();
    var name = ToddlTheme.get().childName;
    var want = on ? 'bday:' + name : 'plain';
    if (want === shown) return;
    shown = want;

    title.classList.toggle('is-birthday', on);
    if (!on) {
      text.textContent = 'Toddl';
      text.style.fontSize = '';
      title.removeAttribute('role');
      title.removeAttribute('aria-label');
      if (balloons) { balloons.parentNode.removeChild(balloons); balloons = null; }
      return;
    }

    var first = ToddlLang.t('Happy Birthday');
    var second = name ? name + '!' : '!';
    text.innerHTML = '<span class="bday-words">' + letters(first, 0) + '</span>' +
      (name ? ' ' : '') + '<span class="bday-words">' + letters(second, first.length) + '</span>';
    // long names: shrink so it still fits on one line
    var len = first.length + second.length + 1;
    text.style.fontSize = len > 20 ? (20 / len).toFixed(3) + 'em' : '';
    title.setAttribute('role', 'button');
    title.setAttribute('aria-label', first + (name ? ' ' + name : '') + '. ' + ToddlLang.t('Press to hear your message.'));

    if (!balloons) {
      balloons = document.createElement('div');
      balloons.className = 'bday-balloons';
      balloons.setAttribute('aria-hidden', 'true');
      balloons.innerHTML =
        '<span class="bday-balloon is-left">' + balloonSvg('#e6b8b0', '#cf9188') + '</span>' +
        '<span class="bday-balloon is-left2">' + balloonSvg('#a8bfd4', '#7f9db8') + '</span>' +
        '<span class="bday-balloon is-right">' + balloonSvg('#ecd9a0', '#d4b96a') + '</span>' +
        '<span class="bday-balloon is-right2">' + balloonSvg('#b7c9a8', '#93aa81') + '</span>';
      title.parentNode.insertBefore(balloons, title);
    }
  }

  function playMessage() {
    return ToddlAudio.say(LINE, { always: true });
  }

  /* ---------- the push ---------- */

  function confetti() {
    var box = document.createElement('div');
    box.className = 'bday-confetti';
    box.setAttribute('aria-hidden', 'true');
    for (var i = 0; i < 22; i++) {
      var p = document.createElement('span');
      var ang = (Math.random() * 300 - 150) * Math.PI / 180;    // mostly upward
      var dist = 60 + Math.random() * 110;
      p.style.setProperty('--x', (Math.sin(ang) * dist).toFixed(0) + 'px');
      p.style.setProperty('--y', (-Math.cos(ang) * dist * 0.8).toFixed(0) + 'px');
      p.style.setProperty('--r', (Math.random() * 540 - 270).toFixed(0) + 'deg');
      p.style.background = COLORS[i % COLORS.length][0];
      p.style.animationDelay = (Math.random() * 0.08).toFixed(2) + 's';
      if (i % 3 === 0) p.className = 'is-dot';
      box.appendChild(p);
    }
    title.appendChild(box);
    window.setTimeout(function () { if (box.parentNode) box.parentNode.removeChild(box); }, 1400);
  }

  var pressed = false;

  title.addEventListener('pointerdown', function (e) {
    if (!ToddlTheme.birthdayActive() || !e.isPrimary) return;
    pressed = true;
    title.classList.remove('is-released');
    title.classList.add('is-pressed');
    if (window.ToddlHaptics) ToddlHaptics.impact('LIGHT');
  });

  function lift(fire) {
    if (!pressed) return;
    pressed = false;
    title.classList.remove('is-pressed');
    void title.offsetWidth;                 // restart the spring-back
    title.classList.add('is-released');
    if (fire) {
      ToddlAudio.unlock();
      playMessage();
      confetti();
    }
  }

  title.addEventListener('pointerup', function () { lift(true); });
  title.addEventListener('pointercancel', function () { lift(false); });
  title.addEventListener('pointerleave', function () { lift(false); });
  title.addEventListener('animationend', function (e) {
    if (e.animationName === 'bday-spring') title.classList.remove('is-released');
  });

  /* ---------- on opening Toddl ----------
     The app shells allow sound straight away; a browser waits for
     the first touch, so the message plays then instead. */

  function greet() {
    if (!ToddlTheme.birthdayActive()) return;
    playMessage().then(function (ok) {
      if (ok) { confetti(); return; }
      document.addEventListener('pointerdown', function once(e) {
        document.removeEventListener('pointerdown', once, true);
        if (title.contains(e.target)) return;     // the press plays it anyway
        ToddlAudio.unlock();
        playMessage();
      }, true);
    });
  }

  ToddlTheme.onChange(render);
  render();
  (ToddlVoices.ready || Promise.resolve()).then(function () {
    window.setTimeout(greet, 600);
  });

  window.ToddlBirthday = { LINE: LINE, play: playMessage, balloon: balloonSvg };
})();
