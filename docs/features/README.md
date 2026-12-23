# 竹科聖經功能清單

> 使用者看得到的每個功能都在這裡有一列，詳細行為看「規格」欄的檔案。
> 依據：0.5.22 程式碼，2026-10-01 核對；正式成品與發布驗收另外綁定。
> **新增或改變功能的 PR，同一個 PR 更新這份清單和對應的規格**（規則在 [`AGENTS.md`](../../AGENTS.md)，守衛測試 `tests/tools/featureDocs.test.ts`）。

## 規格檔

| 檔案 | 範圍 |
|---|---|
| [announcements.md](announcements.md) | 公告分頁：主堂｜青年、地址列、下次聚會、服事、報名狀況、講道紀錄、常設資訊、主堂週刊 |
| [reader.md](reader.md) | 讀經頁：版面與沉浸模式、靈修分頁與接續靈修、譯本、字體、經節複製、預先載入、閱讀位置、載入失敗與重試 |
| [narration.md](narration.md) | 朗讀：播放、速度、接續讀經、背景播放、朗讀跟著走 (靈修朗讀見 reader.md) |
| [reading-plan.md](reading-plan.md) | 讀經計畫與每日完成：開啟日期、日期列、整份計畫清單、當日章節、完成打卡、靈修打勾、補登、撤銷、積分月曆 |
| [points.md](points.md) | 積分與社群：團體 (青年一起讀經、團體獎)、個人 (月曆、積分圖、目標獎品)、好友、全體 (管理)、兌換 |
| [quiz.md](quiz.md) | 答題分頁 (教會 Google 表單)、每天的表單網址、加入頁與選填邀請碼、測試者名單 |
| [reminders.md](reminders.md) | 讀經提醒與推播 |
| [account.md](account.md) | Google/Apple 登入 (含開機分流與登入中斷提示)、帳戶頁、青年/主堂、永久刪除帳號、登出、App 更新提示 |

## 公告

| 功能 | 一句話 | 從哪裡進 | 平台 | 規格 |
|---|---|---|---|---|
| 下次聚會 | 左邊深色日期塊 (月、日、星期)，右邊主題或兩堂各自的內容；下面服事名單、報名按鈕 | 分頁列「公告」 | Android、iOS | [announcements.md](announcements.md) |
| 報名狀況 | 已有幾人報名、有哪些朋友報名 | 公告的下次聚會卡片 | Android、iOS | [announcements.md](announcements.md) |
| 講道紀錄 | 一個主日一張卡，最新的一週標「上週」；每堂列名稱、講員和資料連結，同類兩份檔案編成 1、2；沒有內容的堂次收成一行 | 分頁列「公告」 | Android、iOS | [announcements.md](announcements.md) |
| 舊公告提示 | 還在抓時寫「更新中…」，抓不到寫「目前連不上」和「重試」，日期過了標「上次的 12/20」 | 公告的下次聚會卡片第一行 | Android、iOS | [announcements.md](announcements.md) |
| 主堂｜青年 | 公告最上面兩個分頁 (主堂在左，跟積分頁一樣)，預設打開自己那一邊 | 分頁列「公告」 | Android、iOS | [announcements.md](announcements.md) |
| 地址列 | 兩邊最上面釘一條地址 (主堂竹科靈糧堂、青年青年館)，點開可複製地址和地圖連結、開地圖 | 公告最上面 | Android、iOS | [announcements.md](announcements.md) |
| 主堂週刊 | 教會在 LINE 公布欄貼的週刊原圖，最新在上、留 8 週，點了全螢幕放大 | 公告「主堂」 | Android、iOS | [announcements.md](announcements.md) |

## 讀經

