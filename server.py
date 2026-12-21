"""Optional loopback-only static server for the offline question workbook."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.error import URLError
from urllib.request import urlopen
import argparse
import json
import threading
import webbrowser

ROOT = Path(__file__).resolve().parent
SITE_ID = "xisi-local-quiz"


class Handler(SimpleHTTPRequestHandler):
    extensions_map = {
        **SimpleHTTPRequestHandler.extensions_map,
        ".js": "text/javascript; charset=utf-8",
        ".css": "text/css; charset=utf-8",
        ".md": "text/plain; charset=utf-8",
        ".json": "application/json; charset=utf-8",
    }

    def do_GET(self):
        if self.path.split("?", 1)[0] == "/__site__":
            body = json.dumps({"id": SITE_ID, "version": 1}).encode()
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        super().do_GET()

    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")
        self.send_header("X-Content-Type-Options", "nosniff")
        super().end_headers()


def is_same_site(port):
    try:
        with urlopen(f"http://127.0.0.1:{port}/__site__", timeout=0.5) as reply:
            return json.load(reply).get("id") == SITE_ID
    except (URLError, OSError, ValueError):
        return False


def main():
    parser = argparse.ArgumentParser(description="知行题册：仅本机可访问的静态文件服务")
    parser.add_argument("--port", type=int, default=4175)
    parser.add_argument("--no-browser", action="store_true")
    args = parser.parse_args()
    if not 1024 <= args.port <= 65525:
        parser.error("端口需在 1024 至 65525 之间。")

    server = None
    for port in range(args.port, args.port + 10):
        address = f"http://127.0.0.1:{port}/"
        try:
            server = ThreadingHTTPServer(
                ("127.0.0.1", port), partial(Handler, directory=str(ROOT))
            )
            break
        except OSError:
            if is_same_site(port):
                print(f"本站服务已经运行：{address}", flush=True)
                if not args.no_browser:
                    webbrowser.open(address)
                return
    if server is None:
        raise SystemExit("未找到可用端口。可以直接双击 index.html 离线使用。")

    print(f"知行题册已启动：{address}", flush=True)
    print("只监听本机，不上传数据。按 Ctrl+C 或关闭窗口停止。", flush=True)
    if port != args.port:
        print("注意：端口已变化，旧端口的学习记录需要导出后再导入。", flush=True)
    if not args.no_browser:
        timer = threading.Timer(0.3, webbrowser.open, args=(address,))
        timer.daemon = True
        timer.start()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
