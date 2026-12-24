# 讀經計畫與每日完成

> 狀態：0.5.22 程式碼｜平台：Android、iOS（差異見「平台差異」）｜2026-10-01 核對

## 一句話

App 每天顯示當天該讀的經文段落，讀完按一下就完成打卡並計分；錯過的日子七天內都還能補登，換手機或斷線也不會遺失完成記錄。

## 從哪裡進

- 底部導覽「讀經」分頁（`app/(tabs)/reader.tsx`）：App 開啟後預設就落在這一頁。
- 「積分」分頁「個人」的讀經月曆卡片 (`src/ui/gamification/ReadingCalendarCard.tsx`)，可以另外選一天查看或補登；兩顆完成鈕在積分「自己」最上面的當天卡，跟著月曆選的那天 (見 [points.md](points.md))：左邊金色「完成今日靈修」、右邊綠色「完成今日讀經」。
- 讀經頁「靈修」分頁的金色鈕也能打勾靈修 (見 [reader.md](reader.md))。

## 功能一覽

| 功能 | 使用者看到什麼 |
|---|---|
| 開啟日期 | 打開 App 落在「今天」（在計畫月份範圍內時），若今天不在計畫月份範圍內就落在計畫最早或最晚一天 |
| 讀經器日期列 ‹ › | 頂部一行日期，寫著「今天‧9/30（三）」；左右箭頭只能跳到有排定讀經的日子，跳不動就變灰 |
| 當日章節 chips | 日期列下方一排小標籤，每個代表當天的一段經文，點哪個看哪個 |
| 完成打卡 | 讀經器右下角一個圓圈按鈕，按下去變成勾勾；讀完當天最後一段時圓圈會展開顯示「完成今日讀經」字樣 |
| 補登期限 | 今天以及回溯 6 個台北日曆天（共 7 天）內都能打卡；超過就鎖住，只能繼續閱讀，不能打卡 |
| 撤銷完成 | 按已完成的勾勾會先跳出確認對話框，確認後才撤銷，積分也會一併收回 |
| 積分月曆 | 積分頁「個人」月曆格，綠色是完成的日子，深色是今天，外框是目前選取的日子；讀了靈修的日子日期下面標金色「靈修」 |
| 兩顆完成鍵 | 積分最上面的當天卡，左金色「完成今日靈修」、右綠色「完成今日讀經」；完成後變白底、圓圈填色打勾 |
| 靈修打勾 | 補登期限和讀經一樣 (今天和前 6 天)；不加積分，也不進團體統計 |
| 跨手機完成 | 在另一支手機完成的日子，這支手機也顯示「已完成」，但沒有可以撤銷的按鈕 |
| 離線完成 | 沒有網路時完成一樣會先記住，畫面顯示「等待同步」，恢復連線後自動送出 |
| 整份讀經計畫清單 | 按月份看全部讀經日，今天標底色、讀完打 ✓；點一天就去讀 |

## 資料更新 (2026-10-19)

- 讀經器與積分月曆共用成功讀回的後端讀經表；每個已讀取範圍都完整替換，包含更正經文、新增日期與刪除日期。後端尚未讀取成功的範圍用內建表；刷新失敗保留上次成功的表。整份計畫打開時逐月更新清單，不把刪除的日期補回來；整個月被刪空仍保留重讀範圍，之後後端補回日期也會看到。
- 讀經器回到前景或重新顯示時讀回完成狀態；積分頁的月曆範圍也更新同一份本機紀錄。另一支手機完成/撤銷後會跟上；尚未同步的本機操作優先，不被讀取回覆蓋掉；切去月曆另一個日期，原日期的待同步完成也保留。
- 靈修葉子在回到前景、切回讀經頁時重讀，第一次失敗也會在下一次可見事件重試；積分頁修改後，切回讀經頁就一致。
- 台北跨日後，回到前景/重新顯示讀經頁時，自動日期移到今天。手選的歷史日期保留；經文與靈修朗讀中跨日都先保留，暫停仍保留，相關朗讀都結束後才移動；即使已跨過內建表末日，也換到實際今天並查該月。積分頁在同樣入口更新「今天」與團體今日人數。
- 不用計時器重讀。相同登入與日期範圍的同時讀取共用請求；積分月曆的完成圈直接使用該頁已讀回的答案，不另外再問一次。

