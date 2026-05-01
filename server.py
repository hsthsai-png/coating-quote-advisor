import json
import os
import secrets
import traceback
from datetime import datetime, timedelta, timezone
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Lock
from urllib import error, parse, request

try:
    import gspread
    from google.oauth2.service_account import Credentials
except ImportError:
    gspread = None
    Credentials = None


ROOT = Path(__file__).resolve().parent
TRIALS_FILE = ROOT / "trial_codes.json"
DEFAULT_MODEL = "gpt-5"
DEFAULT_PORT = 8000
DEFAULT_MAX_USES = 30
DEFAULT_TRIAL_DAYS = 7
DEFAULT_WORKSHEET = "TrialCodes"
OPENAI_API_URL = "https://api.openai.com/v1/responses"
UTC = timezone.utc

FALLBACK_ENV_FILES = [
    ROOT / ".env",
    Path(r"d:\AI Project\Textile_weekly_agent\.env"),
]

STORE_LOCK = Lock()
TRIAL_COLUMNS = [
    "code",
    "created_at",
    "activated_at",
    "expires_at",
    "max_uses",
    "used_count",
    "status",
    "note",
]


def load_env_file(path: Path) -> None:
    if not path.exists():
        return
    for raw_line in path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        os.environ.setdefault(key.strip(), value.strip().strip('"').strip("'"))


for env_path in FALLBACK_ENV_FILES:
    load_env_file(env_path)


def utc_now() -> datetime:
    return datetime.now(UTC)


def iso_now() -> str:
    return utc_now().isoformat()


def parse_iso(value: str | None) -> datetime | None:
    if not value:
        return None
    return datetime.fromisoformat(value)


def format_currency(value: float) -> str:
    return f"USD {value:.2f}"


def normalize_trial(raw: dict) -> dict:
    trial = {key: raw.get(key) for key in TRIAL_COLUMNS}
    trial["code"] = str(trial.get("code", "")).strip().upper()
    trial["created_at"] = trial.get("created_at") or iso_now()
    trial["activated_at"] = trial.get("activated_at") or None
    trial["expires_at"] = trial.get("expires_at") or None
    trial["max_uses"] = int(trial.get("max_uses") or DEFAULT_MAX_USES)
    trial["used_count"] = int(trial.get("used_count") or 0)
    trial["status"] = trial.get("status") or "new"
    trial["note"] = trial.get("note") or ""
    return trial


def serialize_trial(trial: dict) -> dict:
    remaining = max(trial["max_uses"] - trial["used_count"], 0)
    return {
        "code": trial["code"],
        "created_at": trial["created_at"],
        "activated_at": trial["activated_at"],
        "expires_at": trial["expires_at"],
        "max_uses": trial["max_uses"],
        "used_count": trial["used_count"],
        "remaining_uses": remaining,
        "status": trial["status"],
        "note": trial.get("note", ""),
    }


def activate_trial_if_needed(trial: dict) -> None:
    if trial["activated_at"]:
        return
    activated_at = utc_now()
    expires_at = activated_at + timedelta(days=int(os.environ.get("TRIAL_DAYS", DEFAULT_TRIAL_DAYS)))
    trial["activated_at"] = activated_at.isoformat()
    trial["expires_at"] = expires_at.isoformat()
    trial["status"] = "active"


def assert_trial_usable(trial: dict) -> None:
    activate_trial_if_needed(trial)
    now = utc_now()
    expires_at = parse_iso(trial["expires_at"])
    if expires_at and now > expires_at:
        trial["status"] = "expired"
        raise ValueError("試用碼已過期。")
    if trial["used_count"] >= trial["max_uses"]:
        trial["status"] = "used_up"
        raise ValueError("試用碼使用次數已用完。")
    if trial["status"] not in {"new", "active"}:
        raise ValueError("試用碼目前不可用。")


