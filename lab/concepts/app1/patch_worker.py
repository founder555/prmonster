# Patches ONLY the /*APP1-START*/ ... /*APP1-END*/ block of ../alive/lab/worker.js (inserted before `export default` if missing).
import json, pathlib, re
R = pathlib.Path(__file__).parent
pages = {k: (R / f'{k}.html').read_text() for k in ('today', 'app-brief', 'review', 'review-1', 'review-2', 'review-3')}
W = R.parent / 'alive/lab/worker.js'; s = W.read_text()
blk = '/*APP1-START*/Object.assign(PAGES,' + json.dumps(pages) + ');/*APP1-END*/\n'
if '/*APP1-START*/' in s: s = re.sub(r'/\*APP1-START\*/.*?/\*APP1-END\*/\n?', lambda m: blk, s, flags=re.S)
else: i = s.rindex('export default'); s = s[:i] + blk + s[i:]
W.write_text(s); print('worker', len(s), {k: len(v) for k, v in pages.items()})
