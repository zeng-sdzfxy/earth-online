import time
from urllib.request import urlopen
from urllib.error import URLError

def wait_for_isolated_server(base):
    if base not in ('http://127.0.0.1:3101', 'http://127.0.0.1:3188'):
        raise RuntimeError('Browser acceptance must use an isolated service')
    deadline = time.monotonic() + 20
    while time.monotonic() < deadline:
        try:
            with urlopen(base + '/api/health', timeout=1) as response:
                if response.status == 200:
                    return
        except (URLError, TimeoutError, OSError):
            pass
        time.sleep(0.2)
    raise RuntimeError('Isolated browser service did not become ready')
