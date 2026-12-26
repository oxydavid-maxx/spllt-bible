/**
 * 先玩幾題 (光佑 2026-12-26). John 14 is what the reader opens on the Sundays before 2027. Every fact was looked up: the church's
 * street and hours at bol.org.tw/church/1009, its year at church.oursweb.net (pkey=831075), the verses in 和合本.
 */
export interface WarmUpQuestion { ask: string; choices: readonly string[]; answer: number; note: string }
export const WARM_UP: readonly WarmUpQuestion[] = [
  { ask: '耶穌說：「我就是道路、真理、＿＿。」', choices: ['生命', '智慧', '力量'], answer: 0, note: '約翰福音 14 章 6 節。' },
  { ask: '竹科靈糧堂在哪一條路上？', choices: ['光復路', '慈雲路', '關新路'], answer: 1, note: '新竹市慈雲路 65 號。' },
  { ask: '耶穌說：「我留下＿＿給你們。」', choices: ['財富', '房子', '平安'], answer: 2, note: '約翰福音 14 章 27 節。' },
  { ask: '竹科靈糧堂是哪一年設立的？', choices: ['2010 年', '2020 年', '2000 年'], answer: 1, note: '從那時候到現在，謝謝你也在這裡。' },
  { ask: '耶穌說：「在我父的家裡有許多＿＿。」', choices: ['住處', '花園', '樓梯'], answer: 0, note: '約翰福音 14 章 2 節。' },
  { ask: '1 月 1 日，我們從哪一卷書開始讀？', choices: ['詩篇', '馬太福音', '創世記'], answer: 2, note: '第一天讀創世記第 1–2 章。' },
];
