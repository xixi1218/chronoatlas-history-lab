#!/usr/bin/env python3
"""
史纬 ChronoAtlas 本地工作台服务 (Stdlib Python, 127.0.0.1:8770)
- 提供静态站点访问 (sites/history-timeline-lab/)
- POST /api/export-nlm-source: 将实时导出的全量/个人增量 Markdown 同步落盘至 outputs/同步至NotebookLM_历史时空知识源/
- POST /api/save-user-state: 持久化个人笔记、自定义时间点与错题记录到 data/user_state.json
- GET  /api/ai-status: 返回本地 AI 中继能力与环境变量 Key 检出状态
- POST /api/ai-chat: 零 CORS 本地代理转发多轮对话至 Google Gemini 原生 API / DeepSeek API / 自定义 OpenAI 兼容接口
- POST /api/ai-test: 一键连通性测试（最小 Token 探测 Gemini / DeepSeek / 自定义接口）
"""

import json
import os
import re
import ssl
import sys
import urllib.error
import urllib.parse
import urllib.request
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

WORKBENCH_ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = WORKBENCH_ROOT / "data"
USER_STATE_PATH = DATA_DIR / "user_state.json"
NLM_SYNC_DIR = WORKBENCH_ROOT / "outputs" / "nlm_knowledge_sources"


def safe_filename(name: str) -> str:
    cleaned = re.sub(r'[\\/:*?"<>|]+', '_', (name or 'export.md').strip())
    if not cleaned.endswith('.md'):
        cleaned += '.md'
    return cleaned[:96]


def _build_opener(proxy_url: str = ""):
    handlers = []
    proxy_url = (proxy_url or "").strip()
    if proxy_url:
        if "://" not in proxy_url:
            proxy_url = "http://" + proxy_url
        handlers.append(urllib.request.ProxyHandler({"http": proxy_url, "https": proxy_url}))
    ctx = ssl.create_default_context()
    handlers.append(urllib.request.HTTPSHandler(context=ctx))
    return urllib.request.build_opener(*handlers)


def _post_json(url: str, headers: dict, payload: dict, timeout: int = 90, proxy_url: str = "") -> dict:
    data = json.dumps(payload, ensure_ascii=False).encode("utf-8")
    req_headers = {"Content-Type": "application/json; charset=utf-8", "User-Agent": "ChronoAtlas/1.5"}
    req_headers.update(headers or {})
    req = urllib.request.Request(url, data=data, headers=req_headers, method="POST")
    opener = _build_opener(proxy_url)
    try:
        with opener.open(req, timeout=timeout) as resp:
            raw = resp.read().decode("utf-8", errors="replace")
            return json.loads(raw)
    except urllib.error.HTTPError as e:
        err_body = ""
        try:
            err_body = e.read().decode("utf-8", errors="replace")
        except Exception:
            pass
        detail = err_body
        try:
            j = json.loads(err_body)
            detail = (
                j.get("error", {}).get("message")
                if isinstance(j.get("error"), dict)
                else (j.get("error") or j.get("message") or err_body)
            )
        except Exception:
            pass
        raise RuntimeError(f"HTTP {e.code}: {str(detail)[:360]}")
    except urllib.error.URLError as e:
        raise RuntimeError(f"网络连接失败（{e.reason}）。如直连 Gemini 请确认本机代理已开启或在设置中填写代理地址（如 http://127.0.0.1:7890）。")
    except TimeoutError:
        raise RuntimeError("请求超时，请检查网络连接或稍后重试。")