| 功能 | 一句話 | 從哪裡進 | 平台 | 規格 |
|---|---|---|---|---|
| 開啟日期 | 打開 App 自動落在今天；跨午夜回來會跟上今天，保留手選歷史日與朗讀；計畫還沒開始或已結束時落在最近的一天 | 分頁列「讀經」 | Android、iOS | [reading-plan.md](reading-plan.md) |
| 日期列 ‹ › | 換到前一個或下一個排定讀經日，沒有就變灰 | 讀經頁頂部 | Android、iOS | [reading-plan.md](reading-plan.md) |
| 當日章節 | 一排標籤對應當天每段經文，點哪段讀哪段 | 讀經頁日期列下方 | Android、iOS | [reading-plan.md](reading-plan.md) |
| 自由閱讀 | 換到計畫以外的書卷和章 | 讀經頁「選擇其他章節」 | Android、iOS | [reader.md](reader.md) |
| 譯本選擇 | 5 個譯本，中文和英文分組，每個帳號各記一份 | 更多閱讀工具 → 選擇譯本 | Android、iOS | [reader.md](reader.md) |
| 字體設定 | 字級、字型、行距 | 更多閱讀工具 → 調整字體 | Android、iOS | [reader.md](reader.md) |
| 經節複製 | 選經文後複製到剪貼簿 | 在經文上選取 | Android、iOS | [reader.md](reader.md) |
| 沉浸模式 | 往下捲收起工具列，專心讀經；往上捲一段、捲到章首或章尾、按返回鍵、點收合的細條會叫回來 | 讀經頁捲動經文 | Android、iOS | [reader.md](reader.md) |
| 預先載入 | 背景先抓今天和前後一天的經文，手機存三天，換章、換日不用等 | 自動 | Android、iOS | [reader.md](reader.md) |
| 閱讀位置記憶 | 記住每個帳號每一天讀到哪裡，回來接著讀 | 自動 | Android、iOS | [reader.md](reader.md) |
| 載入失敗與重試 | 失敗時顯示說明和「重試」，回到前景自動再試 | 讀經頁載入經文時 | Android、iOS | [reader.md](reader.md) |
| 在 YouVersion 開啟、版本資訊 | 用 YouVersion 開同一章；看譯本的出版和版權資訊 | 更多閱讀工具 | Android、iOS | [reader.md](reader.md) |
| 完成打卡 | 讀完按圓圈打卡；讀到最後一段時圓圈展開成按鈕 | 讀經頁右下角 | Android、iOS | [reading-plan.md](reading-plan.md) |
| 靈修分頁 | 章節籤最後一個「靈修」：傳道當天的靈修文、段首小灰字出處和詩歌 | 讀經頁章節籤 | Android、iOS | [reader.md](reader.md) |
| 接續靈修 | 預設關，選單或有期限的最後章底提示可開啟；經文念完接著念靈修，再播詩歌 | 更多閱讀工具、最後一章底 | Android、iOS | [reader.md](reader.md) |
| 靈修打勾 | 按葉子圈完成靈修，浮出不含分數的完成小字；滑到底展開大按鈕，月曆標「靈修」，不加積分或團體統計 | 讀經/靈修頁葉子圈、積分「自己」最上面的當天卡 | Android、iOS | [reading-plan.md](reading-plan.md) |
| 補登和撤銷 | 今天和前 6 天可以補打卡；撤銷要先確認並收回積分 | 讀經頁、積分月曆 | Android、iOS | [reading-plan.md](reading-plan.md) |
| 離線打卡與跨手機 | 沒網路先記住、連上後送出；回到前景/讀經頁時讀回另一支手機的完成與撤銷 | 讀經頁、積分頁 | Android、iOS | [reading-plan.md](reading-plan.md) |
| 整份讀經計畫清單 | 分月顯示 9/1–12/31，今天標底色、讀完打勾，點一天就去讀；上緣可下拉關閉 | 讀經頁點日期、積分月曆的「整份計畫」 | Android、iOS | [reading-plan.md](reading-plan.md) |

## 朗讀