class LocalJsonTrialStore:
    name = "local_json"

    def __init__(self, path: Path) -> None:
        self.path = path
        self.ensure_store()

    def ensure_store(self) -> None:
        if self.path.exists():
            return
        seed = {
            "codes": [
                {
                    "code": "COATING-DEMO-2026",
                    "created_at": iso_now(),
                    "activated_at": None,
                    "expires_at": None,
                    "max_uses": DEFAULT_MAX_USES,
                    "used_count": 0,
                    "status": "new",
                    "note": "Default demo trial code",
                }
            ]
        }
        self.path.write_text(json.dumps(seed, ensure_ascii=False, indent=2), encoding="utf-8")

    def load(self) -> dict:
        self.ensure_store()
        return json.loads(self.path.read_text(encoding="utf-8"))

    def save(self, data: dict) -> None:
        self.path.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")

    def find_trial(self, data: dict, code: str) -> dict | None:
        target = code.strip().upper()
        for trial in data.get("codes", []):
            if str(trial.get("code", "")).strip().upper() == target:
                return normalize_trial(trial)
        return None

    def list_trials(self) -> list[dict]:
        with STORE_LOCK:
            data = self.load()
            trials = [serialize_trial(normalize_trial(item)) for item in data.get("codes", [])]
        return sorted(trials, key=lambda item: item["code"])

    def validate_trial_code(self, code: str, consume: bool = False) -> dict:
        with STORE_LOCK:
            data = self.load()
            trial = self.find_trial(data, code)
            if not trial:
                raise ValueError("找不到這組試用碼。")
            assert_trial_usable(trial)
            if consume:
                trial["used_count"] += 1
                if trial["used_count"] >= trial["max_uses"]:
                    trial["status"] = "used_up"
            for index, item in enumerate(data["codes"]):
                if str(item.get("code", "")).strip().upper() == trial["code"]:
                    data["codes"][index] = trial
                    break
            self.save(data)
            return serialize_trial(trial)

    def generate_trial_codes(self, count: int) -> list[dict]:
        created = []
        with STORE_LOCK:
            data = self.load()
            existing = {str(item.get("code", "")).strip().upper() for item in data.get("codes", [])}
            while len(created) < count:
                code = f"COATING-{secrets.token_hex(2).upper()}-{utc_now().year}"
                if code in existing:
                    continue
                trial = normalize_trial(
                    {
                        "code": code,
                        "created_at": iso_now(),
                        "activated_at": None,
                        "expires_at": None,
                        "max_uses": DEFAULT_MAX_USES,
                        "used_count": 0,
                        "status": "new",
                        "note": "Generated from admin panel",
                    }
                )
                data["codes"].append(trial)
                existing.add(code)
                created.append(serialize_trial(trial))
            self.save(data)
        return created

    def reset_trial_code(self, code: str) -> dict:
        with STORE_LOCK:
            data = self.load()
            target = code.strip().upper()
            for index, item in enumerate(data.get("codes", [])):
                if str(item.get("code", "")).strip().upper() != target:
                    continue
                trial = normalize_trial(item)
                trial["activated_at"] = None
                trial["expires_at"] = None
                trial["used_count"] = 0
                trial["status"] = "new"
                data["codes"][index] = trial
                self.save(data)
                return serialize_trial(trial)
        raise ValueError("找不到要重設的試用碼。")

    def status(self) -> dict:
        return {"backend": self.name, "ready": True, "detail": str(self.path)}


