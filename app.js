// @slack/boltパッケージからAppクラスをインポート
const { App } = require("@slack/bolt");

// アプリを初期化します。
// SLACK_BOT_TOKENとSLACK_APP_TOKENは環境変数として設定します。
const app = new App({
  token: process.env.SLACK_BOT_TOKEN,
  appToken: process.env.SLACK_APP_TOKEN,
  socketMode: true, // Socket Modeを有効にします
});

// Botにメンションが送られた時のリスナー
// 'hello' という文字列が含まれている場合に反応します。
app.event('app_mention', async ({ event, say }) => {
  if (event.text.includes('hello')) {
    // インタラクティブなボタン付きメッセージを送信
    await say({
      text: `Hey there, <@${event.user}>! 👋 じゃんけんしましょう！`,
      blocks: [
        {
          type: "section",
          text: {
            type: "mrkdwn",
            text: `Hey there, <@${event.user}>! 👋 じゃんけんしましょう！`
          }
        },
        {
          type: "actions",
          elements: [
            {
              type: "button",
              text: {
                type: "plain_text",
                text: "✊ グー"
              },
              action_id: "rock_button",
              value: "rock"
            },
            {
              type: "button",
              text: {
                type: "plain_text",
                text: "✌️ チョキ"
              },
              action_id: "scissors_button",
              value: "scissors"
            },
            {
              type: "button",
              text: {
                type: "plain_text",
                text: "✋ パー"
              },
              action_id: "paper_button",
              value: "paper"
            }
          ]
        }
      ]
    });
  }
});

// 'ping' というメッセージに反応するリスナー
// .message()は、Botがいるチャンネルの全てのメッセージを監視します。
app.message('ping', async ({ message, say }) => {
  // say()関数でスレッドに返信
  await say({
    text: 'pong',
    thread_ts: message.ts // メッセージのスレッドタイムスタンプを指定
  });
});

// じゃんけんのボタンがクリックされた時の処理
app.action('rock_button', async ({ ack, body, say }) => {
  await ack();
  await handleJankenGame('rock', body.user.id, say);
});

app.action('scissors_button', async ({ ack, body, say }) => {
  await ack();
  await handleJankenGame('scissors', body.user.id, say);
});

app.action('paper_button', async ({ ack, body, say }) => {
  await ack();
  await handleJankenGame('paper', body.user.id, say);
});

// じゃんけんゲームのロジック
async function handleJankenGame(userChoice, userId, say) {
  // ボットの手をランダムに選択
  const botChoices = ['rock', 'scissors', 'paper'];
  const botChoice = botChoices[Math.floor(Math.random() * 3)];
  
  // 手の絵文字マッピング
  const handEmoji = {
    rock: '✊',
    scissors: '✌️',
    paper: '✋'
  };
  
  const handName = {
    rock: 'グー',
    scissors: 'チョキ', 
    paper: 'パー'
  };
  
  // 勝敗判定
  let result;
  if (userChoice === botChoice) {
    result = 'あいこ';
  } else if (
    (userChoice === 'rock' && botChoice === 'scissors') ||
    (userChoice === 'scissors' && botChoice === 'paper') ||
    (userChoice === 'paper' && botChoice === 'rock')
  ) {
    result = 'あなたの勝ち！🎉';
  } else {
    result = 'ボットの勝ち！🤖';
  }
  
  // 結果をポスト
  await say({
    text: `じゃんけん結果！`,
    blocks: [
      {
        type: "section",
        text: {
          type: "mrkdwn",
          text: `<@${userId}> ${handEmoji[userChoice]} ${handName[userChoice]} vs ボット ${handEmoji[botChoice]} ${handName[botChoice]}\n\n*${result}*`
        }
      }
    ]
  });
}


// アプリを起動
(async () => {
  await app.start();
  console.log('⚡️ Bolt app is running!');
})();


