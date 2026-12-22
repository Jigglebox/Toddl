#!/usr/bin/env node
/* Builds the downloadable voice packs: packs/<code>/*.mp3 -> <out>/<code>.pack
   (layout described in www/js/packs.js). Run by the Pages deploy; the
   store apps never bundle packs.

     node tools/packs/build.js www/packs [source folder]
*/
'use strict';
var fs = require('fs');
var path = require('path');
var crypto = require('crypto');

var root = path.join(__dirname, '..', '..');
var src = path.resolve(process.argv[3] || path.join(root, 'packs'));   // optional: another source folder
var out = path.resolve(process.argv[2] || path.join(root, 'www', 'packs'));
fs.mkdirSync(out, { recursive: true });

fs.readdirSync(src).forEach(function (code) {
  var dir = path.join(src, code);
  if (!fs.statSync(dir).isDirectory()) return;
  var clips = {};
  var parts = [];
  var at = 0;
  fs.readdirSync(dir).filter(function (f) { return /\.mp3$/.test(f); }).sort().forEach(function (f) {
    var data = fs.readFileSync(path.join(dir, f));
    clips[f.slice(0, -4)] = [at, data.length];
    parts.push(data);
    at += data.length;
  });
  if (!parts.length) return;
  var body = Buffer.concat(parts);
  var v = crypto.createHash('sha1').update(body).digest('hex').slice(0, 10);
  var head = Buffer.from(JSON.stringify({ lang: code, v: v, clips: clips }), 'utf8');
  var len = Buffer.alloc(4);
  len.writeUInt32LE(head.length, 0);
  fs.writeFileSync(path.join(out, code + '.pack'), Buffer.concat([len, head, body]));
  console.log(code + ': ' + parts.length + ' clips, ' +
    ((4 + head.length + body.length) / 1048576).toFixed(2) + ' MB');
});