## 行為規格

### 讀經計畫的內容
來源：`src/domain/readingPlanImport.ts`

- 9 月的內容是既有資料（`data/september-2026.json`），10 月起讀教會 Excel 表（`data/source/2026-reading-plan-cells.json`），1 月到 8 月不含在計畫內，因為 App 上線前就已經讀過（`buildReadingPlan2026`，`readingPlanImport.ts:82-107`）。
- 每天的內容是「溫故」「知新」與詩篇三行合併成的一份經文清單；「安息」與空白格不會排進計畫，所以安息日這天沒有排定讀經（`planDaysFromCells`，`readingPlanImport.ts:62-67`）。
- 2027 全年接在後面（`data/source/2027-reading-plan-cells.json`，光佑 2026-12-24 給的表），週一到週六每天一段，共 313 天。「整份讀經計畫」只列今年，12 月時多列明年 1 月；「一起讀完一卷書」每年重新算。
- 詩篇 119 篇照教會原表格：10/15 讀 89-176 節，10/16 讀 1-88 節，跟傳道當天靈修的「讀經」一致。這兩天的修訂版本是 3（`REVISED_DAYS`，`readingPlanImport.ts`）：後端只用版本更高的資料取代已存的那天，所以存著 9/29 更正 (版本 2) 的後端重啟後會換回表格的順序。不顯示任何更正說明。
- 計畫的 planId 固定是 `church-2026-09`：完成記錄、積分都用這個 id 記帳，即使實際內容已經是 10 月以後的表（`readingPlanImport.ts:83-86`）。

### App 開啟時看到哪一天
來源：`src/domain/calendar.ts`（`getInitialReadingDate`，`calendar.ts:79-86`）

- 今天落在計畫涵蓋的月份內：直接開在今天，不論那天有沒有排定讀經（安息日仍會開在當天，只是顯示「沒有排定讀經」）。
- 今天比計畫第一個月更早：開在計畫的第一天。
- 今天比計畫最後一個月更晚：開在計畫最後一天。

### 讀經器日期列 ‹ ›
來源：`src/ui/FullscreenReaderLayout.tsx:266-281`（沿用 `src/ui/ReadingDateNavigator.tsx` 的日期文字格式化）

- 中間顯示「今天‧9/30（三）」（今天）或「10/1（四）」（非今天）（`formatReadingDateHeader`，`ReadingDateNavigator.tsx:17-20`）。
- 日期旁有小 ▾，點日期就打開「整份讀經計畫」，不會在打開清單時更換章節或停止朗讀。
- 左右箭頭只能跳到上一個/下一個「有排定讀經」的日子（`getAdjacentScheduledDates`，`calendar.ts:88-93`）；沒有更早或更晚的排定日時，箭頭變灰、按不動。
- 手機夠寬時箭頭旁邊會多顯示日期文字（例如「‹ 9/29」），太窄時只顯示箭頭本身（`showAdjacentDateLabels`，`FullscreenReaderLayout.tsx:220-224`）。

### 當日章節 chips
來源：`FullscreenReaderLayout.tsx:282-297`

- 每個排定的段落各一個 chip，用書卷簡稱加章數顯示（如「詩106」「多1」），跟 `docs/design/reader-page.md` §2「章節寫法」一致，點哪個就切到哪個段落，目前所在的段落是實心樣式。
- 目前讀的內容不在當天排定範圍內（自由閱讀）時，前面多一個「自由 ⋯」的 chip。
- 當天沒有排定讀經時，chips 區顯示提示文字：「這一天沒有排定讀經。{日期}仍可自由閱讀。」（`noPlanMessage`，`app/(tabs)/reader.tsx:391`）。

