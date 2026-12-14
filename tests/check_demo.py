"""Test the same HTTP routes and ES module dependencies used by the browser."""
import json
import re
import sys
from functools import partial
from http.server import ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from urllib.parse import urljoin
from urllib.request import urlopen

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from demo.app import Handler, ROOT, build_demo

Handler.demo_bytes = json.dumps(build_demo(), allow_nan=False).encode()
seen = set()


def check(path):
    if path in seen:
        return
    seen.add(path)
    with urlopen(base + path, timeout=10) as response:
        payload = response.read()
        assert payload, path
        if path == '/api/demo':
            assert len(json.loads(payload)['phones']) == 3
        if path.endswith('.json'):
            json.loads(payload)
        if path.partition('?')[0].endswith(('.js', '.mjs')):
            assert 'javascript' in response.headers.get_content_type(), path
        if path.endswith('.bin') or 'vendor/' in path:
            return
        for item in re.findall(r"""(?:from |fetch\(|src=|href=)["']([^"']+)["']""", payload.decode()):
            if item.startswith(('/', './', '../')) or path == '/':
                check(urljoin(path, item))


with ThreadingHTTPServer(('127.0.0.1', 0), partial(Handler, directory=str(ROOT / 'static'))) as server:
    base = f'http://127.0.0.1:{server.server_port}'
    Thread(target=server.serve_forever, daemon=True).start()
    try:
        check('/')
        assert set(Handler.assets) <= seen, set(Handler.assets) - seen
        assert '/api/demo' in seen
    finally:
        server.shutdown()
print(f'PASS: {len(seen)} HTTP routes and assets')