class GoogleSheetTrialStore:
    name = "google_sheets"

    def __init__(self) -> None:
        if gspread is None or Credentials is None:
            raise RuntimeError("缺少 gspread 或 google-auth 套件。")
        self.spreadsheet_id = os.environ.get("GOOGLE_SHEETS_SPREADSHEET_ID", "").strip()
        self.worksheet_name = os.environ.get("GOOGLE_SHEETS_WORKSHEET", DEFAULT_WORKSHEET).strip()
        if not self.spreadsheet_id:
            raise RuntimeError("缺少 GOOGLE_SHEETS_SPREADSHEET_ID。")
        credentials = self._load_credentials()
        scopes = [
            "https://www.googleapis.com/auth/spreadsheets",
            "https://www.googleapis.com/auth/drive",
        ]
        scoped = credentials.with_scopes(scopes)
        self.client = gspread.authorize(scoped)
        self.sheet = self.client.open_by_key(self.spreadsheet_id)
        self.worksheet = self._ensure_worksheet()

    def _load_credentials(self):
        credentials_file = os.environ.get("GOOGLE_SHEETS_CREDENTIALS_FILE", "").strip()
        credentials_json = os.environ.get("GOOGLE_SHEETS_CREDENTIALS_JSON", "").strip()
        if credentials_file:
            return Credentials.from_service_account_file(credentials_file)
        if credentials_json:
            return Credentials.from_service_account_info(json.loads(credentials_json))
        raise RuntimeError("缺少 GOOGLE_SHEETS_CREDENTIALS_FILE 或 GOOGLE_SHEETS_CREDENTIALS_JSON。")

    def _ensure_worksheet(self):
        try:
            worksheet = self.sheet.worksheet(self.worksheet_name)
        except gspread.WorksheetNotFound:
            worksheet = self.sheet.add_worksheet(title=self.worksheet_name, rows=200, cols=len(TRIAL_COLUMNS))
            worksheet.append_row(TRIAL_COLUMNS)
            worksheet.append_row(
                [
                    "COATING-DEMO-2026",
                    iso_now(),
                    "",
                    "",
                    DEFAULT_MAX_USES,
                    0,
                    "new",
                    "Default demo trial code",
                ]
            )
        headers = worksheet.row_values(1)
        if headers != TRIAL_COLUMNS:
            worksheet.update("A1:H1", [TRIAL_COLUMNS])
        return worksheet

    def _read_all(self) -> list[dict]:
        values = self.worksheet.get_all_values()
        if not values:
            self.worksheet.append_row(TRIAL_COLUMNS)
            return []
        headers = values[0]
        rows = []
        for row in values[1:]:
            if not any(row):
                continue
            item = {}
            for index, column in enumerate(TRIAL_COLUMNS):
                item[column] = row[index] if index < len(row) else ""
            rows.append(normalize_trial(item))
        return rows

    def _write_all(self, rows: list[dict]) -> None:
        values = [TRIAL_COLUMNS]
        for row in rows:
            values.append(
                [
                    row["code"],
                    row["created_at"],
                    row["activated_at"] or "",
                    row["expires_at"] or "",
                    row["max_uses"],
                    row["used_count"],
                    row["status"],
                    row["note"],
                ]
            )
        self.worksheet.clear()
        self.worksheet.update("A1:H{}".format(len(values)), values)

    def list_trials(self) -> list[dict]:
        with STORE_LOCK:
            trials = [serialize_trial(item) for item in self._read_all()]
        return sorted(trials, key=lambda item: item["code"])

    def validate_trial_code(self, code: str, consume: bool = False) -> dict:
        with STORE_LOCK:
            rows = self._read_all()
            target = code.strip().upper()
            trial = next((item for item in rows if item["code"] == target), None)
            if not trial:
                raise ValueError("找不到這組試用碼。")
            assert_trial_usable(trial)
            if consume:
                trial["used_count"] += 1
                if trial["used_count"] >= trial["max_uses"]:
                    trial["status"] = "used_up"
            self._write_all(rows)
            return serialize_trial(trial)

    def generate_trial_codes(self, count: int) -> list[dict]:
        with STORE_LOCK:
            rows = self._read_all()
            existing = {item["code"] for item in rows}
            created = []
            while len(created) < count:
                code = f"COATING-{secrets.token_hex(2).upper()}-{utc_now().year}"
                if code in existing:
                    continue
                trial = normalize_trial(
                    {
                        "code": code,
                        "created_at": iso_now(),
                        "activated_at": None,
                        "expires_at": None,
                        "max_uses": DEFAULT_MAX_USES,
                        "used_count": 0,
                        "status": "new",
                        "note": "Generated from admin panel",
                    }
                )
                rows.append(trial)
                existing.add(code)
                created.append(serialize_trial(trial))
            self._write_all(rows)
            return created

    def reset_trial_code(self, code: str) -> dict:
        with STORE_LOCK:
            rows = self._read_all()
            target = code.strip().upper()
            trial = next((item for item in rows if item["code"] == target), None)
            if not trial:
                raise ValueError("找不到要重設的試用碼。")
            trial["activated_at"] = None
            trial["expires_at"] = None
            trial["used_count"] = 0
            trial["status"] = "new"
            self._write_all(rows)
            return serialize_trial(trial)

    def status(self) -> dict:
        return {
            "backend": self.name,
            "ready": True,
            "detail": f"{self.spreadsheet_id}/{self.worksheet_name}",
        }


def create_trial_store():
    backend = os.environ.get("TRIAL_STORAGE_BACKEND", "auto").strip().lower() or "auto"
    google_requested = backend in {"auto", "google_sheets"}
    if google_requested:
        try:
            return GoogleSheetTrialStore()
        except Exception as exc:
            if backend == "google_sheets":
                raise
            os.environ["TRIAL_STORAGE_FALLBACK_REASON"] = str(exc)
    return LocalJsonTrialStore(TRIALS_FILE)


TRIAL_STORE = create_trial_store()


