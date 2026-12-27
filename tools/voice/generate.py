"""Regenerate Toddl's word clips with Chatterbox TTS (expressive, excited delivery).

Runs in CI (.github/workflows/voice-clips.yml) because the model weights come
from Hugging Face. For each word it renders several takes, checks each take
with Whisper, keeps the best one, then trims, normalizes and encodes it the
same way as the human clips (mono 48 kHz MP3, ~-20 LUFS).

  python tools/voice/generate.py --shard 0 --shards 4 --out build/voice

Other languages (--lang es) render the same lines for a downloadable voice
pack: the words, letter names and checker hints come from www/lang/<code>.js,
the voice is Chatterbox Multilingual cloned from a native-speaker reference
clip (so there is no English accent), and takes are checked with multilingual
Whisper. Clips land in packs/<code>/.

  python tools/voice/generate.py --lang es --out build/voice --only missing
"""
import argparse
import json
import os
import re
import statistics
import subprocess
import tempfile
import unicodedata
import urllib.request

LETTERS = {
    'a': 'A!', 'b': 'Bee!', 'c': 'See!', 'd': 'Dee!', 'e': 'Eee!', 'f': 'Eff!',
    'g': 'Gee!', 'h': 'Aitch!', 'i': 'Eye!', 'j': 'Jay!', 'k': 'Kay!', 'l': 'Ell!',
    'm': 'Em!', 'n': 'En!', 'o': 'Oh!', 'p': 'Pee!', 'q': 'Cue!', 'r': 'Are!',
    's': 'Ess!', 't': 'Tee!', 'u': 'You!', 'v': 'Vee!', 'w': 'Double you!',
    'x': 'Ex!', 'y': 'Why!', 'z': 'Zee!',
}
# What Whisper may write for a correct take, beyond the word itself.
ALSO_OK = {
    'a': ['ay', 'hey', 'eh', 'a', 'ae'], 'b': ['bee', 'be'], 'c': ['see', 'sea'],
    'd': ['dee'], 'e': ['eee', 'ee', 'e'], 'f': ['eff', 'ef'], 'g': ['gee', 'jee'],
    'h': ['aitch', 'h'], 'i': ['eye', 'i', 'aye'], 'j': ['jay'], 'k': ['kay', 'ok', 'okay'],
    'l': ['ell', 'el', 'l'], 'm': ['em', 'm'], 'n': ['en', 'n', 'and'], 'o': ['oh', 'o'],
    'p': ['pee', 'pea'], 'q': ['cue', 'queue', 'q'], 'r': ['are', 'r'],
    's': ['ess', 'yes', 's'], 't': ['tee', 'tea'], 'u': ['you', 'u'], 'v': ['vee'],
    'w': ['doubleyou', 'w'], 'x': ['ex', 'x'], 'y': ['why', 'y'], 'z': ['zee', 'z'],
    'one': ['1', 'won'], 'two': ['2', 'to', 'too'], 'three': ['3'], 'four': ['4', 'for'],
    'five': ['5'], 'pea': ['p', 'pee'], 'santa': ['santa'], 'present': ['present'],
    'christmas-tree': ['christmastree'], 'north-pole': ['northpole'], 'teddy-bear': ['teddybear'],
    'stocking': ['stalking'],  # same sound in most US accents
}
# Spellings to take turns with, just for the voice model, where the usual one
# misleads it: "Aitch" came out as "eye-tch" (the "ai" of "aisle").
SAY = {'h': ['H', 'Aych', 'Eightch']}
CARRIER = 'Wow!'  # a lone word makes the model ramble, so say "Wow! Dog!" and keep only "Dog!"
CARRIER_OK = {'wow', 'whoa', 'woah', 'wo', 'wah', 'ow'}