### 完成打卡的規則
來源：`src/domain/completion.ts`、`src/services/completionController.ts`、`src/services/useCompletionController.ts`、`server/gamification.ts`（`mutateCompletion`，`gamification.ts:785-851`）

- 完成一天得 1 分（`GAMIFICATION_POINT_AMOUNT = 1`，`gamification.ts:29`），同一天只會有一份有效得分。
- 只能在「今天以及回溯 6 個台北日曆天」的補登期限內打卡或撤銷，共 7 天（`COMPLETION_WINDOW_DAYS = 7`，`src/domain/gamificationV1.ts:2`，`isWithinCompletionWindow`）；超過期限，讀經器按鈕顯示「超過補登期限」且按不動，積分月曆顯示「已超過 7 天，不能補登」。
- 沒有排定讀經的日子（例如安息日）不能打卡：讀經器顯示「無排定讀經」。
- 未登入不能打卡：讀經器顯示「登入後完成」。
- 讀完當天最後一段（章節結尾）時，完成圓圈會展開成一個寫著「完成今日讀經」的按鈕，方便直接點下去（`completionExpanded`，`FullscreenReaderLayout.tsx:234`）。
- 撤銷完成前一定會先跳出確認對話框「確定撤銷 {日期} 的完成？這一天的積分會一併撤回。」，按「撤銷」才會真正撤銷（`completionController.ts:338`、`useCompletionController.ts:157-160`）。
- 如果那一天的積分已經被兌換獎品用掉，伺服器會拒絕撤銷（後端只在還有足夠可兌換餘額時才允許撤回，`POINTS_ALREADY_SPENT`，`gamification.ts:825`）；使用者端會看到撤銷沒有生效並保留同步錯誤提示。
- 在另一支手機完成的日子，讀回後建立可對帳的本機紀錄，顯示已完成；撤銷仍需確認，並由後端檢查期限與可兌換餘額。

### 離線與同步失敗
來源：`src/storage/outbox.ts`、`src/services/outboxRecovery.ts`

- 完成或撤銷一律先寫進本機資料庫再嘗試送出：沒有網路或送出失敗時，畫面顯示「已記錄，等待同步」，按鈕仍是完成勾勾但標成待同步狀態（`SyncStatus = 'PENDING_SAVE'`，`completion.ts:3`）。
- App 回到前景（從背景切回、或重新打開）時會自動重送一次；持續失敗時以 10 秒起、每次加倍、最多 60 秒的間隔背景重試（`createOutboxRecoveryController`，`outboxRecovery.ts:56-92`）。
- 每次送出最多等 10 秒（`saveCompletion`，`apiClient.ts`）。換網路後連線半開、伺服器一直沒回時，這次算送出失敗，照上面的間隔重送同一筆（同一個 operation ID，伺服器不會重複加分）；沒有上限時 Android 會一直等，後面的重送全被擋住，要關掉 App 重開才會再送（2026-11-07 修，A18）。
- 同步一直失敗但本機仍有紀錄時，按鈕標成「重試同步完成記錄」，可以手動再按一次觸發重送（`buildCompletionTodayButtonModel`，`CompletionTodayButton.tsx:22-38`）。
- 完全無法重送（沒有待送出的紀錄卻標成失敗）時，按鈕鎖住並顯示「完成記錄未同步，無法重試」。
- 加分只會在伺服器確認同步成功後才顯示：「+1 分　完成今日讀經了！」的提示會淡入、停留約 1.75 秒、淡出（`CompletionAwardFeedback.tsx:7-11,29-41`）；同步中則顯示「已記錄，等待同步。同步成功後才會顯示加分。」

### 跨手機同一天
來源：`src/services/completionController.ts`、`app/(tabs)/progress.tsx:504-524`

