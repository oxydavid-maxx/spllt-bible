/**
 * 竹科聖經：教會每天的讀經答題表單 → App 後端 (答題 2027，光佑 2026-12-24)
 *
 * 跟報名表同步 (tools/registrations) 放在同一個 Apps Script 專案，用同一個帳號和同一種身分權杖，不放金鑰。
 * 只讀表單，不改、不送出。表單在「2027聖經讀經」資料夾 (含子資料夾)，標題開頭是日期，例如「2027 01/02 讀經答題」。
 * 每份回覆送：姓名、所屬小組、分數、滿分、時間。每一題選了什麼不送。
 *
 * 指令碼屬性：QUIZ_FOLDERS = 資料夾 ID，多個用逗號隔開 (不寫在公開的程式碼裡)。
 * QUIZ_TRIAL = 試用的表單和日期 (選填)。
 * 第一次執行 installQuiz()：每分鐘讀今天的表單有沒有新回覆 (早上 6 點到半夜)，每 5 分鐘讀昨天的，每天凌晨 3 點把今年的整份重讀一次。
 */
const QUIZ_ENDPOINT = 'https://api.luminexhealthbiohack.com/api/integrations/quiz-form';
const QUIZ_NAME_MARK = '__NAME__';

function installQuiz() {
  const mine = ['syncQuizRecent', 'syncQuizAll'];
  ScriptApp.getProjectTriggers().filter((trigger) => mine.includes(trigger.getHandlerFunction())).forEach((trigger) => ScriptApp.deleteTrigger(trigger));
  ScriptApp.newTrigger('syncQuizRecent').timeBased().everyMinutes(1).create();
  ScriptApp.newTrigger('syncQuizAll').timeBased().everyDays(1).atHour(3).create();
  syncQuizAll();
}

function taipeiDay(offset) { return Utilities.formatDate(new Date(Date.now() + offset * 86400000), 'Asia/Taipei', 'yyyy-MM-dd'); }
/**
 * 每分鐘一次，答完一分鐘內 App 就看得到。Google 每天給免費帳號的排程時間有限，所以每分鐘只讀今天；
 * 每 5 分鐘加讀昨天，每小時加讀前面六天，更早的補答由 syncQuizAll 讀。半夜到 6 點不讀。
 */
function syncQuizRecent() {
  const now = new Date(), minute = now.getMinutes();
  if (Number(Utilities.formatDate(now, 'Asia/Taipei', 'H')) < 6) return;
  const from = minute === 0 ? taipeiDay(-7) : minute % 5 === 0 ? taipeiDay(-1) : taipeiDay(0);
  // 新的表單每 10 分鐘找一次；中間用上次找到的清單。
  const cache = CacheService.getScriptCache(), kept = minute % 10 === 0 ? null : cache.get('quizForms');
  const forms = kept ? JSON.parse(kept) : quizForms().filter((form) => form.date >= taipeiDay(-8) && form.date <= taipeiDay(2));
  if (!kept) cache.put('quizForms', JSON.stringify(forms), 900);
  forms.filter((form) => form.date >= from && form.date <= taipeiDay(minute % 5 === 0 ? 1 : 0)).forEach((form) => sendQuizForm(form, false));
}
function syncQuizAll() { quizForms().filter((form) => form.date <= taipeiDay(1)).forEach((form) => sendQuizForm(form, true)); }

/** 標題開頭的日期：「2027 01/02 …」「2027/1/2 …」「20270102 …」。認不出日期的不讀。 */
function quizTitleDate(title) {
  const match = /^\s*(20\d\d)\s*[\/.\-年 ]?\s*(\d{1,2})\s*[\/.\-月]\s*(\d{1,2})/.exec(title) || /^\s*(20\d\d)(\d\d)(\d\d)/.exec(title);
  return match ? `${match[1]}-${match[2].padStart(2, '0')}-${match[3].padStart(2, '0')}` : null;
}

function quizForms() {
  const found = [];
  const walk = (folder, depth) => {
    const files = folder.getFilesByType('application/vnd.google-apps.form');
    while (files.hasNext()) {
      const file = files.next();
      const date = quizTitleDate(file.getName());
      if (date) found.push({ id: file.getId(), title: file.getName(), date });
    }
    if (depth < 3) { const folders = folder.getFolders(); while (folders.hasNext()) walk(folders.next(), depth + 1); }
  };
  (PropertiesService.getScriptProperties().getProperty('QUIZ_FOLDERS') || '').split(',').map((id) => id.trim()).filter(Boolean)
    .forEach((id) => walk(DriveApp.getFolderById(id), 0));
  // 試用：QUIZ_TRIAL = 表單ID=日期,表單ID=日期。1/1 前拿掉。
  (PropertiesService.getScriptProperties().getProperty('QUIZ_TRIAL') || '').split(',').filter(Boolean)
    .forEach((pair) => { const [id, date] = pair.trim().split('='); found.push({ id, date, title: `試用 ${date}` }); });
  return found;
}

