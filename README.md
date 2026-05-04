# PDF Tool

把多張掃描圖片與多個 PDF 在同一個畫面拖曳排序、加上自訂分隔頁，一鍵合併輸出成單一 A4 PDF 的桌面小工具。所有處理都在本機完成，檔案不上傳。

---

## 主要功能

- **圖片轉 PDF**：JPG / PNG / GIF / BMP / WebP，每張圖一頁
- **PDF 合併**：載入多個 PDF，每一頁變成獨立縮圖卡可獨立排序、刪除
- **混合排序**：圖片頁與 PDF 頁可任意交錯
- **加密 PDF 支援**：偵測到加密檔自動跳出密碼框，可重試/略過
- **自訂分隔頁**：輸入標題文字（支援中文），自動排版成 A4 置中
- **多選操作**：Shift 範圍選、Ctrl 切換、Ctrl+A 全選、Delete 批次刪除、批次拖曳
- **拖曳近邊緣自動捲動**：頁面很多也好操作
- **統一 A4 直式輸出 + JPEG 壓縮**：適合掃描文件，輸出檔案大小可控

---

## 系統需求

- Windows 10 / 11 (x64)

---

## 安裝（使用者）

下載 `dist/` 內任一版本：

| 檔名 | 用途 |
|---|---|
| `PDF Tool Setup 1.0.0.exe` | 安裝版，會在開始選單建立捷徑 |
| `PDF Tool 1.0.0.exe` | 免安裝版，雙擊即用，可放到隨身碟 |

> 第一次執行 Windows SmartScreen 會跳警告（因為 .exe 未做數位簽章）。點「**其他資訊**」→「**仍要執行**」即可。

---

## 使用方式

1. 點工具列「**+ 新增圖片 / PDF**」或直接把檔案**拖進視窗**
2. （選擇性）點「**+ 分隔頁**」加入 A4 標題分隔頁
3. 拖曳每張縮圖卡調整輸出順序
4. 點「**輸出 PDF →**」，選存檔位置即完成

### 鍵盤 / 滑鼠快捷

| 操作 | 動作 |
|---|---|
| 單擊 tile | 選取單張 |
| Shift + 單擊 | 範圍選取 |
| Ctrl + 單擊 | 切換單張選取（加選 / 取消） |
| Ctrl + A | 全選 |
| Delete / Backspace | 刪除選取的全部 tile |
| Esc | 取消選取 |
| 雙擊分隔頁 tile | 編輯標題 |
| 拖曳被選中的 tile | 一次搬移多張 |

---

## 隱私

- 純本機程式，**不連網、不上傳**任何檔案
- 加密 PDF 的密碼只暫存於記憶體，關閉視窗即清除
- 輸出的 PDF 為**未加密**檔案

---

## 開發 / 自行建置

```bash
npm install        # 安裝相依套件
npm start          # 開發模式啟動
npm run dist       # 打包成 Windows 安裝版 + 免安裝版（產物在 dist/）
```

第一次執行 `npm run dist` 會從網路下載 Windows 用 Electron runtime（約 100 MB），存於 `%LOCALAPPDATA%\electron-builder\Cache`，後續打包走快取。

### 技術棧

| 元件 | 用途 |
|---|---|
| [Electron](https://www.electronjs.org/) | 桌面殼 |
| [pdf-lib](https://github.com/Hopding/pdf-lib) | PDF 產生 / 合併 |
| [pdf.js](https://mozilla.github.io/pdf.js/) | PDF 縮圖渲染、加密 PDF 解析 |
| [SortableJS](https://github.com/SortableJS/Sortable) | 拖曳排序、多選、自動捲動 |
| Canvas API | 圖片壓縮、分隔頁文字渲染 |

### 檔案結構

```
pdf-tool/
├── package.json          # electron-builder 設定 + 依賴
├── main.js               # Electron main process（save dialog）
├── preload.js            # contextBridge IPC 橋接
├── renderer/
│   ├── index.html        # UI 結構
│   ├── styles.css        # 樣式
│   └── app.js            # 全部互動 + PDF 產生邏輯
└── dist/                 # 打包產物（git 忽略）
```

---

## 已知限制

- **加密 PDF**：解鎖後該檔的頁面會以 **200 DPI 點陣化**嵌入（文字無法選取，檔案稍大），這是 pdf-lib 不支援讀取加密 PDF 的限制
- **分隔頁標題**：以圖片形式嵌入，無法在 PDF 內選取/搜尋
- **無程式碼簽章**：未簽章的 .exe 第一次執行會被 SmartScreen 警告
- **無 OCR / 影像增強**：不做去歪斜、二值化、文字辨識

---

## 版本

**v1.0.0** — 首次發布