- 另一支手機完成或撤銷同一天後，這支手機在回到前景、切回讀經/積分頁時重讀後端答案。完成紀錄依 revision 對帳，本機待同步意圖保留。
- 同一裝置完成/撤銷後的確認事件只在畫面「當時在前景且對得上同一登入」才會送達；不在前景時，事件會保留最多 5 秒等下一次畫面出現再補送（`COMPLETION_EVENT_BRIDGE_TTL_MS = 5000`，`completionController.ts:21`），過了 5 秒就不再補送，改由下次開啟該日期時的一般讀取取得最新狀態。

### 積分頁的讀經月曆
來源：`src/ui/gamification/ReadingCalendarCard.tsx`、`src/ui/gamification/readingCalendarModel.ts`

- 月曆以週日為第一欄（`monthCells`，`readingCalendarModel.ts:86-91`，2026-09-27 決定）。
- 每一天的狀態只有五種：`open`（可以打卡）、`completed`（已完成，綠色）、`expired`（超過期限）、`rest`（這天沒有讀經）、`future`（還沒到）（`dayState`，`readingCalendarModel.ts:55-60`）。
- 先判斷有沒有排定讀經：未來的安息日也顯示「這天沒有讀經」，不會叫人當天回來打卡。未來日期的格子淡化，但被選取的格子恢復清楚的文字與選取框。
- 有讀經的日子一律顯示日期與經文，包含未來與過期日期；日期右邊可點「整份計畫 ›」打開共用清單。選到 `expired`/`rest`/`future` 時保留原本說明，不出現完成按鈕：
  - 超過期限：「{日期}已超過 7 天，不能補登」
  - 沒有讀經：「{日期}這天沒有讀經」
  - 還沒到：「{日期}還沒到，當天再來打卡」
- 預設選取的日子：今天有排定讀經就選今天；否則往前找 7 天內最近一個「有排定但還沒完成」的日子；再找不到就還是選今天（`defaultSelectedDate`，`readingCalendarModel.ts:70-83`）。
- 月份導覽箭頭只能翻到計畫實際涵蓋的月份範圍內（`app/(tabs)/progress.tsx:561-562`）。
- 沒有讀經的日子只顯示原本說明與清單入口，不顯示不存在的經文；月曆和清單都不顯示計畫更正說明。

### 靈修打勾與兩顆完成鍵
來源：`src/ui/gamification/DevotionTodayButton.tsx`、`src/ui/CompletionTodayButton.tsx`、`src/ui/DayActionButton.tsx`、`server/devotionProgress.ts` (`/api/me/devotions`)

- 當天卡裡兩顆一樣大的綠色鈕並排：左邊靈修 (葉子)、右邊讀經 (封面有十字、闔上的聖經)。還沒完成是白底、1.5px 深綠框、深綠字和圖示；完成後整顆深綠底、白字白圖示，靈修長出新葉，讀經的聖經打開、發出五道光。
- 靈修鈕的字：選今天是「完成今日靈修」，完成後「今日靈修已完成」；選前幾天是「我已讀了靈修」，完成後「這天靈修已完成」。
- 靈修打勾的補登期限跟讀經一樣 (今天和前 6 天，`isWithinCompletionWindow`)；超過期限、未來日期或還在送出時按不動。再按一次已完成的鈕就取消，不用確認 (沒有積分要收回)。
- 按下先在畫面上變成完成，伺服器失敗就改回原狀；成功後「總積分/每月」圖的金色虛線跟著更新。
- 讀了靈修的日子，月曆日期下面多一行金色小字「靈修」；月曆下方圖例寫「讀完經文」和「靈修＝那天也讀了靈修」。
- 靈修存在伺服器另一張表 (`devotion_completions`)，跟讀經完成分開，任何算積分的地方都讀不到它。後端還沒有這個功能 (回 404) 時，月曆不標靈修，按鈕送出會失敗並改回原狀。

### 整份讀經計畫清單