def build_user_prompt(payload: dict) -> str:
    inputs = payload["inputs"]
    pricing = payload["pricing"]
    ingredients = "\n".join(
        f"- {item['label']}: {format_currency(item['cost'])}/kg"
        for item in pricing["profile"]["ingredients"]
    )
    uv_line = f"- 抗 UV 助劑: {format_currency(pricing['uvCost'])}/kg\n" if pricing["uvCost"] else ""
    return f"""
請根據以下報價條件，產出繁體中文、專業但清楚、可對外測試的六段式報價建議。

請務必只輸出以下六段，標題格式固定：
1. 需求理解
2. 建議材料與製程
3. 成本試算
4. 售價建議
5. 談判與議價策略
6. 假設與限制

每一段請用 2-5 個重點，盡量精煉。不要加前言、不要加結語、不要使用 markdown code block。

案件輸入：
- 客戶應用：{inputs['application']}
- 客戶分級：{inputs['customerLabel']}
- 產品類型：{inputs['productLabel']}
- 目標功能：{inputs['targetSpec']}
- 訂單量：{inputs['orderQty']}
- 報價單位：{inputs['priceUnit']}
- 製程類型：{inputs['processLabel']}
- 需求描述：{inputs['requestText']}
- 是否需要抗 UV：{'是' if inputs['needUv'] else '否'}

已知成本基礎：
{ingredients}
{uv_line}- 製程能耗與工序：{format_currency(pricing['profile']['processCost'] + pricing['processMeta']['extra'])}/kg
- 人工攤提：{format_currency(pricing['processMeta']['labor'])}/kg
- 認證與管銷：{format_currency(pricing['processMeta']['admin'])}/kg
- 損耗後總成本：{format_currency(pricing['bufferedCost'])}/kg

已知報價基準：
- 目標毛利率：{round(pricing['margin'] * 100)}%
- 保守報價：{format_currency(pricing['conservativePrice'])}/{inputs['priceUnit']}
- 目標報價：{format_currency(pricing['targetPrice'])}/{inputs['priceUnit']}
- 策略報價：{format_currency(pricing['strategicPrice'])}/{inputs['priceUnit']}

請遵守以下規則：
- 不要虛構供應商或客戶名稱。
- 可以指出資料不足與風險。
- 成本試算與售價建議段落要引用上面提供的數字，不要自行大幅改寫。
- 談判策略要符合條件交換邏輯，例如訂單量、預付款、交期、長約。
""".strip()


SYSTEM_PROMPT = """
你是塗佈貼合產業的 AI 報價顧問，專長是把客戶詢價條件整理成可執行的報價建議。

你的工作重點：
- 用繁體中文回答。
- 兼顧業務報價、配方方向、製程風險與議價策略。
- 保持專業、具體、可操作。
- 不要假裝已驗證實驗結果；不確定時要明確標註假設與限制。
- 優先遵守使用者提供的成本、毛利與售價基準。
- 六段式輸出要穩定，方便前端直接顯示。
""".strip()


def extract_output_text(response_json: dict) -> str:
    if isinstance(response_json.get("output_text"), str):
        return response_json["output_text"]
    outputs = response_json.get("output", [])
    collected = []
    for item in outputs:
        for content in item.get("content", []):
            if content.get("type") == "output_text" and content.get("text"):
                collected.append(content["text"])
    return "\n".join(collected).strip()


def request_openai_quote(payload: dict) -> tuple[str, str]:
    api_key = os.environ.get("OPENAI_API_KEY")
    if not api_key:
        raise RuntimeError("Missing OPENAI_API_KEY. Please set it in .env or environment variables.")

    model = os.environ.get("OPENAI_MODEL", DEFAULT_MODEL)
    request_payload = {
        "model": model,
        # Keep reasoning lightweight to reduce latency on hosted free instances.
        "reasoning": {"effort": "low"},
        "input": [
            {"role": "developer", "content": SYSTEM_PROMPT},
            {"role": "user", "content": build_user_prompt(payload)},
        ],
    }

    req = request.Request(
        OPENAI_API_URL,
        data=json.dumps(request_payload).encode("utf-8"),
        headers={
            "Content-Type": "application/json",
            "Authorization": f"Bearer {api_key}",
        },
        method="POST",
    )

    try:
        with request.urlopen(req, timeout=90) as resp:
            response_json = json.loads(resp.read().decode("utf-8"))
    except error.HTTPError as exc:
        detail = exc.read().decode("utf-8", errors="replace") or str(exc)
        raise RuntimeError(f"OpenAI API error: {detail}") from exc
    except error.URLError as exc:
        raise RuntimeError(f"Network error while contacting OpenAI: {exc.reason}") from exc

    if response_json.get("error"):
        raise RuntimeError(f"OpenAI returned error payload: {response_json['error']}")

    output_text = extract_output_text(response_json)
    if not output_text:
        snippet = json.dumps(response_json, ensure_ascii=False)[:500]
        raise RuntimeError(f"OpenAI response did not contain output_text. Raw response: {snippet}")

    return model, output_text