| 功能 | 一句話 | 從哪裡進 | 平台 | 規格 |
|---|---|---|---|---|
| 播放朗讀 | 播放這一章的朗讀，沒有朗讀或暫時失敗時會說明，能重試的有「重試」 | 讀經頁右下角播放鍵 | Android、iOS | [narration.md](narration.md) |
| 朗讀速度 | 0.75、1、1.25、1.5 倍，立即套用 | 更多閱讀工具 | Android、iOS | [narration.md](narration.md) |
| 接續讀經 | 念完一章自動接當天下一段，最後一段念完就停 | 更多閱讀工具 (⋯) | Android、iOS | [narration.md](narration.md) |
| 背景與鎖定畫面播放 | 離開讀經頁、關螢幕都繼續念，鎖定畫面可以控制 | 播放後自動 | Android、iOS | [narration.md](narration.md) |
| 朗讀聽完算讀完 | 從頭聽完當天每一章的朗讀，就自動完成那天的讀經 (跟自己按一樣)；帳戶頁有開關，預設開 | 讀經頁朗讀；帳戶頁「朗讀聽完就算讀完」 | Android (iOS 這一版沒有) | [narration.md](narration.md) |
| 朗讀跟著走 | 畫面跟著念到的經節走並反白；手指滑開就停，按「回到朗讀處」再跟上 | 朗讀時的讀經頁 | Android、iOS | [narration.md](narration.md) |
| 靈修朗讀 | Azure 男聲/女聲逐段朗讀、共用速度；單段失敗退回手機語音，念到的段落反白 | 靈修分頁 ▶ | Android、iOS | [reader.md](reader.md) |

## 答題 (目前只對測試者名單打開)

| 功能 | 一句話 | 從哪裡進 | 平台 | 規格 |
|---|---|---|---|---|
| 答題 | 一頁列出當天教會表單的所有題目，答完送回同一份表單；送出後看表單回傳的分數、滿分和答錯題的正確答案；週日沒題目，顯示這週答了幾天、幾分 | 分頁列「答題」(還沒答時有小紅點) | Android、iOS | [quiz.md](quiz.md) |
| 答題的名字和小組 | 填在表單「姓名」「所屬小組」的那兩格，答題頁只顯示；點了進我的帳戶 | 答題頁右上角「名字 · 小組」 | Android、iOS | [quiz.md](quiz.md) |
| 我的小組在帳戶改 (有答題的人) | 「我的小組 應許」和「改」，選好就存；表單改了組名時寫「請重選」。答題頁、積分頁只顯示 | 帳戶頁「我在…聚會」那一列的下面 | Android、iOS | [account.md](account.md) |
| 我的名字 | 我的帳戶改名字；六個月只能改一次，改了寫哪天以後才能再改 | 我的帳戶 | Android、iOS | [account.md](account.md) |
| 週日試答 (測試者，暫時) | 測試者在貼了測試表單的週日可以試答；紀錄不進任何統計；2027-01-01 前拿掉 | 分頁列「答題」 | Android、iOS | [quiz.md](quiz.md) |
| 練習表單、再答一次 (測試者，暫時) | 沒有表單的日子隨機挑一份舊題目的測試副本；答完可以清掉重答；2027-01-01 前拿掉 | 分頁列「答題」 | Android、iOS | [quiz.md](quiz.md) |
| 答題表單 (管理者) | 管理者每天貼上當天表單的作答連結，後端當下讀一次確認 | 帳戶頁「管理者」卡片「答題表單 ›」 | Android、iOS | [quiz.md](quiz.md) |
| 加入竹科聖經 | 上線後新登入的人先填名字或暱稱、小組、邀請碼 (選填) | 新會員登入後第一個畫面 | Android、iOS | [quiz.md](quiz.md) |
| 沒填邀請碼只看讀經 | 只有讀經頁，底部一行「填邀請碼，就能看公告、每天答題 ›」；填對之後公告、答題、積分出現 | 讀經頁底部 | Android、iOS | [quiz.md](quiz.md) |
| 測試者 | 名單上的人先用到新功能，帳戶頁有「先收到測試版更新」和「重看新人開頭」，看不到「全體」「後台」 | 帳戶頁「測試者」卡片 | Android、iOS | [quiz.md](quiz.md) |