- 兩個入口使用同一個 `src/ui/ReadingPlanSheet.tsx`：讀經頁點日期；積分月曆選取日期旁的「整份計畫 ›」。
- 標題「整份讀經計畫」；副標由實際計畫和完成記錄計算，例如「9/1–12/31，共 105 天，已讀 14 天」。依月份分段，每列是日期/經文/完成 ✓；今天另有底色與「今天」。
- 打開時依實際排版位置捲到今天，只定位一次，後續手動捲動不被拉回。今天沒有讀經時落在下一個讀經日；計畫範圍外落在最近的一端。
- 點任一天關閉清單並開到那天；從積分入口選日期時切到讀經頁。此操作不打卡，也不改變補登期限。
- 頂端把手與標題周圍可往下拖，面板跟著手指移動；超過面板高度四分之一，或明確往下快滑時關閉，小幅拖曳則回彈。拖清單內容只捲動日期，不關閉面板。「關閉」、點外側及 Android 返回鍵也可關閉。
- 打開時一次讀取各月的完成記錄（符合既有 API 62 天範圍上限），關閉時不讀取、不輪詢。本機待同步/失敗的完成意圖優先於遠端；其餘使用較新的修訂。
- 離線時仍可看完整內建計畫與手機上的完成記錄，會顯示「尚未連上更新，先顯示這支手機的完成記錄。」。換帳號或關閉清單後的舊回應不會更新目前畫面。

## 決定（為什麼這樣做）

- 看過的資料要跟上：回到前景、切回頁面時重讀，不用計時器 (維護者 2026-10-19)。

- **讀經進度跟傳道一致，不自己更正教會表格**：全教會跟著傳道當天的靈修讀同一段，表格看起來怪也照表格。(維護者 2026-10-16：傳道 10/15 讀 119:89-176、10/16 讀 119:1-88，跟 App 剛好相反)
- **已被取代 (2026-10-16)：詩篇 119 前後段對調**：9/29 認為表格把 10/15、10/16 排反而對調，結果跟傳道不一致，改採上一條。
- **靈修在左、讀經在右，完成才填滿深綠**：與讀經器順序、圖示與狀態一致；積分頁未完成是白底 1.5px 深綠框，完成後白字，聖經打開發光、葉子長新葉。靈修仍不加積分。(維護者 2026-10-14)
- **讀經圖示是「闔上的聖經 (十字) → 打開發光」**：取自詩篇 119:130「你的言語一解開，就發出亮光」；跟靈修葉子「長出新葉」一樣，完成是同一個東西起了變化，不是多加一個記號；光照著葉子，兩顆並排是同一個故事。取代原本「打開的書 → 闔上 (書籤帶)」。(維護者 2026-10-14，從 K1 到 K5 幾個光的方案中選 K1)
- **按完成今日讀經不跳靈修**：自己讀完的人不受接續朗讀設定影響。(維護者 2026-10-14)
- **金色只保留月曆日期下靈修標記與圖表靈修虛線**：完成按鈕統一深綠。(維護者 2026-10-14)

**刻意不做：**

- **不顯示讀經計畫的更正說明**：保留更正後的經文順序，日期列、月曆、清單都不再加入說明小字，因為維護者認為「刪掉註解，不太重要」 (維護者 2026-09-30)。
- **清單兩個入口共用一個元件**：讀經頁與積分月曆都用 `ReadingPlanSheet`，只維護一處，日期與完成記錄也從同一份計畫取得。（維護者 2026-09-30 決定）
- **上緣把手必須能下拉關閉，內容區維持捲動**：把手不只作為裝飾，與其他底部面板共用拖曳判斷及回彈程式；保留清單原有版面。（維護者 2026-09-30 確認）

