"""极简本地预览服务器，无需 Node.js，直接用 Python 启动。"""
from __future__ import annotations

import http.server as http_server
import mimetypes
import os
import sys
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
PREVIEW_DIR = Path(__file__).resolve().parent
PORT = int(os.environ.get("PORT", "5154"))

MIME_OVERRIDES = {
    ".js": "application/javascript; charset=utf-8",
    ".mjs": "application/javascript; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".wasm": "application/wasm",
}


class PreviewHandler(http_server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT_DIR), **kwargs)

    def translate_path(self, path: str) -> str:
        """优先从 local-preview/ 找文件，找不到再从项目根找。"""
        clean_path = path.split("?", 1)[0].split("#", 1)[0].lstrip("/")
        if not clean_path:
            clean_path = "index.html"

        preview_candidate = PREVIEW_DIR / clean_path
        if preview_candidate.is_file():
            return str(preview_candidate)

        root_candidate = ROOT_DIR / clean_path
        if root_candidate.is_file():
            return str(root_candidate)

        return str(root_candidate)

    def guess_type(self, path: str) -> str:
        ext = Path(path).suffix.lower()
        if ext in MIME_OVERRIDES:
            return MIME_OVERRIDES[ext]
        guessed, _ = mimetypes.guess_type(path)
        return guessed or "application/octet-stream"

    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    def log_message(self, format, *args):
        pass


def main():
    addr = ("127.0.0.1", PORT)
    server = http_server.HTTPServer(addr, PreviewHandler)
    print(f"Local preview running at http://127.0.0.1:{PORT}")
    print("Press Ctrl+C to stop.")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    server.server_close()


if __name__ == "__main__":
    main()