/** 一份回覆的分數和滿分；表單沒有設成測驗時兩個都是 null。 */
function quizScore(response, maxScore) {
  const items = response.getGradableItemResponses();
  let score = 0, graded = false;
  items.forEach((item) => { const value = item.getScore(); if (typeof value === 'number') { score += value; graded = true; } });
  return { score: graded ? score : null, maxScore: graded ? maxScore : null };
}
function itemPoints(item) {
  const type = item.getType(), T = FormApp.ItemType;
  if (type === T.MULTIPLE_CHOICE) return item.asMultipleChoiceItem().getPoints();
  if (type === T.CHECKBOX) return item.asCheckboxItem().getPoints();
  if (type === T.LIST) return item.asListItem().getPoints();
  if (type === T.TEXT) return item.asTextItem().getPoints();
  return 0;
}
/** 有些題型不能設分數，Google 會丟出錯誤：算 0 分。 */
function safePoints(item) { try { return itemPoints(item) || 0; } catch (error) { return 0; } }
function groupChoices(item) {
  const type = item.getType(), T = FormApp.ItemType;
  if (type === T.MULTIPLE_CHOICE) return item.asMultipleChoiceItem().getChoices().map((choice) => choice.getValue());
  if (type === T.LIST) return item.asListItem().getChoices().map((choice) => choice.getValue());
  return [];
}

function sendQuizForm(entry, complete) {
  try {
    const form = FormApp.openById(entry.id);
    const items = form.getItems();
    const nameItem = items.find((item) => /姓名/.test(item.getTitle()) && item.getType() === FormApp.ItemType.TEXT);
    const groupItem = items.find((item) => /小組/.test(item.getTitle()) && groupChoices(item).length > 0);
    if (!nameItem || !groupItem) { console.log(`NOT A QUIZ ${entry.title}`); return; }
    const groups = groupChoices(groupItem).filter(Boolean);
    const store = PropertiesService.getScriptProperties(), key = `quiz:${entry.id}`;
    const since = complete ? null : store.getProperty(key);
    const responses = since ? form.getResponses(new Date(Number(since))) : form.getResponses();
    if (since && responses.length === 0) return;
    const maxScore = items.reduce((sum, item) => sum + safePoints(item), 0);
    let latest = Number(since) || 0;
    const rows = responses.flatMap((response) => {
      latest = Math.max(latest, response.getTimestamp().getTime());
      const name = response.getResponseForItem(nameItem), group = response.getResponseForItem(groupItem);
      if (!name || !String(name.getResponse()).trim()) return [];
      return [{ id: response.getId(), name: String(name.getResponse()), group: group ? String(group.getResponse()) : '', at: response.getTimestamp().toISOString(), ...quizScore(response, maxScore) }];
    });
    const groupAnswer = groupItem.getType() === FormApp.ItemType.LIST ? groupItem.asListItem().createResponse(groups[0]) : groupItem.asMultipleChoiceItem().createResponse(groups[0]);
    const prefillUrl = form.createResponse().withItemResponse(nameItem.asTextItem().createResponse(QUIZ_NAME_MARK)).withItemResponse(groupAnswer).toPrefilledUrl();
    const result = UrlFetchApp.fetch(QUIZ_ENDPOINT, {
      method: 'post', contentType: 'application/json', muteHttpExceptions: true, headers: { Authorization: `Bearer ${identityToken()}` },
      payload: JSON.stringify({ complete: complete || !since, form: { formId: entry.id, title: entry.title, date: entry.date, publicUrl: form.getPublishedUrl(), prefillUrl, groups, responses: rows } }),
    });
    // 後端收下才往前記；沒收下，下一次從同一個時間再讀。getResponses(時間) 含那一刻，所以加 1 毫秒。
    if (result.getResponseCode() === 200) store.setProperty(key, String(latest ? latest + 1 : 1));
    console.log(`${entry.date} ${rows.length} answers ${result.getResponseCode()} ${result.getContentText().slice(0, 120)}`);
  } catch (error) { console.log(`FAILED ${entry.date} ${entry.title}: ${error}`); }
}
