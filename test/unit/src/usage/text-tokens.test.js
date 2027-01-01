import assert from 'node:assert/strict';
import { test } from 'node:test';
import { estimateTokens } from '../../../../src/usage/text-tokens.js';

// What the service's token counter gave for these texts on 2027-01-01.
const COUNTED = [
  [
    '本日の定例会議を始めます。まず先週の進捗について、佐藤さんから共有をお願いします。API連携は完了していて、金曜日から負荷テストを始めました。結果は水曜日までにまとめます。予算の件は、来週の役員会で承認をもらう予定です。',
    65,
  ],
  [
    '第 2 営業 所 は 数字 が 明確 だっ た の で 安全 点検 の 手順 を 検証 し まし た 。 項目 3 すべて の 顧客 は 誰 も 驚く こと なく 先月 の 請求 書 を 延期 し まし た 。',
    60,
  ],
  [
    "Let's begin today's regular meeting. First, Sato, please share last week's progress. The API integration is done and we started load testing on Friday. I'll have the results by Wednesday. We expect the board to approve the budget next week.",
    55,
  ],
  [
    '我们开始今天的例会。首先请佐藤介绍一下上周的进展。接口集成已经完成，周五开始了负载测试，结果会在周三之前整理好。预算方面，预计下周的董事会会批准。',
    47,
  ],
  [
    '오늘 정기 회의를 시작하겠습니다. 먼저 지난주 진행 상황을 사토 씨가 공유해 주세요. API 연동은 완료되었고 금요일부터 부하 테스트를 시작했습니다. 결과는 수요일까지 정리하겠습니다.',
    47,
  ],
  [
    "Commençons la réunion d'aujourd'hui. D'abord, Sato, peux-tu présenter l'avancement de la semaine dernière ? L'intégration de l'API est terminée et nous avons lancé les tests de charge vendredi.",
    49,
  ],
];

test('the estimate is near what the service counts, in scripts with and without spaces', () => {
  for (const [text, tokens] of COUNTED) {
    const estimate = estimateTokens(text);
    assert.ok(Math.abs(estimate - tokens) <= tokens * 0.2, `${estimate}, counted ${tokens}: ${text.slice(0, 20)}`);
  }
});

test('nothing said has no tokens, and short texts add up to the whole', () => {
  assert.equal(estimateTokens(''), 0);
  assert.equal(estimateTokens(' \n'), 0);
  assert.equal(estimateTokens('One.') + estimateTokens('Two.'), estimateTokens('One.Two.'));
});