class AppHandler(SimpleHTTPRequestHandler):
    def do_GET(self) -> None:
        parsed = parse.urlparse(self.path)
        if parsed.path == "/api/health":
            status = TRIAL_STORE.status()
            fallback_reason = os.environ.get("TRIAL_STORAGE_FALLBACK_REASON", "")
            self.respond_json(
                200,
                {
                    "ok": True,
                    "model": os.environ.get("OPENAI_MODEL", DEFAULT_MODEL),
                    "has_api_key": bool(os.environ.get("OPENAI_API_KEY")),
                    "trial_storage_backend": status["backend"],
                    "trial_storage_ready": status["ready"],
                    "trial_storage_detail": status["detail"],
                    "trial_storage_fallback_reason": fallback_reason,
                },
            )
            return
        if parsed.path == "/api/trials":
            self.respond_json(200, {"trials": TRIAL_STORE.list_trials()})
            return
        super().do_GET()

    def do_POST(self) -> None:
        if self.path == "/api/trial/validate":
            payload = self.read_json_body()
            if payload is None:
                return
            try:
                trial = TRIAL_STORE.validate_trial_code(payload.get("code", ""), consume=False)
            except ValueError as exc:
                self.respond_json(400, {"error": str(exc)})
                return
            self.respond_json(200, {"trial": trial})
            return

        if self.path == "/api/quote":
            payload = self.read_json_body()
            if payload is None:
                return
            trial_code = payload.get("trial_code", "")
            try:
                trial_preview = TRIAL_STORE.validate_trial_code(trial_code, consume=False)
            except ValueError as exc:
                self.respond_json(400, {"error": str(exc)})
                return

            try:
                model, output_text = request_openai_quote(payload)
            except RuntimeError as exc:
                self.respond_json(502, {"error": str(exc)})
                return
            except Exception as exc:
                traceback.print_exc()
                self.respond_json(500, {"error": f"Quote generation failed: {exc}"})
                return

            try:
                trial = TRIAL_STORE.validate_trial_code(trial_code, consume=True)
            except ValueError:
                trial = trial_preview

            self.respond_json(
                200,
                {
                    "model": model,
                    "output_text": output_text,
                    "trial": trial,
                },
            )
            return

        if self.path == "/api/trials/generate":
            payload = self.read_json_body()
            if payload is None:
                return
            count = int(payload.get("count", 10))
            count = max(1, min(count, 100))
            created = TRIAL_STORE.generate_trial_codes(count)
            self.respond_json(200, {"created": created})
            return

        if self.path == "/api/trials/reset":
            payload = self.read_json_body()
            if payload is None:
                return
            try:
                trial = TRIAL_STORE.reset_trial_code(payload.get("code", ""))
            except ValueError as exc:
                self.respond_json(400, {"error": str(exc)})
                return
            self.respond_json(200, {"trial": trial})
            return

        self.send_error(404, "Not found")

    def read_json_body(self) -> dict | None:
        content_length = int(self.headers.get("Content-Length", "0"))
        raw_body = self.rfile.read(content_length)
        try:
            return json.loads(raw_body.decode("utf-8"))
        except json.JSONDecodeError:
            self.respond_json(400, {"error": "Invalid JSON payload."})
            return None

    def respond_json(self, status_code: int, payload: dict) -> None:
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status_code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def end_headers(self) -> None:
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def translate_path(self, path: str) -> str:
        stripped = path.split("?", 1)[0].split("#", 1)[0]
        relative = stripped.lstrip("/") or "index.html"
        return str((ROOT / relative).resolve())


def main() -> None:
    host = os.environ.get("HOST", "0.0.0.0")
    port = int(os.environ.get("PORT", str(DEFAULT_PORT)))
    server = ThreadingHTTPServer((host, port), AppHandler)
    print(f"Serving on http://{host}:{port}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nServer stopped.")


if __name__ == "__main__":
    main()