## 積分

| 功能 | 一句話 | 從哪裡進 | 平台 | 規格 |
|---|---|---|---|---|
| 答題積分 (有答題的人) | 原本的積分卡多「答題｜讀經」，先看答題：累積答題積分走勢、每月長條、這個月答了幾天；兩個分數不加總 | 積分「自己」的積分圖 | Android、iOS | [points.md](points.md) |
| 一起答題 (有答題的人) | 青年堂、全教會每天答題的人數 (沒有小組那一格)：今天、昨天、當月一個累積人次、每天人數的走勢；人數太少寫「人數先不顯示」；不寫小組總人數、不評比 | 積分「自己」的「團體」 | Android、iOS | [points.md](points.md) |
| 青年一起讀經 | 每天讀經人數的月曆 (2 人以上才顯示)，今天、昨天各幾人；主堂看「全教會一起讀經」；「全教會｜青年」可以看另一邊，上面一行「我在主堂聚會 (不是青年)」和「改」 | 積分「自己」最上方「團體」 | Android、iOS | [points.md](points.md) |
| 團體獎 | 一個月 15 天讀經的人數夠了就累積一個月：懶骨頭 10 人 × 2 個月 (沒有沙發)；只有青年有 | 積分「團體」 | Android、iOS | [points.md](points.md) |
| 完成今日靈修/讀經 | 當天卡兩顆鈕，跟著月曆選的那天：左靈修葉子、右讀經書，未完成白底綠框，完成後填滿深綠白圖示 | 積分「自己」最上面的當天卡 | Android、iOS | [reading-plan.md](reading-plan.md) |
| 積分月曆 | 點任一天看經文與狀態，未來/過期也能看；期限內可以補打卡；讀了靈修的日子標金色「靈修」 | 積分「自己」的「個人」 | Android、iOS | [reading-plan.md](reading-plan.md) |
| 匯出讀經卡 | 本月或本季匯出 A4 PDF，含讀經勾選、靈修標記與未完成天數，離線可分享/列印 | 積分「自己」的個人讀經月曆卡下排左邊「匯出讀經卡 ›」 | Android、iOS | [points.md](points.md) |
| 範圍切換 | 自己、好友兩個分頁；管理者從帳戶頁進來才多一個「全體 (管理)」 | 積分頁頂部 | Android、iOS | [points.md](points.md) |
| 自己的積分 | 總積分、梯隊、目標獎品進度、「總積分/每月」圖 (金色虛線是靈修) | 積分「自己」的「個人」 | Android、iOS | [points.md](points.md) |
| 目標獎品 | 從自己那一邊 (青年或主堂) 的獎品選一個，看還差幾分；另一邊的獎品看得到、不能選 | 積分「自己」 | Android、iOS | [points.md](points.md) |
| 好友 | 加好友後互相看積分（看不到對方的餘額和目標） | 積分「好友」 | Android、iOS | [points.md](points.md) |
| 好友 QR | 出示或掃描 QR 馬上互加好友 | 積分頁選單 | Android、iOS | [points.md](points.md) |
| 好友通知 | 有人加你好友時收到通知 | 系統通知 | Android、iOS | [points.md](points.md) |
| 全體排名 (管理) | 管理者從帳戶頁「管理者」卡片進來，解鎖後看全體積分，每個人旁邊標主堂或青年，第二行是他的手機用哪一版、哪天打開 | 帳戶頁「管理者」卡片「全體 ›」| Android, iOS | [points.md](points.md) |
| 獎品與兌換 | 獎品清單和兌換紀錄在 Google 試算表；紙本兌換後同工寫一列，可兌換積分跟著扣 | 試算表；App 的積分「自己」和「我的領取紀錄」 | Android、iOS | [points.md](points.md) |
| 讀經統計與管理者 (試算表) | 試算表青年、主堂各一頁，每人一列讀經數字和手機、版本、最後打開；「管理者」打勾就是管理者，取消就撤銷 | 獎品試算表的讀經統計頁 | Android, iOS | [points.md](points.md) |