def gap(x, sr, end0, start1):
    """Sample index of the quietest 20 ms between the carrier and the word, if it is a real pause."""
    import numpy as np
    hop = int(sr * 0.01)
    lo, hi = int(max(end0 - 0.15, 0) * sr), int(min(start1 + 0.1, len(x) / sr) * sr)
    if hi - lo < 2 * hop:
        return None
    frames = [np.sqrt(np.mean(x[j:j + 2 * hop] ** 2) + 1e-12) for j in range(lo, hi - 2 * hop, hop)]
    k = int(np.argmin(frames))
    peak = np.max(np.abs(x)) + 1e-9
    if 20 * np.log10(frames[k] / peak) > -35:
        return None  # words run together; cutting would clip the target
    return lo + k * hop + hop


def tail(x, sr, last_start):
    """Sample index where the last word ends: the first real pause (150 ms) after it
    begins. The model sometimes adds a breath, a hum or a second try after the word,
    which the speech checker does not always write down; this cuts it off."""
    import numpy as np
    hop = int(sr * 0.01)
    peak = np.max(np.abs(x)) + 1e-9
    quiet, spoke = 0, 0
    for j in range(int(max(last_start - 0.05, 0) * sr), len(x) - 2 * hop, hop):
        level = 20 * np.log10(np.sqrt(np.mean(x[j:j + 2 * hop] ** 2) + 1e-12) / peak)
        spoke += level > -25
        # only a pause that follows real speech counts (the word's timing can be a little off)
        quiet = quiet + 1 if level < -35 and spoke >= 8 else 0
        if quiet >= 15:
            return j - 11 * hop  # keep 40 ms of the pause for the fade-out
    return len(x)


def tone(heard):
    end = heard.rstrip()[-1:]
    return {'!': 1, '?': -1}.get(end, 0)


SKIP = {'happy-birthday'}  # Nathen's own recording


def load_lang(repo, code):
    """The language file is `ToddlLang.add({...json...});`."""
    text = open(os.path.join(repo, 'www/lang', code + '.js'), encoding='utf-8').read()
    text = text[text.index('ToddlLang.add('):]
    return json.loads(text[text.index('{'):text.rindex('}') + 1])


def words(repo, lang=None):
    out = []
    for f in sorted(os.listdir(os.path.join(repo, 'www/audio/words'))):
        slug = f[:-4]
        if not f.endswith('.mp3'):
            continue
        if lang is None and slug in SKIP:
            continue
        if lang is not None and len(slug) == 1:
            continue  # this language's own alphabet is added below
        out.append(slug)
    if lang is not None:
        named = lang.get('letterSlugs', {})
        out += [named.get(ch, ch.lower()) for ch in lang.get('alphabet', 'ABCDEFGHIJKLMNOPQRSTUVWXYZ')]
    return out


def prompt(slug, lang=None):
    if lang is not None:
        # tts.say: a spelling just for the voice model, where the real one misleads it
        text = lang.get('speak', {}).get(slug) or lang['words'][slug]
        return lang['tts'].get('wrap', '{}!').format(text[0].upper() + text[1:])
    if slug in LETTERS:
        return LETTERS[slug]
    text = slug.replace('-', ' ')
    text = {'christmas tree': 'Christmas tree', 'north pole': 'North Pole', 'santa': 'Santa', 'party hat': 'Party hat', 'ice cream': 'Ice cream'}.get(text, text)
    return text[0].upper() + text[1:] + '!'


def norm(s):
    # accents folded, so "arbol" and "\u00e1rbol" are the same word
    s = unicodedata.normalize('NFKD', s.lower())
    return re.sub(r'[^a-z0-9]', '', ''.join(c for c in s if not unicodedata.combining(c)))


def marks(s):
    """The word with its accents kept: where the stress falls."""
    return re.sub(r'[^\w]', '', unicodedata.normalize('NFC', s.lower()))


def stress_ok(heard, slug, lang):
    """False when the checker wrote an accent the word does not have ("chichar\u00f3"
    for "ch\u00edcharo"): the voice stressed the wrong syllable. A take written with
    no accents at all says nothing either way and passes."""
    h = marks(heard)
    if h == norm(heard):
        return True
    said = [lang.get('speak', {}).get(slug), lang['words'].get(slug)] + lang.get('ok', {}).get(slug, [])
    return h in {marks(x) for x in said if x}


