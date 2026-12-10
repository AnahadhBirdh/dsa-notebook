#!/usr/bin/env python3
"""Add a program to the Playground's test set (tests/playground-corpus.json).

    python3 tests/make-playground-corpus.py path/to/program.c [--id my-name] [--stdin "7"] [--not-supported]

It compiles the program with gcc (.c) or g++ -std=c++17 (.cpp), runs it, and stores the code with
what the real compiler printed. tests/playground-corpus.test.ts then checks that the Playground
prints exactly the same, draws a picture that passes its checks, and never guesses a growth answer.
--not-supported: the Playground can't run this code yet (it must then say so clearly).
Re-running with the same id replaces that program (e.g. after it becomes supported).
"""
import argparse
import json
import os
import subprocess
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
CORPUS = os.path.join(HERE, 'playground-corpus.json')


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument('file')
    ap.add_argument('--id')
    ap.add_argument('--stdin', default='')
    ap.add_argument('--not-supported', action='store_true')
    a = ap.parse_args()
    lang = 'c' if a.file.endswith('.c') else 'cpp'
    code = open(a.file, encoding='utf-8').read()
    stdin = a.stdin.replace('\\n', '\n')
    if stdin and not stdin.endswith('\n'):
        stdin += '\n'
    with tempfile.TemporaryDirectory() as tmp:
        exe = os.path.join(tmp, 'prog')
        cc = ['gcc', '-O0', '-w', a.file, '-o', exe, '-lm'] if lang == 'c' else ['g++', '-std=c++17', '-O0', '-w', a.file, '-o', exe]
        built = subprocess.run(cc, capture_output=True, text=True)
        if built.returncode != 0:
            print(built.stderr, file=sys.stderr)
            print('It does not compile with the real compiler: fix it first.', file=sys.stderr)
            return 1
        ran = subprocess.run([exe], input=stdin, capture_output=True, text=True, timeout=10)
    pid = a.id or os.path.splitext(os.path.basename(a.file))[0]
    entry = {'id': pid, 'lang': lang, 'code': code, 'stdin': stdin, 'gcc': ran.stdout, 'exit': ran.returncode}
    if a.not_supported:
        entry['playground'] = 'not supported yet'
    data = json.load(open(CORPUS, encoding='utf-8'))
    data['programs'] = [p for p in data['programs'] if p['id'] != pid] + [entry]
    json.dump(data, open(CORPUS, 'w', encoding='utf-8'), indent=1)
    print(f'{pid}: added ({lang}, {len(code.splitlines())} lines). Now run: npx vitest run tests/playground-corpus.test.ts')
    return 0


if __name__ == '__main__':
    sys.exit(main())