- **完成打卡是整天手動確認一次，不逐章打勾**：即使一天排了好幾段經文，完成的判定與得分都只在按下「完成今日讀經」那一刻發生一次。（來源：[../design/reader-page.md](../design/reader-page.md) §2 已定案「完成」）
- **換日期與換章分開**：換日期用頁首箭頭或整份計畫清單；最後一段的「繼續讀」不會跳到明天。原本「只用頁首箭頭」已由 2026-09-30 的清單決定取代。（來源：[../design/reader-page.md](../design/reader-page.md) §2 已定案「日期」）
- **超過 7 天補登期限後不能再打卡或撤銷，但經文本身仍可以自由閱讀**：期限只鎖積分，不鎖內容。（來源：[../design/reading-gamification-v1.md](../design/reading-gamification-v1.md) §1.1 CL05）

- **完成一天固定得 1 分，同一人同一天最多一份有效得分**：不會因為那天讀了好幾段就重複給分。（來源：[../design/reading-gamification-v1.md](../design/reading-gamification-v1.md) §1.1 CL04）
- **已經被兌換用掉的積分不能撤銷讀經完成**：伺服器只在還有足夠可兌換餘額時才允許撤回打卡，避免餘額變成負的；畫面會顯示「這筆積分已用於兌換，請聯絡維護者處理。」。（來源：[../design/reading-gamification-v1.md](../design/reading-gamification-v1.md) §3.5）

- **積分頁月曆以週日為第一欄**：維護者 2026-09-27 指定，原因沒有記錄。（來源：`src/ui/gamification/readingCalendarModel.ts:85` 註解）
- **已被取代 (2026-10-14)：金色靈修與完成後白底打勾**：改採下方同樣綠色、完成才填滿的決定。(維護者 2026-10-14)
- **取消靈修打勾不用確認**：沒有積分要收回，不需要讀經撤銷那樣的確認對話框。(實作 2026-10-14，依「靈修不算分」的決定)

- **整份計畫入口沿用讀經頁日期**：挑日子讀經本來就在這裡做，因此點日期開清單；積分月曆的另一個入口仍共用同一份清單 (維護者 2026-09-30)。

## 平台差異

此區塊（讀經計畫、日期列、章節 chips、完成打卡、離線同步、積分月曆）是 Android、iOS 共用的同一份程式碼與畫面，沒有已知的平台差異（`AGENTS.md`「兩個平台一起改」）。

## 資料與後端

- 讀經計畫存在後端 `reading_days` 表（`task_date`、`plan_id`、`references_json`、`source_revision`、`source_digest`），每次啟動時只會把「日期還沒有」或「修訂版本比資料庫新」的日子寫進去，不會覆蓋已存在且版本相同或更新的資料（`syncReadingDays`、`seedReadingDays`，`server/gamification.ts:247-302`）。App 內建的預設清單即 `defaultReadingDays()`（`gamification.ts:285-287`）。
- 完成記錄同時存在手機本機資料庫與伺服器，兩邊用同一份表結構（`member_id`、`plan_id`、`task_date`、`status`、`revision`、`sync_status`、`last_operation_id`），定義在 `src/storage/schema.ts`（`LOCAL_SCHEMA`），伺服器建庫時也套用同一份 schema（`server/db.ts:4,48`）。這是離線寫入之後能原樣送到伺服器確認的基礎。
- 每次完成或撤銷都帶一個獨一無二的 `operationId`：伺服器用它避免同一個操作被重複計分或重複扣分（idempotent），並用 `expectedRevision` 偵測「這支手機看到的版本」跟「伺服器目前版本」是否一致，避免兩支手機同時改到同一天造成衝突（`mutateCompletion`，`server/gamification.ts:785-851`）。
- 積分實際上是三份資料算出來的：`daily_point_entitlements`（誰在哪天有效得分）、`wallet_entries`（可兌換餘額的加減記錄）、以及仍保留但已不是計分依據的舊表 `point_events`（只為相容舊版 App/舊報表而繼續寫入，`gamification.ts:840`）。

## 守住它的測試

