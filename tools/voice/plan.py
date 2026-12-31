#!/usr/bin/env python3
"""Reads what to render (the workflow's manual inputs, else tools/voice/redo.txt)
and hands it to the workflow: one render job per language and batch.

  plan.py           step outputs: jobs (a matrix), any, collect
  plan.py commit    copies build/voice/<code>/ into the repo and stages it
"""
import glob
import json
import os
import shutil
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
BATCHES = 10


def lines():
    if os.environ.get('IN_LANG') or os.environ.get('IN_ONLY'):
        return {os.environ.get('IN_LANG') or 'en': os.environ.get('IN_ONLY') or 'missing'}, ''
    todo, collect = {}, ''
    for line in open(os.path.join(HERE, 'redo.txt'), encoding='utf-8'):
        code, _, rest = line.strip().partition(':')
        if line.startswith('#') or not rest.strip():
            continue
        if code == 'collect':
            # also commit the clips an earlier run rendered but never committed
            collect = rest.strip()
        else:
            todo[code.strip()] = rest.strip()
    return todo, collect


def home(code):
    """Where a language's clips and its report live in the repo."""
    if code == 'en':
        return 'www/audio/words', 'tools/voice/last-report.json'
    return f'packs/{code}', f'tools/voice/report-{code}.json'


def plan():
    todo, collect = lines()
    jobs = []
    for code, only in todo.items():
        whole = only in ('all', 'missing')
        # a redo of a few stubborn clips gets twice the takes to choose from
        batches = BATCHES if whole else min(BATCHES, len(only.split()))
        # ... and seeds of its own (the run number), or it would render the takes it had before
        seed = 1000 if whole else 1000 + 100 * (int(os.environ.get('GITHUB_RUN_NUMBER', 0)) % 10000)
        jobs += [{'lang': code, 'only': only, 'takes': 6 if only == 'all' else 12, 'seed': seed,
                  'shard': i, 'shards': batches} for i in range(batches)]
    out = {'jobs': json.dumps({'include': jobs}), 'any': str(bool(jobs)).lower(), 'collect': collect}
    with open(os.environ.get('GITHUB_OUTPUT', os.devnull), 'a') as f:
        f.writelines(f'{k}={v}\n' for k, v in out.items())
    print('render:', todo or 'nothing')


def commit():
    for src in sorted(glob.glob('build/voice/*/')):
        code = os.path.basename(src.rstrip('/'))
        dst, report = home(code)
        os.makedirs(dst, exist_ok=True)
        for clip in glob.glob(src + '*.mp3'):
            shutil.copy(clip, dst)
        merged = json.load(open(report, encoding='utf-8')) if os.path.exists(report) else {}
        for part in sorted(glob.glob(src + 'report-*.json')):
            merged.update(json.load(open(part, encoding='utf-8')))
        with open(report, 'w', encoding='utf-8') as f:
            json.dump(dict(sorted(merged.items())), f, indent=1, ensure_ascii=False)
        subprocess.run(['git', 'add', dst, report], check=True)


if __name__ == '__main__':
    commit() if sys.argv[1:] == ['commit'] else plan()