## 提醒

| 功能 | 一句話 | 從哪裡進 | 平台 | 規格 |
|---|---|---|---|---|
| 讀經提醒 | 每天在選的時間提醒還沒完成的讀經，點通知直接開到那天 | 帳戶頁「提醒」 | Android、iOS | [reminders.md](reminders.md) |
| 聚會提醒 | 程式還在，但目前正式版關閉 | 不顯示 | 關閉中 | [reminders.md](reminders.md) |

## 帳號與更新

| 功能 | 一句話 | 從哪裡進 | 平台 | 規格 |
|---|---|---|---|---|
| Google 登入 | 用 Google 帳號登入，第一次登入自動建立帳號；測試機旗標、IP 或驗過的 token email 網域命中的新會員直接停用 | 開 App 時的登入畫面 | Android、iOS (iOS 需私有 OAuth 設定，TestFlight 真機另驗) | [account.md](account.md) |
| Apple 登入 | iPhone 原生授權，首次登入建立帳號；Android 不顯示 | 登入畫面 | iOS | [account.md](account.md) |
| 後台規則與文件 | 管理者解鎖後看所有後台規則和文件連結，失敗可重試 (試算表、讀經表等) | 帳戶頁「管理者」卡片「後台規則與文件 ›」 | Android、iOS | [account.md](account.md) |
| 刪除帳號 | 二次確認後刪除伺服器個資並登出，無需寄信 | 帳戶頁「刪除帳號與資料」 | Android、iOS | [account.md](account.md) |
| 啟用碼 | 認不出 Google 帳號時，用一次性啟用碼綁定 | 登入畫面（需要時才出現） | Android、iOS | [account.md](account.md) |
| 帳戶頁 | 回前景更新名字、歸屬和提醒；進頁重驗管理資格；看自己的名字和小組、設定提醒、登出、刪除帳號與資料、看 App 版本 | 右上角頭像 | Android、iOS | [account.md](account.md) |
| 青年/主堂 | 新會員第一次登入一定要選青年或主堂 (沒有預設、讀不到也照樣問)；之後在帳戶頁或積分頁「我在主堂聚會 (不是青年)」旁的「改」改 | 登入後第一個畫面、帳戶頁、積分「團體」 | Android、iOS | [account.md](account.md) |
| App 更新提示 | 有新版時提示更新：Play 裝的在 App 裡更新，側載的開安裝頁，TestFlight 裝的 iPhone 開 TestFlight | 開 App 或回到前景時自動出現 | Android, iOS (只有 TestFlight 安裝；App Store 安裝不出現) | [account.md](account.md) |
| JS/圖片背景更新 | 同一商店版本背景下載；下次冷啟動，或離開 30 分鐘以上回來時自動換上 (朗讀中、輸入沒存、面板開著不換)；管理者可先收 preview | 自動；帳戶頁最下面的管理區 | Android, iOS | [account.md](account.md) |

## 其他文件放哪

| 內容 | 位置 |
|---|---|
| 現在的行為（這裡） | `docs/features/` |
| 後端模組、資料表、刪帳與外部資料流 | [後端總說明](../backend-structure.md) |
| 畫面元素的既有設計原因與缺口 | [畫面設計原因盤點](../design/screen-rationale-inventory.md) |
| 技術規則、兩個平台怎麼改 | [`AGENTS.md`](../../AGENTS.md) |
| 設計討論與決定 | `docs/design/` |
| 實作計畫與驗證紀錄 | `docs/superpowers/plans/` |