| 測試檔 | 內容 |
|---|---|
| `tests/domain/calendar.test.ts` | 讀經計畫的日期查找、月份範圍、開啟日期規則 |
| `tests/domain/completion.test.ts` | 完成/撤銷的狀態機（APPLIED、IDEMPOTENT_REPLAY、CONFLICT） |
| `tests/domain/readingPlan2026.test.ts` | 2026 計畫合併（9 月資料＋10 月表）、跟表格一致、詩119 兩天的版本 3 讓後端換回表格順序 |
| `tests/integration/completionFlow.test.ts` | 完成打卡從畫面到伺服器的端到端流程 |
| `tests/server/completions.test.ts` | 後端完成 API（補登期限、衝突、重放）規則 |
| `tests/services/completionController.test.ts` | 完成/撤銷控制器的核心邏輯 |
| `tests/services/completionAwardBridge.test.ts` | 加分事件跨畫面（讀經器/積分頁）遞送與逾時規則 |
| `tests/services/completionControllerReminder.test.ts` | 完成打卡與讀經提醒排程的互動 |
| `tests/services/reminderCompletion.test.ts` | 完成後對應提醒的調整 |
| `tests/ui/completionAwardFeedback.test.ts` | 加分提示的文字與動畫時序 |
| `tests/ui/completionFeedback.test.ts` | 完成/撤銷提示列文字與按鈕 |
| `tests/ui/completionProfileSync.test.ts` | 完成事件同步進積分頁面的總積分/餘額 |
| `tests/ui/completionTodayButton.test.ts` | 完成按鈕在各種狀態下的文字與是否可按 |
| `tests/ui/readingDateNavigator.test.ts` | 日期列文字格式化與跳頁邏輯 |
| `tests/ui/readingSessionDynamic.test.ts` | 讀經 session store（選取日期、外部跳轉） |
| `tests/ui/readingTaskCard.test.ts` | 舊版讀經卡片元件（`ReadingTaskCard`） |
| `tests/ui/readingCalendar.test.ts` | 積分頁讀經月曆模型（狀態、預設選取日） |
| `tests/ui/progressCalendar.test.ts` | 積分頁月曆卡片畫面 |
| `tests/ui/readingPlanSheet.test.ts` | 105 天分月、完成勾選與計數、今天定位、選日期、離線、關閉時沒有請求 |
| `tests/ui/fullscreenReaderLayout.test.ts` | 讀經器整頁版面：日期列、章節 chips、完成按鈕展開 |
| `tests/storage/outbox.test.ts` | 離線佇列的送出、失敗中止規則 |
| `tests/services/outboxRecovery.test.ts` | 背景重試退避（10 秒起，加倍到 60 秒） |
| `tests/services/useOutboxRecovery.test.ts` | App 回前景時掛上重試的 hook |

## 相關文件

- `docs/design/reading-gamification-v1.md`：積分/獎品/好友原始設計規格（含讀經完成計分規則 CL04、CL05），只看資料模型與 API 細節，不要照抄成現況——實際功能已多出社群進度等 v1 沒有的部分（詳見 `points.md`）。
- `docs/superpowers/plans/2026-09-29-ios-parity*.md`：iOS 移植計畫。

## 已知限制與待辦

- 使徒行傳 7:30 在計畫裡沒有排到（表裡是 `ACT.7.1-29` 接 `ACT.7.31-60`），疑似教會原始表格的筆誤，待教會確認。
- `src/ui/ReadingDateNavigator.tsx` 匯出的 `ReadingDateNavigator` 元件本身目前沒有在任何畫面上以元件形式渲染——讀經器用的是同檔案的日期文字格式化函式自行畫日期列（見上方「讀經器日期列」）。是否要改回直接用這個元件、或移除未使用的元件本身，待技術決定。
- `src/ui/completionFeedback.tsx` 的 `CompletionFeedback` 元件與 `src/ui/ReadingTaskCard.tsx` 內建的（另一個同名）完成提示，目前都沒有被任何現行畫面使用；讀經器與積分頁用的是各自內建的完成提示（`CompletionAwardFeedback`/inline 訊息）。

