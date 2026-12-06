/* ============================================================
   The North Pole — the Christmas theme's answer to the galaxy.

   Pop the Christmas tree bubble and the snowy day gives way to a
   polar night: an aurora over far mountains, and Santa's workshop
   glowing in the snow, with elves at work, a big lit tree, the
   candy-striped pole itself, reindeer hitched to a loaded sleigh
   and a little row of elf cottages. Like the galaxy it is a full
   turn-around world in parallax layers; the Bubbles game owns the
   panning, this file only draws the layers.

   Everything is drawn here as flat, soft SVG so it sits with the
   rest of Toddl. Units: the ground line is y = 100 and the scene
   is drawn at SCALE, so the screen shows 100 / SCALE units top to
   bottom (three quarters of them above the ground) and every
   layer is half as tall again, for looking up and down.
   ============================================================ */

(function () {
  'use strict';

  var SNOW = '#f3f7fc', SNOW_SHADE = '#d9e4f1', SNOW_DEEP = '#c5d4e7';
  var RED = '#d4635a', RED_DEEP = '#b04a43';
  var GREEN = '#7fa878', GREEN_DEEP = '#5d8759';
  var GOLD = '#f0c96a', GOLD_DEEP = '#d4a74a';
  var CREAM = '#fdf8ee', SKIN = '#f6d2b8', INK = '#4a4039';
  var WOOD = '#c9906c', WOOD_DEEP = '#a8734f';
  var BULBS = ['#e07a70', '#f0c96a', '#8fbf86', '#8ab4dc'];

  function rnd(seed) {            // small repeatable generator: the scene is the same every visit
    var s = seed;
    return function () { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
  }

  var SCALE = 0.8;
  var TOP = 100 - 100 / SCALE;        // the highest y a layer can show
  var BOT = TOP + 150 / SCALE;        // ...and the lowest

  function wrap(w, inner) {
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 ' + TOP + ' ' + w + ' ' + (BOT - TOP) +
      '" preserveAspectRatio="none" aria-hidden="true">' + inner + '</svg>';
  }

  /* ---------- small props ---------- */

  function pine(x, y, s, lit) {
    var dots = '';
    if (lit) {
      var spots = [[-3, -13, 0], [3, -17, 1], [-5, -6, 2], [1, -8, 3], [6, -5, 0], [-1, -21, 2]];
      for (var i = 0; i < spots.length; i++) {
        dots += '<circle class="xmas-bulb" style="animation-delay:' + (-(i * 0.9) % 3.7).toFixed(1) + 's" cx="' +
          spots[i][0] + '" cy="' + spots[i][1] + '" r="0.9" fill="' + BULBS[spots[i][2]] + '"/>';
      }
    }
    return '<g transform="translate(' + x + ' ' + y + ') scale(' + s + ')">' +
      '<rect x="-1.2" y="-3" width="2.4" height="4" fill="#9c7b5d"/>' +
      '<path d="M0 -17 L10 -2 Q0 1 -10 -2 Z" fill="#6f9470"/>' +
      '<path d="M0 -24 L8 -10 Q0 -7.5 -8 -10 Z" fill="#7da37c"/>' +
      '<path d="M0 -30 L5.6 -18 Q0 -16 -5.6 -18 Z" fill="#8bb088"/>' +
      '<path d="M0 -30 L2.8 -24 Q1.4 -25.5 0 -24 Q-1.4 -25.5 -2.8 -24 Z" fill="#ffffff"/>' +
      '<path d="M-4 -13.6 Q-2 -15 0 -13.4 Q2 -15 4 -13.6 L5 -11.6 Q2.4 -13 0 -11.4 Q-2.4 -13 -5 -11.6 Z" fill="#ffffff" opacity="0.9"/>' +
      '<path d="M-6 -5.6 Q-3 -7 0 -5.2 Q3 -7 6 -5.6 L7 -3.6 Q3.4 -5 0 -3.2 Q-3.4 -5 -7 -3.6 Z" fill="#ffffff" opacity="0.9"/>' +
      dots + '</g>';
  }

  function present(x, y, w, h, color, ribbon) {
    return '<g transform="translate(' + x + ' ' + y + ')">' +
      '<rect x="' + (-w / 2) + '" y="' + (-h) + '" width="' + w + '" height="' + h + '" rx="0.8" fill="' + color + '"/>' +
      '<rect x="' + (-w / 2) + '" y="' + (-h) + '" width="' + w + '" height="' + (h * 0.26) + '" rx="0.8" fill="#ffffff" opacity="0.18"/>' +
      '<rect x="-0.8" y="' + (-h) + '" width="1.6" height="' + h + '" fill="' + ribbon + '"/>' +
      '<path d="M0 ' + (-h) + ' C-3.4 ' + (-h - 3.4) + ' -4.4 ' + (-h + 0.2) + ' 0 ' + (-h) +
        ' C3.4 ' + (-h - 3.4) + ' 4.4 ' + (-h + 0.2) + ' 0 ' + (-h) + ' Z" fill="' + ribbon + '"/>' +
      '</g>';
  }

  function candyCane(x, y, s) {
    return '<g transform="translate(' + x + ' ' + y + ') scale(' + s + ')" fill="none" stroke-linecap="round">' +
      '<path d="M0 0 V-9 A3 3 0 0 1 6 -9" stroke="#ffffff" stroke-width="2.4"/>' +
      '<path d="M0 -1 V-9 A3 3 0 0 1 5.6 -9.6" stroke="' + RED + '" stroke-width="2.4" stroke-dasharray="1.5 2.1" stroke-linecap="butt"/>' +
      '</g>';
  }

  /* ---------- characters ---------- */

  // A little elf, about 15 tall. opts: tunic, hat (colors), pose, step (a quick walking bob).
  function elf(x, y, o) {
    o = o || {};
    var tunic = o.tunic || GREEN, tunicDeep = o.tunic === RED ? RED_DEEP : GREEN_DEEP;
    var hat = o.hat || RED;
    var flip = o.flip ? ' scale(-1 1)' : '';
    var s = o.s || 1;
    var held = '';
    var rightArm;
    // left arm hangs at the side, unless both hands are busy
    var leftArm = '<path d="M-3 -8.2 L-4.6 -4.8" stroke="' + tunic + '" stroke-width="2" stroke-linecap="round"/>' +
      '<circle cx="-4.8" cy="-4.4" r="1.05" fill="' + SKIN + '"/>';
    if (o.pose === 'wave') {
      rightArm = '<g class="np-wave"><path d="M3 -8.4 L6.6 -12" stroke="' + tunic + '" stroke-width="2" stroke-linecap="round"/>' +
        '<circle cx="7" cy="-12.6" r="1.15" fill="' + SKIN + '"/></g>';
    } else if (o.pose === 'hammer') {
      rightArm = '<g class="np-hammer"><path d="M3 -8.2 L6.8 -9.6" stroke="' + tunic + '" stroke-width="2" stroke-linecap="round"/>' +
        '<circle cx="7.2" cy="-9.8" r="1.1" fill="' + SKIN + '"/>' +
        '<path d="M7.2 -9.8 L9.4 -13.4" stroke="#9c7b5d" stroke-width="0.8" stroke-linecap="round"/>' +
        '<rect x="7.8" y="-15.4" width="3.6" height="2.2" rx="0.5" fill="#8d97a6" transform="rotate(32 9.6 -14.3)"/></g>';
    } else if (o.pose === 'carry') {
      // both arms reach forward to the present; the left one runs behind the
      // tunic, so only the two hands on the present show
      leftArm = '<path d="M-3 -8.2 L3.2 -6.8" stroke="' + tunic + '" stroke-width="2" stroke-linecap="round"/>';
      rightArm = '<path d="M3 -8.2 L5.4 -6.6" stroke="' + tunic + '" stroke-width="2" stroke-linecap="round"/>';
      held = present(5.6, -5.2, 5.2, 4.4, o.gift || '#8ab4dc', GOLD) +
        '<circle cx="3.4" cy="-6.6" r="1.05" fill="' + SKIN + '"/><circle cx="7.8" cy="-6.6" r="1.05" fill="' + SKIN + '"/>';
    } else {
      rightArm = '<path d="M3 -8.2 L4.6 -4.8" stroke="' + tunic + '" stroke-width="2" stroke-linecap="round"/>' +
        '<circle cx="4.8" cy="-4.4" r="1.05" fill="' + SKIN + '"/>';
    }
    return '<g transform="translate(' + x + ' ' + y + ') scale(' + s + ')' + flip + '">' +
      '<g class="np-bob" style="animation-delay:' + (o.delay || 0) + 's' + (o.step ? ';animation-duration:0.5s' : '') + '">' +
      // legs in striped tights, curled shoes
      '<rect x="-2.3" y="-3.4" width="1.7" height="3" fill="' + CREAM + '"/><rect x="0.6" y="-3.4" width="1.7" height="3" fill="' + CREAM + '"/>' +
      '<rect x="-2.3" y="-2.4" width="1.7" height="0.8" fill="' + hat + '"/><rect x="0.6" y="-2.4" width="1.7" height="0.8" fill="' + hat + '"/>' +
      '<path d="M-3.6 0 Q-3.6 -1.5 -1.6 -1.4 Q-0.4 -1.3 -0.5 0 Z" fill="' + tunicDeep + '"/>' +
      '<path d="M0.5 0 Q0.4 -1.4 1.8 -1.4 Q4 -1.6 4.2 -0.4 Q3.6 0 3 0 Z" fill="' + tunicDeep + '"/>' +
      // left arm, tunic, collar, belt
      leftArm +
      '<path d="M-3.4 -9.6 Q0 -10.6 3.4 -9.6 L4.6 -2.8 Q0 -1.6 -4.6 -2.8 Z" fill="' + tunic + '"/>' +
      '<rect x="-4.3" y="-5.4" width="8.6" height="1.3" rx="0.4" fill="' + INK + '" opacity="0.75"/>' +
      '<rect x="-0.9" y="-5.7" width="1.8" height="1.9" rx="0.4" fill="' + GOLD + '"/>' +
      '<path d="M-3.6 -9.8 L-2.2 -8 L-0.9 -9.6 L0 -8 L0.9 -9.6 L2.2 -8 L3.6 -9.8 Q0 -10.9 -3.6 -9.8 Z" fill="' + hat + '"/>' +
      rightArm + held +
      // head: pointy ears, dot eyes, rosy cheeks
      '<path d="M-3.9 -13.6 L-6.4 -15 L-4 -11.8 Z" fill="' + SKIN + '"/><path d="M3.9 -13.6 L6.4 -15 L4 -11.8 Z" fill="' + SKIN + '"/>' +
      '<circle cx="0" cy="-13.2" r="4.2" fill="' + SKIN + '"/>' +
      '<circle cx="-1.5" cy="-13" r="0.62" fill="' + INK + '"/><circle cx="1.5" cy="-13" r="0.62" fill="' + INK + '"/>' +
      '<ellipse cx="-2.7" cy="-11.9" rx="0.95" ry="0.6" fill="#f2a59c" opacity="0.75"/><ellipse cx="2.7" cy="-11.9" rx="0.95" ry="0.6" fill="#f2a59c" opacity="0.75"/>' +
      '<path d="M-1 -11.4 Q0 -10.5 1 -11.4" fill="none" stroke="' + INK + '" stroke-width="0.42" stroke-linecap="round"/>' +
      // pointy hat with a bell
      '<path d="M-4.4 -15.2 Q-2 -22 3.6 -23.4 Q2.2 -18.6 4.4 -15.2 Q0 -16.9 -4.4 -15.2 Z" fill="' + hat + '"/>' +
      '<path d="M-4.6 -15 Q0 -17.4 4.6 -15 Q4.8 -14 4.2 -13.8 Q0 -15.9 -4.2 -13.8 Q-4.8 -14 -4.6 -15 Z" fill="' + CREAM + '"/>' +
      '<circle cx="3.9" cy="-23.6" r="1.05" fill="' + GOLD + '"/>' +
      '</g></g>';
  }

  // Santa, about 30 tall, waving.
  function santa(x, y, s) {
    return '<g transform="translate(' + x + ' ' + y + ') scale(' + (s || 1) + ')">' +
      '<g class="np-bob" style="animation-duration:3.6s">' +
      // boots
      '<path d="M-7.4 0 Q-7.6 -3.2 -4.2 -3.2 Q-1.4 -3.2 -1.4 0 Z" fill="' + INK + '"/>' +
      '<path d="M1.4 0 Q1.4 -3.2 4.2 -3.2 Q7.6 -3.2 7.4 0 Z" fill="' + INK + '"/>' +
      // left arm (down), body, trim, belt
      '<path d="M-7 -15 Q-11.4 -12 -10.6 -7.4" fill="none" stroke="' + RED + '" stroke-width="4.2" stroke-linecap="round"/>' +
      '<circle cx="-10.6" cy="-6.6" r="2.1" fill="' + CREAM + '"/>' +
      '<path d="M-8.6 -17 Q0 -21.4 8.6 -17 Q11.4 -7 9.2 -2.4 Q0 0.6 -9.2 -2.4 Q-11.4 -7 -8.6 -17 Z" fill="' + RED + '"/>' +
      '<path d="M5 -18.4 Q9.6 -10 8.2 -2.8 Q9.6 -3.2 9.2 -2.4 Q11.4 -7 8.6 -17 Z" fill="' + RED_DEEP + '" opacity="0.3"/>' +
      '<rect x="-1.5" y="-18" width="3" height="16.6" fill="' + CREAM + '"/>' +
      '<path d="M-9.4 -3.4 Q0 -0.2 9.4 -3.4 L9 -0.6 Q0 2.4 -9 -0.6 Z" fill="' + CREAM + '"/>' +
      '<path d="M-10 -9.6 Q0 -7.4 10 -9.6 L9.9 -6.6 Q0 -4.4 -9.9 -6.6 Z" fill="' + INK + '"/>' +
      '<rect x="-2.4" y="-9.9" width="4.8" height="4.2" rx="0.9" fill="' + GOLD + '"/><rect x="-1.1" y="-8.8" width="2.2" height="2" rx="0.4" fill="' + INK + '"/>' +
      // waving arm: pivots on the shoulder (7, -15) in Santa's own units.
      // view-box, not the fill-box the elves use, so the origin is that
      // point rather than an offset from the arm's bounding box.
      '<g class="np-wave" style="transform-box: view-box; transform-origin: 7px -15px"><path d="M7 -15 Q11.6 -18 12 -23.4" fill="none" stroke="' + RED + '" stroke-width="4.2" stroke-linecap="round"/>' +
      '<rect x="9.4" y="-25.6" width="5" height="2.4" rx="1.2" fill="' + CREAM + '" transform="rotate(-8 12 -24)"/>' +
      '<circle cx="12.4" cy="-27" r="2.2" fill="' + CREAM + '"/></g>' +
      // head, beard, face
      '<circle cx="0" cy="-23.6" r="6.4" fill="' + SKIN + '"/>' +
      '<path d="M-6.6 -23.4 Q-7.8 -15.2 0 -13 Q7.8 -15.2 6.6 -23.4 Q4.8 -19.8 0 -20.2 Q-4.8 -19.8 -6.6 -23.4 Z" fill="' + CREAM + '"/>' +
      '<path d="M-0.2 -21.4 Q-3.6 -19.2 -5 -21.6 Q-2.8 -23.4 -0.2 -21.4 Z" fill="#ffffff"/><path d="M0.2 -21.4 Q3.6 -19.2 5 -21.6 Q2.8 -23.4 0.2 -21.4 Z" fill="#ffffff"/>' +
      '<circle cx="0" cy="-22.6" r="1.15" fill="#eba094"/>' +
      '<circle cx="-2.4" cy="-25" r="0.8" fill="' + INK + '"/><circle cx="2.4" cy="-25" r="0.8" fill="' + INK + '"/>' +
      '<ellipse cx="-4.3" cy="-23.2" rx="1.2" ry="0.8" fill="#f2a59c" opacity="0.8"/><ellipse cx="4.3" cy="-23.2" rx="1.2" ry="0.8" fill="#f2a59c" opacity="0.8"/>' +
      // hat
      '<path d="M-6.4 -27.2 Q-4.6 -36.6 2.6 -37 Q8.4 -37 10.4 -30.6 Q7.4 -33 5.4 -32.2 Q6.6 -29.6 6.4 -27.2 Z" fill="' + RED + '"/>' +
      '<path d="M-7 -28.4 Q0 -31.4 7 -28.4 Q7.6 -26 6.6 -25.4 Q0 -28.2 -6.6 -25.4 Q-7.6 -26 -7 -28.4 Z" fill="' + CREAM + '"/>' +
      '<circle cx="10.6" cy="-29.6" r="2" fill="' + CREAM + '"/>' +
      '</g></g>';
  }

  // A reindeer in harness, facing right, about 22 tall.
  function reindeer(x, y, s, delay) {
    return '<g transform="translate(' + x + ' ' + y + ') scale(' + (s || 1) + ')">' +
      '<g class="np-bob" style="animation-delay:' + (delay || 0) + 's">' +
      '<rect x="-7" y="-6" width="2" height="6" rx="0.8" fill="#9a7052"/><rect x="-3.6" y="-6" width="2" height="6" rx="0.8" fill="#a67a5a"/>' +
      '<rect x="3" y="-6" width="2" height="6" rx="0.8" fill="#9a7052"/><rect x="6.2" y="-6" width="2" height="6" rx="0.8" fill="#a67a5a"/>' +
      '<rect x="-7.1" y="-1.2" width="2.2" height="1.2" rx="0.4" fill="' + INK + '"/><rect x="-3.7" y="-1.2" width="2.2" height="1.2" rx="0.4" fill="' + INK + '"/>' +
      '<rect x="2.9" y="-1.2" width="2.2" height="1.2" rx="0.4" fill="' + INK + '"/><rect x="6.1" y="-1.2" width="2.2" height="1.2" rx="0.4" fill="' + INK + '"/>' +
      '<ellipse cx="0.4" cy="-9" rx="9.2" ry="5.4" fill="#b88a66"/>' +
      '<ellipse cx="0" cy="-7" rx="6" ry="2.6" fill="#e9d2b8" opacity="0.6"/>' +
      '<circle cx="-8.8" cy="-10.6" r="1.5" fill="' + CREAM + '"/>' +
      '<path d="M-4.6 -14 Q0.4 -15.4 5 -14 L5 -9.4 Q0.4 -8.2 -4.6 -9.4 Z" fill="' + RED + '"/>' +
      '<path d="M-4.6 -9.9 Q0.4 -8.7 5 -9.9" fill="none" stroke="' + GOLD + '" stroke-width="0.7"/>' +
      '<path d="M6.4 -11 Q8.4 -16 10.6 -18" fill="none" stroke="#b88a66" stroke-width="5" stroke-linecap="round"/>' +
      '<path d="M7.2 -13.8 Q9.2 -12 11 -13.6" fill="none" stroke="' + RED + '" stroke-width="1.5" stroke-linecap="round"/>' +
      '<circle cx="9.4" cy="-12" r="1" fill="' + GOLD + '"/>' +
      reindeerHead() +
      '</g></g>';
  }

  // The head and antlers alone, in the reindeer's own units (it sits
  // around (11, -21)). nose: markup for a different nose.
  function reindeerHead(nose) {
    return (
      // antlers
      '<g fill="none" stroke="#8a6a50" stroke-width="0.9" stroke-linecap="round">' +
      '<path d="M9.8 -23 Q8.2 -27 9.6 -30 M9 -26.4 L6.6 -28 M9.3 -28.2 L11.4 -29.8"/>' +
      '<path d="M12.6 -23 Q13.6 -26.6 12.6 -29.6 M13.2 -26 L15.6 -27.2 M12.9 -28 L11 -29"/></g>' +
      '<path d="M7.6 -21.4 L5.2 -23.4 L8.4 -23.2 Z" fill="#a67a5a"/>' +
      '<ellipse cx="11.4" cy="-20" rx="4.8" ry="4.2" fill="#c0926e"/>' +
      '<ellipse cx="14.6" cy="-18.6" rx="3" ry="2.5" fill="#e9d2b8"/>' +
      (nose || '<circle cx="16.6" cy="-19.2" r="1.05" fill="' + INK + '"/>') +
      '<circle cx="11.6" cy="-21" r="0.75" fill="' + INK + '"/>' +
      '<ellipse cx="11" cy="-18.6" rx="1" ry="0.6" fill="#f2a59c" opacity="0.7"/>' +
      '<path d="M14 -17.4 Q15 -16.8 15.9 -17.4" fill="none" stroke="' + INK + '" stroke-width="0.36" stroke-linecap="round"/>');
  }

  function snowman(x, y, s) {
    return '<g transform="translate(' + x + ' ' + y + ') scale(' + (s || 1) + ')">' +
      '<path d="M-7 -11 L-13 -15 M-11.4 -14 L-12.4 -17" fill="none" stroke="#8a6a50" stroke-width="0.8" stroke-linecap="round"/>' +
      '<path d="M7 -11 L13 -16 M11.4 -14.6 L13.6 -13.6" fill="none" stroke="#8a6a50" stroke-width="0.8" stroke-linecap="round"/>' +
      '<ellipse cx="0" cy="0.4" rx="9" ry="1.8" fill="' + SNOW_DEEP + '" opacity="0.7"/>' +
      '<circle cx="0" cy="-6.6" r="7.6" fill="#ffffff" stroke="' + SNOW_DEEP + '" stroke-width="0.5"/>' +
      '<circle cx="0" cy="-17" r="5.4" fill="#ffffff" stroke="' + SNOW_DEEP + '" stroke-width="0.5"/>' +
      '<path d="M-5 -13.2 Q0 -11 5 -13.2 L5 -11.2 Q0 -9 -5 -11.2 Z" fill="' + GREEN + '"/>' +
      '<path d="M2.8 -11.8 L4.4 -6 L6.6 -6.6 L5 -12.2 Z" fill="' + GREEN + '"/>' +
      '<circle cx="-1.8" cy="-18" r="0.7" fill="' + INK + '"/><circle cx="1.8" cy="-18" r="0.7" fill="' + INK + '"/>' +
      '<path d="M0 -16.8 L4.2 -16 L0 -15.4 Z" fill="#e8a060"/>' +
      '<path d="M-2 -14.8 Q0 -13.6 2 -14.8" fill="none" stroke="' + INK + '" stroke-width="0.4" stroke-linecap="round" stroke-dasharray="0.1 0.9"/>' +
      '<circle cx="0" cy="-8.6" r="0.7" fill="' + INK + '"/><circle cx="0" cy="-5.2" r="0.7" fill="' + INK + '"/>' +
      '<path d="M-5.2 -20.6 Q-3.6 -28 2.4 -28.4 Q7 -28.4 8.6 -23.4 Q6.2 -25.2 4.6 -24.6 Q5.4 -22.6 5.2 -20.6 Z" fill="' + RED + '"/>' +
      '<path d="M-5.8 -21.6 Q0 -24 5.8 -21.6 Q6.2 -19.6 5.4 -19.2 Q0 -21.4 -5.4 -19.2 Q-6.2 -19.6 -5.8 -21.6 Z" fill="' + CREAM + '"/>' +
      '<circle cx="8.8" cy="-22.6" r="1.6" fill="' + CREAM + '"/>' +
      '</g>';
  }

  /* ---------- buildings ---------- */

  function win(x, y, w, h, delay) {
    return '<rect x="' + (x - 1) + '" y="' + (y - 1) + '" width="' + (w + 2) + '" height="' + (h + 2) + '" rx="1.6" fill="' + CREAM + '"/>' +
      '<rect class="np-glow" style="animation-delay:' + (delay || 0) + 's" x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="1" fill="#ffe3a0"/>' +
      '<path d="M' + (x + w / 2) + ' ' + y + ' V' + (y + h) + ' M' + x + ' ' + (y + h / 2) + ' H' + (x + w) + '" stroke="' + CREAM + '" stroke-width="0.9"/>' +
      '<path d="M' + (x - 2) + ' ' + (y + h + 0.6) + ' Q' + (x + w / 2) + ' ' + (y + h - 1.6) + ' ' + (x + w + 2) + ' ' + (y + h + 0.6) +
        ' Q' + (x + w + 2.4) + ' ' + (y + h + 2.6) + ' ' + (x + w) + ' ' + (y + h + 2.4) + ' H' + x + ' Q' + (x - 2.4) + ' ' + (y + h + 2.6) + ' ' + (x - 2) + ' ' + (y + h + 0.6) + ' Z" fill="#ffffff"/>';
  }

  function eaveLights(x0, y0, x1, y1, n, phase) {
    var out = '';
    for (var i = 0; i < n; i++) {
      var t = (i + 0.5) / n;
      out += '<circle class="xmas-bulb" style="animation-delay:' + (-((i + phase) * 0.6) % 3.7).toFixed(1) + 's" cx="' +
        (x0 + (x1 - x0) * t).toFixed(1) + '" cy="' + (y0 + (y1 - y0) * t + 1.6).toFixed(1) + '" r="1.25" fill="' + BULBS[(i + phase) % 4] + '"/>';
    }
    return out;
  }

  /* Doors the walking elves use. The doorway (frame and the warm light
     inside) is part of the still building; the door itself swings on
     its left hinge and is drawn on the moving layer. Both are in the
     building's own units, the doorstep at (0, 0). */
  var DOOR_R = 11;
  var DOOR_OPEN = 'scaleX(0.14)';

  function arch(r) {
    return 'M' + (-r) + ' 0 V-18 A' + r + ' ' + r + ' 0 0 1 ' + r + ' -18 V0 Z';
  }

  function doorway() {
    return '<path d="' + arch(DOOR_R + 2) + '" fill="' + CREAM + '"/>' +
      '<path d="' + arch(DOOR_R) + '" fill="#f6c87c"/>' +
      '<path d="M' + (-DOOR_R) + ' 0 H' + DOOR_R + ' V-5 Q0 -8 ' + (-DOOR_R) + ' -5 Z" fill="#e8ac62" opacity="0.6"/>';
  }

  // decor: whatever hangs on the door (a wreath, a brace...)
  function door(color, decor, delay) {
    return '<g class="np-door" style="animation-delay:' + (delay || 0) + 's"><path d="' + arch(DOOR_R) + '" fill="' + color + '"/>' +
      '<path d="' + arch(DOOR_R) + '" fill="none" stroke="#000000" stroke-opacity="0.15" stroke-width="0.7"/>' +
      '<circle cx="7.4" cy="-10" r="0.95" fill="' + GOLD + '"/>' + (decor || '') + '</g>';
  }

  var WREATH = '<circle cx="0" cy="-19.6" r="4.6" fill="none" stroke="' + GREEN_DEEP + '" stroke-width="2.6"/>' +
    '<circle cx="0" cy="-19.6" r="4.6" fill="none" stroke="' + GREEN + '" stroke-width="1.4" stroke-dasharray="1.4 1.4"/>' +
    '<path d="M0 -15.2 L-2.4 -13 L0 -14 L2.4 -13 Z" fill="' + RED + '"/><circle cx="0" cy="-15" r="0.9" fill="' + RED_DEEP + '"/>';

  var BARN_BRACE = '<path d="M-9 -2 H9 M-9 -2 L9 -20 M-9 -20 H9" fill="none" stroke="' + CREAM + '" stroke-width="1.4" stroke-linecap="round"/>';

  // Santa's workshop: a snug lodge, windows aglow, smoke from the chimney.
  function workshop(x, y) {
    var planks = '';
    for (var px = -40; px <= 40; px += 10) {
      planks += '<path d="M' + px + ' -40 V0" stroke="' + WOOD_DEEP + '" stroke-width="0.5" opacity="0.45"/>';
    }
    return '<g transform="translate(' + x + ' ' + y + ')">' +
      // chimney and its smoke
      '<circle class="np-smoke" cx="31" cy="-74" r="3.2" fill="#ffffff" opacity="0.5"/>' +
      '<circle class="np-smoke" style="animation-delay:-1.6s" cx="32" cy="-74" r="2.6" fill="#ffffff" opacity="0.5"/>' +
      '<circle class="np-smoke" style="animation-delay:-3.2s" cx="30" cy="-74" r="3.6" fill="#ffffff" opacity="0.5"/>' +
      '<rect x="25" y="-72" width="12" height="24" fill="#b9705f"/>' +
      '<path d="M25 -64 H37 M25 -57 H37 M31 -72 V-64 M28 -64 V-57 M34 -64 V-57" stroke="#a05c4d" stroke-width="0.5"/>' +
      '<path d="M22.6 -72 Q22.6 -76.4 27 -76 Q31 -78 35 -76 Q39.4 -76.4 39.4 -72 Q39.4 -69.6 37 -70 H25 Q22.6 -69.6 22.6 -72 Z" fill="#ffffff"/>' +
      // side wing
      '<rect x="-72" y="-24" width="28" height="24" fill="' + WOOD_DEEP + '"/>' +
      '<path d="M-76 -23 L-58 -37 L-42 -24 Z" fill="' + RED_DEEP + '"/>' +
      '<path d="M-78 -22.4 L-58 -39.6 L-40 -24.4 Q-41 -21 -44 -22.8 L-58 -34.4 L-72 -22.6 Q-76 -19.6 -78 -22.4 Z" fill="#ffffff"/>' +
      win(-64, -18, 11, 10, -1.2) +
      // main body
      '<rect x="-46" y="-40" width="92" height="40" fill="' + WOOD + '"/>' + planks +
      '<rect x="-46" y="-5" width="92" height="5" fill="' + WOOD_DEEP + '" opacity="0.55"/>' +
      // roof with a deep blanket of snow
      '<path d="M-56 -39 L0 -76 L56 -39 Z" fill="#b5564f"/>' +
      '<path d="M-46 -39.4 L0 -69 L46 -39.4 Z" fill="#e2b79a"/>' +
      '<path d="M-60 -38 L0 -80 L60 -38 Q59 -33.4 54.6 -35.6 Q50.6 -38 48 -41 L0 -72.6 L-48 -41 Q-50.6 -38 -54.6 -35.6 Q-59 -33.4 -60 -38 Z" fill="#ffffff"/>' +
      '<path d="M-48 -41 Q-44 -37 -40 -43.4 M48 -41 Q44 -37 40 -43.4" fill="none" stroke="#ffffff" stroke-width="2.6" stroke-linecap="round"/>' +
      eaveLights(-48, -40.6, 0, -72.2, 7, 0) + eaveLights(0, -72.2, 48, -40.6, 7, 2) +
      // gable window
      '<circle cx="0" cy="-54" r="6.4" fill="' + CREAM + '"/><circle class="np-glow" cx="0" cy="-54" r="5.2" fill="#ffe3a0"/>' +
      '<path d="M0 -59.2 V-48.8 M-5.2 -54 H5.2" stroke="' + CREAM + '" stroke-width="0.9"/>' +
      // the sign
      '<rect x="-31" y="-41.6" width="62" height="9.6" rx="2.4" fill="' + CREAM + '"/>' +
      '<rect x="-31" y="-41.6" width="62" height="9.6" rx="2.4" fill="none" stroke="' + RED + '" stroke-width="0.8"/>' +
      '<text x="0" y="-34.7" text-anchor="middle" font-size="5.2" font-weight="700" fill="' + RED_DEEP + '" textLength="54" lengthAdjust="spacingAndGlyphs">SANTA\'S WORKSHOP</text>' +
      // windows
      win(-37, -26, 14, 14, 0) + win(23, -26, 14, 14, -2.1) +
      // the doorway; its door is drawn with the walking elves (villageLife)
      doorway() +
      // snow piled at the foot of the walls
      '<path d="M-78 0 Q-70 -5 -60 -2 Q-52 -6 -44 -2.4 Q-36 -5.6 -26 -2 Q-18 -4 -14 0 Z" fill="#ffffff"/>' +
      '<path d="M14 0 Q20 -4.4 28 -2 Q38 -6 46 -2.4 Q52 -4 56 0 Z" fill="#ffffff"/>' +
      candyCane(-20, 0, 1.2) + '<g transform="translate(20 0) scale(-1 1)">' + candyCane(0, 0, 1.2) + '</g>' +
      '</g>';
  }

  // A little elf cottage under a round snowy roof.
  function cottage(x, y, s, roof, delay) {
    return '<g transform="translate(' + x + ' ' + y + ') scale(' + s + ')">' +
      '<rect x="6" y="-27" width="4" height="8" fill="#b9705f"/><rect x="5" y="-28.4" width="6" height="2.4" rx="1.2" fill="#ffffff"/>' +
      '<rect x="-11" y="-14" width="22" height="14" rx="1.6" fill="#ead9c4"/>' +
      '<path d="M-15 -13 Q-13 -26 0 -27 Q13 -26 15 -13 Z" fill="' + roof + '"/>' +
      '<path d="M-16.4 -12.4 Q-14 -28.4 0 -29.6 Q14 -28.4 16.4 -12.4 Q15 -10 12.4 -12.4 Q9 -15.4 6 -12.6 Q3 -10 0 -12.8 Q-3 -15.4 -6 -12.6 Q-9 -10 -12.4 -12.4 Q-15 -10 -16.4 -12.4 Z M-11 -15 Q-9 -22.4 0 -23.4 Q9 -22.4 11 -15 Q0 -18.6 -11 -15 Z" fill="#ffffff" fill-rule="evenodd"/>' +
      '<path d="M-3.4 0 V-6 A3.4 3.4 0 0 1 3.4 -6 V0 Z" fill="' + WOOD_DEEP + '"/><circle cx="1.6" cy="-4" r="0.5" fill="' + GOLD + '"/>' +
      '<circle cx="-7" cy="-7.6" r="2.7" fill="' + CREAM + '"/><circle class="np-glow" style="animation-delay:' + delay + 's" cx="-7" cy="-7.6" r="2" fill="#ffe3a0"/>' +
      '<circle cx="7" cy="-7.6" r="2.7" fill="' + CREAM + '"/><circle class="np-glow" style="animation-delay:' + (delay - 1) + 's" cx="7" cy="-7.6" r="2" fill="#ffe3a0"/>' +
      '</g>';
  }

  // A plaque with a line or two of small lettering, centred on (0, y).
  function plaque(y, w, lines, size) {
    var h = lines.length * size * 1.25 + 2.6, out = '';
    for (var i = 0; i < lines.length; i++) {
      out += '<text x="0" y="' + (y + 1.3 + size * (1.25 * i + 0.95)).toFixed(2) + '" text-anchor="middle" font-size="' + size +
        '" font-weight="700" fill="' + RED_DEEP + '" textLength="' + Math.min(w - 4, lines[i].length * size * 0.62).toFixed(1) +
        '" lengthAdjust="spacingAndGlyphs">' + lines[i] + '</text>';
    }
    return '<rect x="' + (-w / 2) + '" y="' + y + '" width="' + w + '" height="' + h.toFixed(2) + '" rx="1.8" fill="' + CREAM + '"/>' +
      '<rect x="' + (-w / 2) + '" y="' + y + '" width="' + w + '" height="' + h.toFixed(2) + '" rx="1.8" fill="none" stroke="' + RED + '" stroke-width="0.7"/>' + out;
  }

  // A stall's top half-door, open, with a reindeer looking out.
  function stall(x, nose, flip) {
    return '<g transform="translate(' + x + ' 0)">' +
      '<rect x="-7" y="-25" width="14" height="11" rx="1" fill="#5b4448"/>' +
      '<g transform="translate(' + (flip ? 7.4 : -7.4) + ' -4) scale(' + (flip ? -0.7 : 0.7) + ' 0.7)">' + reindeerHead(nose) + '</g>' +
      '<rect x="-7.6" y="-14" width="15.2" height="14" fill="' + WOOD_DEEP + '"/>' +
      '<path d="M-7.6 -14 L7.6 0 M7.6 -14 L-7.6 0" stroke="' + CREAM + '" stroke-width="1.1"/>' +
      '<rect x="-7.6" y="-14" width="15.2" height="14" fill="none" stroke="' + CREAM + '" stroke-width="1.1"/>' +
      '</g>';
  }

  /* On the far side of the loop from the workshop: the Reindeer Stables,
     with the Sleigh Mechanic's garage built on. The walking elves come
     and go through the stable door at (0, 0). */
  function stables(x, y) {
    var GLOW_NOSE = '<circle class="np-nose" cx="16.6" cy="-19.2" r="1.4" fill="#e0453a"/>';
    return '<g transform="translate(' + x + ' ' + y + ')">' +
      // a hay bale out front
      '<rect x="-52" y="-7" width="13" height="7" rx="1.4" fill="' + GOLD + '"/>' +
      '<path d="M-52 -4.6 H-39 M-49 -7 V0 M-42 -7 V0" stroke="' + GOLD_DEEP + '" stroke-width="0.6"/>' +
      // the garage, behind the barn's right wall
      '<rect x="34" y="-36" width="58" height="36" fill="' + WOOD + '"/>' +
      '<path d="M32 -40 L96 -35 L96 -32 L32 -37 Z" fill="#b5564f"/>' +
      '<path d="M30 -40.6 Q62 -42.4 98 -35.6 Q99 -32.4 95 -33.6 Q62 -38.6 32 -37.4 Q29 -38 30 -40.6 Z" fill="#ffffff"/>' +
      '<rect x="41" y="-24" width="46" height="24" rx="1" fill="#4f4459"/>' +
      '<path d="M41 -21 H87" stroke="#6a5c74" stroke-width="2"/>' +
      // a wrench and a spare bell on the back wall
      '<path d="M76 -18 L82 -12" stroke="#8d97a6" stroke-width="1.2" stroke-linecap="round"/><circle cx="82.6" cy="-11.4" r="1.4" fill="none" stroke="#8d97a6" stroke-width="0.9"/>' +
      '<path d="M46 -12 Q46 -17 49 -17 Q52 -17 52 -12 Z" fill="' + GOLD + '"/>' +
      // a sleigh up on blocks, and the mechanic's legs sticking out from under it
      '<rect x="54" y="-4.2" width="4" height="4.2" fill="' + WOOD_DEEP + '"/><rect x="73" y="-4.2" width="4" height="4.2" fill="' + WOOD_DEEP + '"/>' +
      '<g transform="translate(66 -3.4) scale(0.62)">' + sleigh(0, 0) + '</g>' +
      '<rect x="70" y="-4.4" width="14" height="2" fill="' + CREAM + '"/><rect x="70" y="-1.8" width="14" height="2" fill="' + CREAM + '"/>' +
      '<path d="M74 -4.4 V0.2 M78 -4.4 V0.2 M82 -4.4 V0.2" stroke="' + RED + '" stroke-width="1.1"/>' +
      '<path d="M84 -4.6 Q86.4 -7.4 87.4 -5 Q87 -3.6 84 -2.4 Z M84 -2 Q86.4 -4.8 87.4 -2.4 Q87 -1 84 0.2 Z" fill="' + GREEN_DEEP + '"/>' +
      '<g transform="translate(64 -30)">' + plaque(-4, 44, ['SLEIGH MECHANIC'], 4.2) + '</g>' +
      // the barn
      '<rect x="-36" y="-42" width="72" height="42" fill="#c96a5e"/>' +
      '<path d="M-36 -42 V0 M36 -42 V0" stroke="' + CREAM + '" stroke-width="1.6"/>' +
      '<path d="M-41 -41 L-30 -58 L0 -70 L30 -58 L41 -41 Z" fill="#8a5a4a"/>' +
      '<path d="M-34 -42 L-25 -56 L0 -65.6 L25 -56 L34 -42 Z" fill="#d97c6c"/>' +
      '<path d="M-44 -40 L-31.4 -60.4 L0 -73.4 L31.4 -60.4 L44 -40 Q43 -36.6 40 -38.6 L29.4 -56.6 L0 -68.4 L-29.4 -56.6 L-40 -38.6 Q-43 -36.6 -44 -40 Z" fill="#ffffff"/>' +
      eaveLights(-30, -57.4, 0, -69.4, 5, 1) + eaveLights(0, -69.4, 30, -57.4, 5, 3) +
      plaque(-56, 52, ['REINDEER STABLES'], 5.2) +
      plaque(-40.6, 30, ['NO FLYING INDOORS'], 3) +
      stall(-25, '', true) + stall(25, GLOW_NOSE) +
      doorway() +
      // the garage's safety record, on a post by the road
      '<g transform="translate(104 0)"><rect x="-0.9" y="-14" width="1.8" height="14" fill="' + WOOD_DEEP + '"/>' +
        plaque(-30, 26, ['DAYS SINCE LAST', 'CHIMNEY MISHAP'], 2.8) +
        '<rect x="-5" y="-20.6" width="10" height="7.6" rx="1.4" fill="' + CREAM + '" stroke="' + RED + '" stroke-width="0.7"/>' +
        '<text x="0" y="-14.4" text-anchor="middle" font-size="6.4" font-weight="700" fill="' + RED + '">0</text></g>' +
      // snow at the foot of the walls
      '<path d="M-56 0 Q-48 -4 -40 -1.6 Q-34 -4.4 -14 0 Z M14 0 Q24 -3.6 34 -1.6 Q38 -3 41 0 Z M89 0 Q95 -4 100 -1.4 Q110 -3.6 116 0 Z" fill="#ffffff"/>' +
      '</g>';
  }

  function sleigh(x, y) {
    return '<g transform="translate(' + x + ' ' + y + ')">' +
      // runners
      '<path d="M-17 -1 H13 Q20 -1 20 -8" fill="none" stroke="' + GOLD_DEEP + '" stroke-width="1.5" stroke-linecap="round"/>' +
      '<path d="M-10 -1 V-5 M6 -1 V-5" stroke="' + GOLD_DEEP + '" stroke-width="1.3"/>' +
      // the sack of toys
      '<path d="M-14 -13 Q-18 -27 -8 -29 Q2 -30 2 -19 L2 -11 Z" fill="#c9a985"/>' +
      '<path d="M-10 -29 Q-8 -32 -5 -29.4" fill="none" stroke="#a8734f" stroke-width="1.1" stroke-linecap="round"/>' +
      present(-12, -27.6, 5, 4.4, '#8ab4dc', GOLD) + present(-4.4, -29, 4.6, 4, GREEN, RED) +
      '<circle cx="-8.2" cy="-33.4" r="1.9" fill="#d9a0a0"/><circle cx="-9.6" cy="-35" r="0.8" fill="#d9a0a0"/><circle cx="-6.8" cy="-35" r="0.8" fill="#d9a0a0"/>' +
      // the body
      '<path d="M-19 -15 Q-21 -22 -15 -23 L-13 -12 H6 Q10 -12 11 -19 Q11.6 -25 17 -24.4 Q14 -16 13 -9 Q12 -5 7 -5 H-13 Q-18 -5 -19 -15 Z" fill="' + RED + '"/>' +
      '<path d="M-17 -8.6 Q-13 -6.6 -9 -6.6 H7 Q11 -6.6 12 -10" fill="none" stroke="' + GOLD + '" stroke-width="1"/>' +
      '<path d="M11 -19 Q11.6 -25 17 -24.4 Q18.6 -27 16 -27.4 Q9 -28 9 -20 Z" fill="' + GOLD + '"/>' +
      '</g>';
  }

  function poleSign(x, y) {
    return '<g transform="translate(' + x + ' ' + y + ')">' +
      '<rect x="-2" y="-34" width="4" height="34" rx="1" fill="#ffffff"/>' +
      '<path d="M-2 -4 L2 -8 M-2 -10 L2 -14 M-2 -16 L2 -20 M-2 -22 L2 -26 M-2 -28 L2 -32" stroke="' + RED + '" stroke-width="2.4"/>' +
      '<rect x="-2" y="-34" width="4" height="34" rx="1" fill="none" stroke="' + SNOW_DEEP + '" stroke-width="0.3"/>' +
      '<circle cx="0" cy="-37" r="3.4" fill="' + GOLD + '"/><circle cx="-1" cy="-38" r="1" fill="#ffffff" opacity="0.6"/>' +
      '<g transform="rotate(-4 0 -24)"><rect x="-17" y="-29" width="34" height="10" rx="2.4" fill="' + CREAM + '"/>' +
      '<rect x="-17" y="-29" width="34" height="10" rx="2.4" fill="none" stroke="' + RED + '" stroke-width="0.8"/>' +
      '<text x="0" y="-22" text-anchor="middle" font-size="5.2" font-weight="700" fill="' + RED_DEEP + '" textLength="28" lengthAdjust="spacingAndGlyphs">NORTH POLE</text>' +
      '<path d="M-17.6 -28.6 Q-14 -31.6 -9 -30 Q-3 -32.4 3 -30 Q10 -32 17.6 -28.6 Q16 -26.6 13 -28 Q8 -29.6 3 -27.8 Q-3 -29.6 -9 -27.8 Q-14 -26.4 -17.6 -28.6 Z" fill="#ffffff"/></g>' +
      '<ellipse cx="0" cy="0" rx="8" ry="2.2" fill="#ffffff"/>' +
      '</g>';
  }

  /* ---------- the layers ---------- */

  // Far sky: stars, a soft moon, and the aurora.
  function sky(w) {
    var r = rnd(7), out = '';
    out += '<defs>' +
      '<linearGradient id="npA1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9be3c0" stop-opacity="0"/><stop offset="0.45" stop-color="#9be3c0" stop-opacity="0.5"/><stop offset="1" stop-color="#8fd0e6" stop-opacity="0"/></linearGradient>' +
      '<linearGradient id="npA2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c9a6e6" stop-opacity="0"/><stop offset="0.5" stop-color="#c9a6e6" stop-opacity="0.36"/><stop offset="1" stop-color="#9be3c0" stop-opacity="0"/></linearGradient>' +
      '<radialGradient id="npMoon"><stop offset="0" stop-color="#fff8dc" stop-opacity="0.55"/><stop offset="1" stop-color="#fff8dc" stop-opacity="0"/></radialGradient>' +
      '</defs>';
    // aurora ribbons: each thins away to nothing at the tile's edges, so
    // no see-through edge ever lands on the seam between two tiles
    out += '<path class="np-aurora" d="M0 62 C' + (w * 0.2) + ' 22 ' + (w * 0.34) + ' 60 ' + (w * 0.5) + ' 40 C' + (w * 0.68) + ' 18 ' + (w * 0.84) + ' 62 ' + w + ' 62 C' +
      (w * 0.84) + ' 94 ' + (w * 0.68) + ' 52 ' + (w * 0.5) + ' 72 C' + (w * 0.34) + ' 92 ' + (w * 0.2) + ' 54 0 62 Z" fill="url(#npA1)"/>';
    out += '<path class="np-aurora" style="animation-delay:-7s" d="M0 44 C' + (w * 0.16) + ' 44 ' + (w * 0.3) + ' 12 ' + (w * 0.5) + ' 28 C' + (w * 0.7) + ' 44 ' + (w * 0.86) + ' 14 ' + w + ' 44 C' +
      (w * 0.86) + ' 44 ' + (w * 0.7) + ' 72 ' + (w * 0.5) + ' 56 C' + (w * 0.3) + ' 42 ' + (w * 0.16) + ' 72 0 44 Z" fill="url(#npA2)"/>';
    for (var i = 0; i < 90; i++) {
      var sx = r() * w, sy = TOP + r() * (96 - TOP), sr = 0.25 + r() * 0.5;
      var tw = r() < 0.4;
      out += '<circle ' + (tw ? 'class="np-star" style="animation-delay:' + (-r() * 5).toFixed(1) + 's" ' : '') +
        'cx="' + sx.toFixed(1) + '" cy="' + sy.toFixed(1) + '" r="' + sr.toFixed(2) + '" fill="#ffffff" opacity="' + (0.5 + r() * 0.5).toFixed(2) + '"/>';
    }
    out += '<circle cx="' + (w * 0.72) + '" cy="46" r="22" fill="url(#npMoon)"/>' +
      '<circle cx="' + (w * 0.72) + '" cy="46" r="7.4" fill="#fff6d8"/>' +
      '<circle cx="' + (w * 0.72 - 2.2) + '" cy="44" r="1.5" fill="#f1e3b4" opacity="0.7"/><circle cx="' + (w * 0.72 + 2.4) + '" cy="48.6" r="1.1" fill="#f1e3b4" opacity="0.7"/>';
    return wrap(w, out);
  }

  // Far mountains, pale in the night air.
  function mountains(w) {
    var out = '', h = BOT;
    var back = 'M0 104 L0 84 L' + (w * 0.1) + ' 66 L' + (w * 0.2) + ' 82 L' + (w * 0.33) + ' 58 L' + (w * 0.46) + ' 80 L' + (w * 0.58) + ' 62 L' +
      (w * 0.7) + ' 84 L' + (w * 0.84) + ' 64 L' + (w * 0.94) + ' 80 L' + w + ' 84 L' + w + ' 104 Z';
    out += '<path d="' + back + '" fill="#6f87ad"/>';
    // snowy caps
    [[0.1, 66], [0.33, 58], [0.58, 62], [0.84, 64]].forEach(function (p) {
      var px = w * p[0], py = p[1];
      out += '<path d="M' + px + ' ' + py + ' L' + (px + 5.2) + ' ' + (py + 9) + ' Q' + (px + 2.6) + ' ' + (py + 7) + ' ' + px + ' ' + (py + 9.6) +
        ' Q' + (px - 2.6) + ' ' + (py + 7) + ' ' + (px - 5.2) + ' ' + (py + 9) + ' Z" fill="#e6eef8"/>';
    });
    out += '<path d="M0 104 L0 94 Q' + (w * 0.12) + ' 80 ' + (w * 0.26) + ' 92 Q' + (w * 0.4) + ' 100 ' + (w * 0.52) + ' 88 Q' + (w * 0.66) + ' 78 ' +
      (w * 0.8) + ' 92 Q' + (w * 0.92) + ' 100 ' + w + ' 94 L' + w + ' 104 Z" fill="#93a8c9"/>';
    out += '<rect x="0" y="103" width="' + w + '" height="' + (h - 103) + '" fill="#93a8c9"/>';
    return wrap(w, out);
  }

  // A snowy rise with a scatter of small dark pines.
  function treeline(w) {
    var r = rnd(21), out = '', h = BOT;
    out += '<path d="M0 ' + h + ' V96 Q' + (w * 0.14) + ' 88 ' + (w * 0.3) + ' 94 Q' + (w * 0.46) + ' 100 ' + (w * 0.62) + ' 92 Q' + (w * 0.8) + ' 86 ' + w + ' 96 V' + h + ' Z" fill="#c9d7ea"/>';
    for (var i = 0; i < 16; i++) {
      var x = (i + 0.2 + r() * 0.6) * w / 16;
      out += pine(x.toFixed(1), (95 + r() * 3).toFixed(1), (0.42 + r() * 0.3).toFixed(2), false);
    }
    return wrap(w, out);
  }

  /* The village: a long street that meets itself at the edges.
     The workshop stands at x = VILLAGE.home, the stables at
     VILLAGE.stables, on the far side of the loop. */
  var VILLAGE = { width: 880, home: 118, stables: 640, ground: 99.4 };

  function village(w) {
    var out = '', h = BOT;
    // the ground everybody stands on
    out += '<path d="M0 ' + h + ' V99 Q60 96.4 120 98.4 Q200 101 290 98 Q380 95.6 470 98.6 Q560 101 650 99.4 Q760 97.6 ' + w + ' 99 V' + h + ' Z" fill="' + SNOW + '"/>';
    out += '<path d="M0 ' + h + ' V112 Q110 106 240 111 Q380 116 500 109 Q590 105 680 110 Q780 114 ' + w + ' 112 V' + h + ' Z" fill="' + SNOW_SHADE + '" opacity="0.55"/>';
    // a trodden path from the workshop door
    out += '<path d="M106 100 Q112 110 100 124 L140 124 Q128 110 130 100 Z" fill="' + SNOW_SHADE + '" opacity="0.7"/>';

    // pines behind the buildings
    out += pine(18, 99, 0.95, true) + pine(204, 99, 1.05, true) + pine(226, 99.4, 0.7, false) +
           pine(436, 99, 0.9, false) + pine(452, 99.6, 1.15, true) + pine(862, 99, 0.8, false);

    // Santa's workshop and its crew
    out += workshop(VILLAGE.home, VILLAGE.ground);
    out += santa(158, 103.4, 0.86);
    out += present(176, 104, 7, 6, '#8ab4dc', GOLD) + present(183.4, 104.4, 5.4, 4.6, RED, CREAM) + present(179.4, 98, 5, 4.4, GREEN, GOLD);
    // a workbench, with an elf hammering at a toy train
    out += '<rect x="60" y="94.6" width="17" height="1.8" rx="0.5" fill="' + WOOD + '"/><path d="M62 96.4 V104 M75 96.4 V104" stroke="' + WOOD_DEEP + '" stroke-width="1.3"/>' +
           '<rect x="65" y="91.2" width="6" height="3.4" rx="0.7" fill="' + RED + '"/><rect x="69.4" y="89.6" width="2.6" height="5" rx="0.6" fill="#8ab4dc"/>' +
           '<circle cx="66.4" cy="94.6" r="1" fill="' + INK + '"/><circle cx="70.4" cy="94.6" r="1" fill="' + INK + '"/>';
    out += elf(53, 104.4, { tunic: GREEN, hat: RED, pose: 'hammer', s: 0.95 });
    out += elf(92, 106.4, { tunic: RED, hat: GREEN, pose: 'carry', gift: GOLD, delay: -0.8 });
    out += elf(196, 107.4, { tunic: GREEN, hat: RED, pose: 'wave', delay: -1.4, flip: true });

    // the great tree, with presents beneath and an elf admiring it
    out += '<g transform="translate(292 101.4) scale(0.62)"><svg x="-50" y="-128" width="100" height="128" viewBox="0 0 100 128" overflow="visible">' +
           window.ToddlTheme.treeMarkup(true) + '</svg></g>';
    out += present(270, 103, 6.4, 5.4, RED, GOLD) + present(277.4, 103.6, 5, 4.2, '#8ab4dc', CREAM) +
           present(308, 103.2, 6, 5, GOLD, RED) + present(314.6, 103.8, 4.6, 4, GREEN, CREAM);
    out += elf(330, 106, { tunic: RED, hat: GREEN, pose: 'wave', delay: -0.4 });

    // the pole itself, and a snowman keeping it company
    out += poleSign(384, 101);
    out += snowman(410, 104.4, 0.9);

    // the sleigh, loaded and ready, two reindeer in harness
    out += sleigh(486, 103.6);
    out += '<path d="M506 95.6 Q516 93 528 93.6 M506 95.6 Q532 98.4 552 94.4" fill="none" stroke="' + WOOD_DEEP + '" stroke-width="0.6"/>';
    out += reindeer(526, 104, 0.92, -0.6) + reindeer(552, 104.6, 0.92, -1.5);
    out += elf(468, 106.6, { tunic: GREEN, hat: RED, pose: 'carry', gift: '#d9a0a0', delay: -1.9, flip: true });

    // the reindeer stables and the sleigh mechanic
    out += stables(VILLAGE.stables, VILLAGE.ground);

    // the elves' cottages
    out += cottage(810, 100.6, 0.95, RED_DEEP, -0.6) + cottage(842, 101.6, 0.74, GREEN_DEEP, -2.4);
    out += elf(826, 106.2, { tunic: RED, hat: GREEN, s: 0.82, delay: -1.1 });

    return wrap(w, out);
  }

  /* The village's moving layer, drawn over the still one: the two doors,
     and elves walking the loop. Each walker leaves the workshop with a
     present and walks the street to the stables; a different elf comes
     back out and carries on round the loop to the workshop. All of it is
     plain CSS keyframes, worked out here from the street's length so the
     doors swing open just as somebody comes through. */
  var WALK = {
    speed: 10,      // units a second
    step: 12,       // units to step down from a doorstep to the street
    drop: 8.4,      // ...and how far down the street is
    scale: 0.9,
    fade: 0.8,      // seconds to appear from / vanish into a doorway
    swing: 0.5,     // seconds a door takes to swing
    held: 1.1       // seconds a door stays open either side of an elf
  };
  // [leaving the workshop, leaving the stables], one pair per walker
  var WALKERS = [
    [{ tunic: GREEN, hat: RED, pose: 'carry', gift: '#8ab4dc' }, { tunic: RED, hat: GREEN }],
    [{ tunic: RED, hat: GOLD, pose: 'carry', gift: GREEN }, { tunic: GREEN, hat: GOLD, pose: 'wave' }],
    [{ tunic: GREEN, hat: GOLD, pose: 'carry', gift: RED }, { tunic: RED, hat: RED }],
    [{ tunic: RED, hat: GREEN, pose: 'carry', gift: GOLD }, { tunic: GREEN, hat: RED }]
  ];

  function keyframes(name, T, stops) {
    return '@keyframes ' + name + '{' + stops.map(function (st) {
      return (st[0] / T * 100).toFixed(3) + '%{' + st[1] + '}';
    }).join('') + '}';
  }

  function villageLife(w) {
    var W = WALK, n = WALKERS.length, d1 = VILLAGE.stables - VILLAGE.home;
    var t1 = d1 / W.speed, tStep = W.step / W.speed;
    // Each walker rests indoors for half the gap between walkers, so a
    // door sees an elf come or go every `rest` seconds, on the beat.
    var T = (w / W.speed) / (1 - 1 / n), rest = T / n / 2;
    var t2 = t1 + rest, t3 = T - rest;
    function at(x, down) { return 'transform:translate(' + x + 'px,' + (down ? W.drop : 0) + 'px)'; }
    function shown(a, b) {
      return [[0, 'opacity:0'], [a, 'opacity:0'], [a + W.fade, 'opacity:1'], [b - W.fade, 'opacity:1'], [b, 'opacity:0'], [T, 'opacity:0']];
    }
    function anim(cls, name, dur, ease) {
      return '.' + cls + '{animation:' + name + ' ' + dur.toFixed(3) + 's ' + ease + ' infinite}';
    }
    var open = 'transform:' + DOOR_OPEN, shut = 'transform:scaleX(1)';
    var css = keyframes('np-walk', T, [
        [0, at(0)], [tStep, at(W.step, 1)], [t1 - tStep, at(d1 - W.step, 1)], [t1, at(d1)],
        [t2, at(d1)], [t2 + tStep, at(d1 + W.step, 1)], [t3 - tStep, at(w - W.step, 1)], [t3, at(w)], [T, at(w)]
      ]) +
      keyframes('np-walk-out', T, shown(0, t1)) +
      keyframes('np-walk-back', T, shown(t2, t3)) +
      // a door's beat: open around an elf at 0 s, and again every `rest` seconds
      keyframes('np-door-swing', rest, [
        [0, open], [W.held, open], [W.held + W.swing, shut], [rest - W.held - W.swing, shut], [rest - W.held, open], [rest, open]
      ]) +
      anim('np-walk', 'np-walk', T, 'linear') + anim('np-walk-out', 'np-walk-out', T, 'linear') +
      anim('np-walk-back', 'np-walk-back', T, 'linear') + anim('np-door', 'np-door-swing', rest, 'ease-in-out');

    var walkers = WALKERS.map(function (pair, i) {
      var delay = 'animation-delay:' + (-i * T / n).toFixed(3) + 's';
      return '<g transform="translate(' + VILLAGE.home + ' ' + (VILLAGE.ground + 1.2) + ')"><g class="np-walk" style="' + delay + '">' +
        pair.map(function (o, k) {
          o.s = W.scale; o.step = true; o.delay = -i * 0.3;
          return '<g class="' + (k ? 'np-walk-back' : 'np-walk-out') + '" style="' + delay + '">' + elf(0, 0, o) + '</g>';
        }).join('') + '</g></g>';
    }).join('');
    return wrap(w, '<style>' + css + '</style>' +
      doorSpot('workshop', VILLAGE.home, door(RED, WREATH)) +
      // the stables door keeps the same beat, shifted to when elves get there
      doorSpot('stables', VILLAGE.stables, door(WOOD, BARN_BRACE, ((t1 % rest) - rest).toFixed(3))) +
      // walkers heading home cross the tile's right edge, so the street
      // is walked twice: again one tile to the left, to bring them round
      walkers + '<g transform="translate(' + (-w) + ' 0)">' + walkers + '</g>');
  }

  /* A door a child can tap (bubbles.js listens). Each one stands in a
     group named for it, with an unpainted box over the doorway to find
     it by, since the door itself narrows as it swings. A tapped door
     opens and an elf (doorElf) pops out to wave, drawn into that same
     group just in front of the door. The door sits in a bump group so
     a tap can squash it without touching its swing. */
  function doorSpot(name, x, doorMarkup) {
    return '<g data-door="' + name + '" transform="translate(' + x + ' ' + VILLAGE.ground + ')">' +
      '<rect class="np-door-hit" x="' + (-DOOR_R - 2) + '" y="' + (-DOOR_R - 20) + '" width="' + (DOOR_R * 2 + 4) +
        '" height="' + (DOOR_R + 20) + '" fill="none"/>' +
      '<g class="np-door-bump">' + doorMarkup + '</g></g>';
  }

  var DOOR_ELVES = [
    { tunic: GREEN, hat: RED }, { tunic: RED, hat: GREEN },
    { tunic: GREEN, hat: GOLD }, { tunic: RED, hat: GOLD }
  ];

  function doorElf(i) {
    var o = DOOR_ELVES[i % DOOR_ELVES.length];
    return elf(0, 1.2, { tunic: o.tunic, hat: o.hat, pose: 'wave', s: WALK.scale });
  }

  // Close drifts sliding by in front, with a candy cane or two.
  function drifts(w) {
    var out = '', h = BOT;
    out += '<path d="M0 ' + h + ' V126 Q' + (w * 0.1) + ' 118 ' + (w * 0.24) + ' 124 Q' + (w * 0.4) + ' 131 ' + (w * 0.56) + ' 122 Q' + (w * 0.72) + ' 115 ' +
      (w * 0.86) + ' 123 Q' + (w * 0.94) + ' 128 ' + w + ' 126 V' + h + ' Z" fill="#ffffff"/>';
    out += '<path d="M0 ' + h + ' V137 Q' + (w * 0.2) + ' 130 ' + (w * 0.42) + ' 136 Q' + (w * 0.64) + ' 141 ' + w + ' 137 V' + h + ' Z" fill="' + SNOW_SHADE + '" opacity="0.6"/>';
    out += candyCane(w * 0.18, 125.4, 1.5) + candyCane(w * 0.71, 119.6, 1.3) +
           present(w * 0.6, 123.6, 8, 7, RED, GOLD) + present(w * 0.9, 126, 7, 6, GREEN, CREAM);
    return wrap(w, out);
  }

  window.ToddlNorthPole = {
    sky: sky,
    mountains: mountains,
    treeline: treeline,
    village: village,
    villageLife: villageLife,
    doorElf: doorElf,
    DOOR_OPEN: DOOR_OPEN,
    drifts: drifts,
    VILLAGE: VILLAGE,
    SCALE: SCALE
  };
})();
