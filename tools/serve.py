"""確認用のサーバー。同時にたくさん読みに来ても取りこぼさない。使い方: python3 tools/serve.py [ポート]"""
import functools, http.server, os, sys
class S(http.server.ThreadingHTTPServer): request_queue_size = 256
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); port = int(sys.argv[1]) if len(sys.argv) > 1 else 8765
print(f'http://localhost:{port}'); S(('127.0.0.1', port), functools.partial(http.server.SimpleHTTPRequestHandler, directory=root)).serve_forever()