def call_gemini_native(api_key: str, model: str, endpoint: str, system_prompt: str, messages: list, proxy_url: str = "") -> dict:
    base = (endpoint or "https://generativelanguage.googleapis.com/v1beta").strip().rstrip("/")
    mdl = (model or "gemini-2.5-flash").strip()
    if mdl.startswith("models/"):
        mdl = mdl[len("models/"):]
    if ":generateContent" in base:
        url = base
    else:
        url = f"{base}/models/{urllib.parse.quote(mdl, safe='')}:generateContent"

    contents = []
    for m in messages:
        role = "model" if m.get("role") == "assistant" else "user"
        text = str(m.get("content") or "").strip()
        if not text:
            continue
        if contents and contents[-1]["role"] == role:
            contents[-1]["parts"].append({"text": text})
        else:
            contents.append({"role": role, "parts": [{"text": text}]})
    if not contents:
        contents = [{"role": "user", "parts": [{"text": "请回复 OK"}]}]

    body = {
        "contents": contents,
        "generationConfig": {"temperature": 0.35},
    }
    if system_prompt:
        body["systemInstruction"] = {"parts": [{"text": system_prompt}]}

    data = _post_json(url, {"x-goog-api-key": api_key}, body, timeout=90, proxy_url=proxy_url)
    cands = data.get("candidates") or []
    if not cands:
        block = data.get("promptFeedback") or {}
        raise RuntimeError(f"Gemini 未返回候选内容（{block or 'empty candidates'}）")
    parts = (cands[0].get("content") or {}).get("parts") or []
    answer_chunks = []
    thought_chunks = []
    for p in parts:
        t = p.get("text")
        if not t:
            continue
        if p.get("thought"):
            thought_chunks.append(t)
        else:
            answer_chunks.append(t)
    reply = "\n".join(answer_chunks).strip()
    if not reply and thought_chunks:
        reply = "\n".join(thought_chunks).strip()
    if not reply:
        raise RuntimeError("Gemini 返回内容为空。")
    return {"text": reply, "reasoning": "\n".join(thought_chunks).strip(), "model": mdl}


def call_openai_compat(api_key: str, model: str, endpoint: str, system_prompt: str, messages: list, provider: str = "deepseek", proxy_url: str = "") -> dict:
    default_ep = "https://api.deepseek.com" if provider == "deepseek" else "https://api.openai.com/v1"
    base = (endpoint or default_ep).strip().rstrip("/")
    if base.endswith("/chat/completions"):
        url = base
    elif base.endswith("/v1") or base.endswith("/beta"):
        url = base + "/chat/completions"
    else:
        url = base + "/chat/completions"

    mdl = (model or ("deepseek-chat" if provider == "deepseek" else "gpt-4o-mini")).strip()
    req_msgs = []
    if system_prompt:
        req_msgs.append({"role": "system", "content": system_prompt})
    for m in messages:
        role = "assistant" if m.get("role") == "assistant" else "user"
        content = str(m.get("content") or "").strip()
        if not content:
            continue
        # DeepSeek-R1 requires strictly alternating user/assistant messages
        if req_msgs and req_msgs[-1]["role"] == role and role != "system":
            req_msgs[-1]["content"] += "\n\n" + content
        else:
            req_msgs.append({"role": role, "content": content})

    body = {"model": mdl, "messages": req_msgs}
    if "reasoner" not in mdl.lower():
        body["temperature"] = 0.35

    data = _post_json(url, {"Authorization": f"Bearer {api_key}"}, body, timeout=110, proxy_url=proxy_url)
    choices = data.get("choices") or []
    if not choices:
        raise RuntimeError("模型接口未返回有效 choices。")
    msg = choices[0].get("message") or {}
    reply = (msg.get("content") or "").strip()
    reasoning = (msg.get("reasoning_content") or "").strip()
    if not reply:
        raise RuntimeError("模型接口返回内容为空。")
    return {"text": reply, "reasoning": reasoning, "model": mdl}


def dispatch_ai_chat(payload: dict) -> dict:
    provider = (payload.get("provider") or "deepseek").strip().lower()
    api_key = (payload.get("apiKey") or "").strip()
    if not api_key:
        if provider == "gemini":
            api_key = (os.environ.get("GEMINI_API_KEY") or os.environ.get("GOOGLE_API_KEY") or "").strip()
        elif provider == "deepseek":
            api_key = (os.environ.get("DEEPSEEK_API_KEY") or "").strip()
    if not api_key:
        raise RuntimeError(f"尚未填写 {provider.upper()} 的 API Key（且系统环境变量未检测到对应 Key）。")

    model = (payload.get("model") or "").strip()
    endpoint = (payload.get("endpoint") or "").strip()
    proxy_url = (payload.get("proxyUrl") or "").strip()
    system_prompt = str(payload.get("systemPrompt") or "").strip()
    messages = payload.get("messages") or []

    # Allow Gemini via OpenAI-compatible relay if user explicitly points to /chat/completions
    if provider == "gemini" and not endpoint.rstrip("/").endswith("/chat/completions"):
        return call_gemini_native(api_key, model or "gemini-2.5-flash", endpoint, system_prompt, messages, proxy_url)
    return call_openai_compat(api_key, model, endpoint, system_prompt, messages, provider=provider, proxy_url=proxy_url)


class HistoryLabHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(WORKBENCH_ROOT), **kwargs)

    def end_headers(self):
        p = self.path.split("?")[0]
        if p.startswith("/api/") or p.endswith((".html", ".js", ".css", "/")):
            self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def _send_json(self, code: int, obj: dict):
        raw = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def _read_json(self) -> dict:
        length = int(self.headers.get("Content-Length") or "0")
        body = self.rfile.read(length) if length > 0 else b"{}"
        return json.loads(body.decode("utf-8"))

    def do_GET(self):
        if self.path == "/api/health":
            self._send_json(200, {"ok": True, "service": "ChronoAtlas History Workbench", "aiRelay": True})
            return
        if self.path == "/api/ai-status":
            self._send_json(200, {
                "ok": True,
                "relayReady": True,
                "envKeys": {
                    "gemini": bool(os.environ.get("GEMINI_API_KEY") or os.environ.get("GOOGLE_API_KEY")),
                    "deepseek": bool(os.environ.get("DEEPSEEK_API_KEY")),
                },
                "systemProxies": urllib.request.getproxies(),
            })
            return
        if self.path == "/api/user-state":
            if USER_STATE_PATH.exists():
                try:
                    data = json.loads(USER_STATE_PATH.read_text(encoding="utf-8"))
                    self._send_json(200, {"ok": True, "state": data})
                    return
                except Exception:
                    pass
            self._send_json(200, {"ok": True, "state": {}})
            return
        super().do_GET()

    def do_POST(self):
        if self.path == "/api/export-nlm-source":
            try:
                payload = self._read_json()
                fname = safe_filename(payload.get("filename", "实时导出_历史知识源.md"))
                content = str(payload.get("content", ""))
                NLM_SYNC_DIR.mkdir(parents=True, exist_ok=True)
                target = NLM_SYNC_DIR / fname
                target.write_text(content, encoding="utf-8")
                self._send_json(200, {"ok": True, "filename": fname, "path": str(target)})
            except Exception as e:
                self._send_json(500, {"ok": False, "error": str(e)})
            return

        if self.path == "/api/save-user-state":
            try:
                payload = self._read_json()
                DATA_DIR.mkdir(parents=True, exist_ok=True)
                USER_STATE_PATH.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
                self._send_json(200, {"ok": True})
            except Exception as e:
                self._send_json(500, {"ok": False, "error": str(e)})
            return

        if self.path == "/api/ai-test":
            try:
                payload = self._read_json()
                payload["systemPrompt"] = "你是高中历史助教，请用不超过 15 个字简短确认已连通。"
                payload["messages"] = [{"role": "user", "content": "请回复：已成功连通，可以开始历史答疑！"}]
                res = dispatch_ai_chat(payload)
                self._send_json(200, {"ok": True, **res})
            except Exception as e:
                self._send_json(400, {"ok": False, "error": str(e)})
            return

        if self.path == "/api/ai-chat":
            try:
                payload = self._read_json()
                res = dispatch_ai_chat(payload)
                self._send_json(200, {"ok": True, **res})
            except Exception as e:
                self._send_json(400, {"ok": False, "error": str(e)})
            return

        self._send_json(404, {"ok": False, "error": "Not found"})


def main():
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8770
    server = ThreadingHTTPServer(("127.0.0.1", port), HistoryLabHandler)
    print(f"史纬 ChronoAtlas 历史时空工作台已启动: http://127.0.0.1:{port}/")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\n已停止服务。")


if __name__ == "__main__":
    main()
