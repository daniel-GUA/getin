"""Copies the question-bank code from index.html into qbank/<version>.js.
The server (Supabase function score-test) loads that file to rebuild each test from its seed and score it.
Run after changing any question code: python3 tools/build_qbank.py
Old versions are kept so tests already in progress still score correctly."""
import hashlib, os, re
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
p = os.path.join(root, 'index.html')
s = open(p, encoding='utf-8').read()
a, b = s.index('/*QBANK-START*/'), s.index('/*QBANK-END*/')
code = s[a + len('/*QBANK-START*/'):b].strip() + '\n'
v = hashlib.sha256(code.encode()).hexdigest()[:12]
os.makedirs(os.path.join(root, 'qbank'), exist_ok=True)
open(os.path.join(root, 'qbank', v + '.js'), 'w', encoding='utf-8').write(code)
line = f"const QBANK_V='{v}';"
if re.search(r"const QBANK_V='[0-9a-f]+';", s):
    s = re.sub(r"const QBANK_V='[0-9a-f]+';", line, s)
else:
    s = s.replace('/*QBANK-END*/', '/*QBANK-END*/\n' + line, 1)
open(p, 'w', encoding='utf-8').write(s)
print(v)
