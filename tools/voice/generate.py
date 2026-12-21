"""Regenerate Toddl's word clips with Chatterbox TTS (expressive, excited delivery).

Runs in CI (.github/workflows/voice-clips.yml) because the model weights come
from Hugging Face. For each word it renders several takes, checks each take
with Whisper, keeps the best one, then trims, normalizes and encodes it the
same way as the human clips (mono 48 kHz MP3, ~-20 LUFS).

  python tools/voice/generate.py --shard 0 --shards 4 --out build/voice
"""
import argparse
import json
import os
import re
import statistics
import subprocess
import tempfile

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
    'h': ['aitch', 'h', 'age'], 'i': ['eye', 'i', 'aye'], 'j': ['jay'], 'k': ['kay', 'ok', 'okay'],
    'l': ['ell', 'el', 'l'], 'm': ['em', 'm'], 'n': ['en', 'n', 'and'], 'o': ['oh', 'o'],
    'p': ['pee', 'pea'], 'q': ['cue', 'queue', 'q'], 'r': ['are', 'r'],
    's': ['ess', 'yes', 's'], 't': ['tee', 'tea'], 'u': ['you', 'u'], 'v': ['vee'],
    'w': ['doubleyou', 'w'], 'x': ['ex', 'x'], 'y': ['why', 'y'], 'z': ['zee', 'z'],
    'one': ['1', 'won'], 'two': ['2', 'to', 'too'], 'three': ['3'], 'four': ['4', 'for'],
    'five': ['5'], 'pea': ['p', 'pee'], 'santa': ['santa'], 'present': ['present'],
    'christmas-tree': ['christmastree'], 'north-pole': ['northpole'], 'teddy-bear': ['teddybear'],
    'stocking': ['stalking'],  # same sound in most US accents
}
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


def tone(heard):
    end = heard.rstrip()[-1:]
    return {'!': 1, '?': -1}.get(end, 0)


SKIP = {'happy-birthday'}  # Nathen's own recording


def words(repo):
    out = []
    for f in sorted(os.listdir(os.path.join(repo, 'www/audio/words'))):
        slug = f[:-4]
        if f.endswith('.mp3') and slug not in SKIP:
            out.append(slug)
    return out


def prompt(slug):
    if slug in LETTERS:
        return LETTERS[slug]
    text = slug.replace('-', ' ')
    text = {'christmas tree': 'Christmas tree', 'north pole': 'North Pole', 'santa': 'Santa', 'party hat': 'Party hat', 'ice cream': 'Ice cream'}.get(text, text)
    return text[0].upper() + text[1:] + '!'


def norm(s):
    return re.sub(r'[^a-z0-9]', '', s.lower())


def accepted(slug):
    return {norm(slug)} | {norm(x) for x in ALSO_OK.get(slug, [])}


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
    a = ap.parse_args()

    import torch
    import torchaudio as ta
    from chatterbox.tts import ChatterboxTTS
    from faster_whisper import WhisperModel

    torch.set_num_threads(os.cpu_count() or 4)
    tts = ChatterboxTTS.from_pretrained(device='cpu')
    asr = WhisperModel('small.en', device='cpu', compute_type='int8')

    todo = a.only or words(a.repo)
    todo = todo[a.shard::a.shards]
    os.makedirs(a.out, exist_ok=True)
    report = {}
    for slug in todo:
        text = prompt(slug)
        takes = []
        with tempfile.TemporaryDirectory() as tmp:
            for i in range(a.takes):
                torch.manual_seed(1000 + i)
                wav = tts.generate(f'{CARRIER} {text}', exaggeration=a.exaggeration,
                                   cfg_weight=a.cfg, temperature=0.8)
                full = os.path.join(tmp, f'{i}-full.wav')
                ta.save(full, wav, tts.sr)
                segs, _ = asr.transcribe(full, language='en', beam_size=5, word_timestamps=True)
                ws = [w for s in segs for w in s.words]
                heard = ' '.join(w.word.strip() for w in ws)
                take = {'i': i, 'heard': heard, 'ok': False, 'dur': 0.0}
                takes.append(take)
                if len(ws) < 2 or norm(ws[0].word) not in CARRIER_OK:
                    continue
                if norm(''.join(w.word for w in ws[1:])) not in accepted(slug):
                    continue
                cut = gap(wav[0].numpy(), tts.sr, ws[0].end, ws[1].start)
                if cut is None:
                    continue
                path = os.path.join(tmp, f'{i}.wav')
                ta.save(path, wav[:, cut:], tts.sr)
                take.update(path=path, ok=True, dur=(wav.shape[-1] - cut) / tts.sr)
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
    with open(os.path.join(a.out, f'report-{a.shard}.json'), 'w') as f:
        json.dump(report, f, indent=1)


if __name__ == '__main__':
    main()