def accepted(slug, lang=None):
    if lang is None:
        return {norm(slug)} | {norm(x) for x in ALSO_OK.get(slug, [])}
    said = [lang.get('speak', {}).get(slug), lang['words'].get(slug)] + lang.get('ok', {}).get(slug, [])
    return {norm(x) for x in said if x}


def ff(*args):
    return subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-y', *args],
                          capture_output=True, text=True, check=True)


def finish(src, dst, target_lufs):
    """Trim silence, high-pass, set loudness, limit, encode like the human clips."""
    with tempfile.TemporaryDirectory() as tmp:
        trimmed = os.path.join(tmp, 't.wav')
        trim = ('silenceremove=start_periods=1:start_threshold=-40dB:start_silence=0.02,'
                'areverse,silenceremove=start_periods=1:start_threshold=-40dB:start_silence=0.04,areverse')
        ff('-i', src, '-af', f'highpass=f=80,{trim}', '-ac', '1', '-ar', '48000', trimmed)
        # loop the clip so words under 0.4 s still get a real loudness reading
        meas = ff('-stream_loop', '5', '-i', trimmed, '-af', 'ebur128', '-f', 'null', '-').stderr
        lufs = float(re.findall(r'I:\s+(-?[\d.]+) LUFS', meas)[-1])
        gain = target_lufs - lufs
        dur = float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration',
                                    '-of', 'csv=p=0', trimmed], capture_output=True, text=True).stdout)
        fade = f'afade=t=in:d=0.01,afade=t=out:st={max(dur - 0.04, 0):.3f}:d=0.04'
        ff('-i', trimmed, '-af', f'volume={gain:.2f}dB,alimiter=limit=0.7:level=false,{fade}',
           '-ac', '1', '-ar', '48000', '-codec:a', 'libmp3lame', '-b:a', '64k', dst)
        return lufs, gain, dur


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--repo', default='.')
    ap.add_argument('--out', required=True)
    ap.add_argument('--shard', type=int, default=0)
    ap.add_argument('--shards', type=int, default=1)
    ap.add_argument('--takes', type=int, default=6)
    ap.add_argument('--only', nargs='*')
    ap.add_argument('--exaggeration', type=float, default=0.8)
    ap.add_argument('--cfg', type=float, default=0.4)
    ap.add_argument('--lufs', type=float, default=-20.0)
    ap.add_argument('--lang', default='en')
    a = ap.parse_args()

    import torch
    import torchaudio as ta
    from faster_whisper import WhisperModel

    torch.set_num_threads(os.cpu_count() or 4)
    lang = None if a.lang == 'en' else load_lang(a.repo, a.lang)
    carrier, carrier_ok, voice = CARRIER, CARRIER_OK, None
    os.makedirs(a.out, exist_ok=True)
    if lang is None:
        from chatterbox.tts import ChatterboxTTS
        tts = ChatterboxTTS.from_pretrained(device='cpu')
        asr = WhisperModel('small.en', device='cpu', compute_type='int8')
        say = tts.generate
    else:
        # the checkpoints were saved from a GPU; these runners have none
        load = torch.load
        torch.load = lambda *args, **kw: load(*args, **{'map_location': 'cpu', **kw})
        from chatterbox.mtl_tts import ChatterboxMultilingualTTS
        tts = ChatterboxMultilingualTTS.from_pretrained(device='cpu')
        # A take that rambles on would otherwise run to 40 s of speech and
        # minutes of CPU. "Look! Word!" needs two seconds; stop at six.
        infer = tts.t3.inference
        tts.t3.inference = lambda *args, **kw: infer(*args, **{**kw, 'max_new_tokens': 150})
        asr = WhisperModel('small', device='cpu', compute_type='int8')
        carrier = lang['tts']['carrier']
        carrier_ok = {norm(x) for x in lang['tts']['carrierOk']}
        if lang['tts'].get('voice'):
            voice = os.path.join(a.out, 'voice-ref' + os.path.splitext(lang['tts']['voice'])[1])
            urllib.request.urlretrieve(lang['tts']['voice'], voice)

        def say(text, **kw):
            return tts.generate(text, language_id=a.lang, audio_prompt_path=voice, **kw)

    todo = words(a.repo, lang)
    if a.only == ['missing']:
        have = os.path.join(a.repo, 'www/audio/words') if lang is None else os.path.join(a.repo, 'packs', a.lang)
        todo = [w for w in todo if not os.path.exists(os.path.join(have, w + '.mp3'))]
    elif a.only and a.only != ['all']:
        todo = a.only
    todo = todo[a.shard::a.shards]
    report = {}
    for slug in todo:
        text = prompt(slug, lang)
        takes = []
        with tempfile.TemporaryDirectory() as tmp:
            for i in range(a.takes):
                torch.manual_seed(1000 + i)
                # tts.say: spellings to try just for the voice model, where the real
                # one misleads it (a lone Spanish "I" comes out as English "eye")
                tries = SAY.get(slug) if lang is None else lang['tts'].get('say', {}).get(slug)
                wrap = '{}!' if lang is None else lang['tts']['wrap']
                spoken = wrap.format(tries[i % len(tries)]) if tries else text
                wav = say(f'{carrier} {spoken}', exaggeration=a.exaggeration,
                          cfg_weight=a.cfg, temperature=0.8)
                full = os.path.join(tmp, f'{i}-full.wav')
                ta.save(full, wav, tts.sr)
                segs, _ = asr.transcribe(full, language=a.lang, beam_size=5, word_timestamps=True)
                ws = [w for s in segs for w in s.words]
                heard = ' '.join(w.word.strip() for w in ws)
                take = {'i': i, 'heard': heard, 'ok': False, 'dur': 0.0}
                takes.append(take)
                if len(ws) < 2 or norm(ws[0].word) not in carrier_ok:
                    continue
                if norm(''.join(w.word for w in ws[1:])) not in accepted(slug, lang):
                    continue
                if lang is not None and lang['tts'].get('stress') and not stress_ok(''.join(w.word for w in ws[1:]), slug, lang):
                    continue
                cut = gap(wav[0].numpy(), tts.sr, ws[0].end, ws[1].start)
                if cut is None:
                    continue
                path = os.path.join(tmp, f'{i}.wav')
                end = tail(wav[0].numpy(), tts.sr, ws[-1].start) if lang is not None else wav.shape[-1]
                # too short for its letters (cut off) or far too long (extra sounds
                # after the word that the checker did not write down)
                n = len(norm(text))
                if end - cut < max(0.2, 0.045 * n) * tts.sr or (lang is not None and end - cut > (0.5 + 0.15 * n) * tts.sr):
                    continue
                ta.save(path, wav[:, cut:end], tts.sr)
                take.update(path=path, ok=True, dur=(end - cut) / tts.sr)
            good = [t for t in takes if t['ok']]
            if not good:
                report[slug] = {'text': text, 'verified': False, 'heard': [t['heard'] for t in takes]}
                print(slug, 'NO GOOD TAKE', json.dumps(report[slug]), flush=True)
                continue
            # Prefer takes Whisper hears as exclaimed ("Dog!"), never as questions ("Dog?"),
            # then the one closest to the typical length (drops drawn-out or clipped takes).
            med = statistics.median(t['dur'] for t in good)
            best = min(good, key=lambda t: (-tone(t['heard']), abs(t['dur'] - med)))
            lufs, gain, dur = finish(best['path'], os.path.join(a.out, f'{slug}.mp3'), a.lufs)
        report[slug] = {'text': text, 'take': best['i'], 'verified': best['ok'], 'final_dur': round(dur, 3),
                        'heard': [t['heard'] for t in takes]}
        print(slug, json.dumps(report[slug]), flush=True)
    with open(os.path.join(a.out, f'report-{a.shard}.json'), 'w', encoding='utf-8') as f:
        json.dump(report, f, indent=1, ensure_ascii=False)


if __name__ == '__main__':
    main()
