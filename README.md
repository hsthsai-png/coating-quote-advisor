# 塗佈貼合 AI 報價顧問 MVP

這個專案現在是一版可本機測試的 MVP，已包含：

- OpenAI API 串接
- 六段式報價建議
- 成本與售價試算
- 試用碼驗證
- 7 天試用期限
- 使用次數扣減與本機持久化
- 試用碼管理清單
- 批次新增與重設試用碼
- 可切換 Google Sheet / 本機 JSON 作為試用碼儲存

## 檔案

- `index.html`: 主畫面
- `styles.css`: 視覺樣式
- `app.js`: 前端互動、表單與 AI 呼叫
- `server.py`: 本機伺服器、OpenAI 代理、試用碼管理
- `trial_codes.json`: 試用碼資料，首次啟動會自動建立
- `.env.example`: 環境變數範本

## 環境設定

建議先建立專案自己的 `.env`：

```text
OPENAI_API_KEY=你的金鑰
OPENAI_MODEL=gpt-5
PORT=8000
TRIAL_DAYS=7
```

若專案目錄沒有 `.env`，程式會退回讀取：

`d:\AI Project\Textile_weekly_agent\.env`

## 試用碼儲存

預設 `TRIAL_STORAGE_BACKEND=auto`：

- 若已安裝 `gspread` / `google-auth`，且 Google Sheet 相關設定完整，就使用 Google Sheet
- 否則自動退回本機 `trial_codes.json`

可用設定：

```text
TRIAL_STORAGE_BACKEND=auto
GOOGLE_SHEETS_SPREADSHEET_ID=
GOOGLE_SHEETS_WORKSHEET=TrialCodes
GOOGLE_SHEETS_CREDENTIALS_FILE=
```

如果你想強制只用 Google Sheet，可把 `TRIAL_STORAGE_BACKEND` 設為 `google_sheets`。

## 啟動

```powershell
python server.py
```

再打開：

```text
http://localhost:8000
```

## 預設試用碼

首次啟動時，會自動建立 `trial_codes.json`，並包含：

```text
COATING-DEMO-2026
```

預設規則：

- 7 天內有效
- 最多 30 次 AI 分析
- 第一次驗證時自動啟用

## 健康檢查

可在瀏覽器或工具打：

```text
/api/health
```

會看到目前模型與 API key 是否已載入。
也會看到目前試用碼儲存層是 `google_sheets` 還是 `local_json`。

## 管理功能

頁面下方已提供簡單管理面，可直接：

- 查看所有試用碼
- 批次新增 10 組試用碼
- 重設單一試用碼

也可透過 API：

- `GET /api/trials`
- `POST /api/trials/generate`
- `POST /api/trials/reset`

## 目前限制

- 試用碼資料目前存在本機 `trial_codes.json`
- 尚未接 Google Sheet
- 尚未接正式申請表與 Email 發碼
- 尚未做多人登入或管理後台

## 下一步建議

1. 把試用碼改接 Google Sheet。
2. 補上試用申請表與發碼流程。
3. 為不同產品類型微調 prompt。
4. 追加管理頁，查看哪些試用碼已啟用與剩餘次數。

## 快速上網

目前這個專案最省事的方式是用 Render。

專案已經補好：

- `requirements.txt`
- `render.yaml`
- `/api/health` 健康檢查
- `HOST=0.0.0.0` 相容雲端部署

### Render 佈署步驟

1. 把這個資料夾推到 GitHub。
2. 到 Render 建立新的 Web Service。
3. 選你的 repo。
4. 若 Render 偵測到 `render.yaml`，直接套用即可。
5. 在 Render 後台填入環境變數：

```text
OPENAI_API_KEY=你的金鑰
OPENAI_MODEL=gpt-5
TRIAL_STORAGE_BACKEND=auto
```

若要直接用 Google Sheet，再加：

```text
GOOGLE_SHEETS_SPREADSHEET_ID=你的 Sheet ID
GOOGLE_SHEETS_WORKSHEET=TrialCodes
GOOGLE_SHEETS_CREDENTIALS_JSON=service account json 內容
```

### 目前建議

- 想最快先上線：先用 `local_json`
- 想正式發第一批試用碼：再補 Google Sheet

Render 官方文件：

- Web Services: https://render.com/docs/web-services/
- Deploys: https://render.com/docs/deploys
