// @slack/boltパッケージからAppクラスをインポート
const { App } = require("@slack/bolt");

// アプリを初期化します。
// SLACK_BOT_TOKENとSLACK_APP_TOKENは環境変数として設定します。
const app = new App({
  token: process.env.SLACK_BOT_TOKEN,
  appToken: process.env.SLACK_APP_TOKEN,
  socketMode: true, // Socket Modeを有効にします
});

// ジャンケンゲームの状態管理
const gameState = {
  currentGame: null,
  participants: [],
  choices: new Map(),
  isGameActive: false,
  maxParticipants: 3,
  gameChannel: null,
  registrationTimeout: null,
  selectionTimeout: null
};

// Botにメンションが送られた時のリスナー
app.event('app_mention', async ({ event, say }) => {
  const text = event.text;
  
  // 数字が含まれている場合は多人数ジャンケン開始
  const participantMatch = text.match(/(\d+)/);
  if (participantMatch) {
    const participantCount = parseInt(participantMatch[1]);
    if (participantCount >= 2 && participantCount <= 10) {
      await startMultiPlayerJanken(participantCount, event.channel, event.user, say);
      return;
    }
  }
  
  // 'hello' が含まれている場合は1対1ジャンケン
  if (text.includes('hello')) {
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
              text: { type: "plain_text", text: "✊ グー" },
              action_id: "rock_button",
              value: "rock"
            },
            {
              type: "button",
              text: { type: "plain_text", text: "✌️ チョキ" },
              action_id: "scissors_button",
              value: "scissors"
            },
            {
              type: "button",
              text: { type: "plain_text", text: "✋ パー" },
              action_id: "paper_button",
              value: "paper"
            }
          ]
        }
      ]
    });
  } else {
    // デフォルトメッセージ
    await say('こんにちは！\n• `hello` でボット対戦ジャンケン\n• `@chant_janken 5` で5人ジャンケン開始');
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

// DMメッセージリスナー（3人ジャンケン用）
app.message(async ({ message, say }) => {
  // DMかどうかチェック（channel_typeがimの場合）
  if (message.channel_type === 'im') {
    await handleDMJanken(message, say);
  }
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

// DM用ジャンケンボタンハンドラー
app.action('dm_rock_button', async ({ ack, body, say }) => {
  await ack();
  await handleDMJankenChoice('rock', body.user.id, say);
});

app.action('dm_scissors_button', async ({ ack, body, say }) => {
  await ack();
  await handleDMJankenChoice('scissors', body.user.id, say);
});

app.action('dm_paper_button', async ({ ack, body, say }) => {
  await ack();
  await handleDMJankenChoice('paper', body.user.id, say);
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

// 多人数ジャンケン開始
async function startMultiPlayerJanken(participantCount, channel, initiator, say) {
  // 既存ゲームをチェック
  if (gameState.isGameActive) {
    await say('既にゲームが進行中です。終了をお待ちください。');
    return;
  }
  
  // ゲーム状態を初期化
  gameState.isGameActive = true;
  gameState.maxParticipants = participantCount;
  gameState.gameChannel = channel;
  gameState.participants = [];
  gameState.choices = new Map();
  
  // チャンネルでゲーム開始をアナウンス
  await say({
    text: `🎲 ${participantCount}人ジャンケンゲーム開始！`,
    blocks: [
      {
        type: "section",
        text: {
          type: "mrkdwn",
          text: `🎲 *${participantCount}人ジャンケンゲーム開始！*\n\n参加希望の方は <@${app.client.auth.test().bot_user_id}> にDMを送ってください\n\n現在の参加者: 0/${participantCount}人\n制限時間: 3分`
        }
      }
    ]
  });
  
  // 3分間の参加募集タイマー
  gameState.registrationTimeout = setTimeout(async () => {
    if (gameState.participants.length < 2) {
      await endGameWithMessage('参加者が不足のためゲームを終了します。');
    } else if (gameState.participants.length < gameState.maxParticipants) {
      // 現在の参加者数でゲーム開始
      gameState.maxParticipants = gameState.participants.length;
      await startSelectionPhase();
    }
  }, 3 * 60 * 1000); // 3分
}

// DMでのジャンケン処理（更新版）
async function handleDMJanken(message, say) {
  const userId = message.user;
  
  // ゲームが有効かチェック
  if (!gameState.isGameActive) {
    await say('現在有効なゲームがありません。チャンネルで新しいゲームの開始をお待ちください。');
    return;
  }
  
  // 既に参加しているかチェック
  const alreadyParticipating = gameState.participants.includes(userId);
  
  if (alreadyParticipating) {
    await say('既にゲームに参加しています！手を選択してください。');
    return;
  }
  
  // 参加者数が上限に達しているかチェック
  if (gameState.participants.length >= gameState.maxParticipants) {
    await say('ゲームは既に定員に達しています。次のゲームをお待ちください。');
    return;
  }
  
  // 参加者を追加
  gameState.participants.push(userId);
  const currentCount = gameState.participants.length;
  
  await say({
    text: 'ゲームに参加しました！',
    blocks: [
      {
        type: "section",
        text: {
          type: "mrkdwn",
          text: `🎲 *ジャンケンゲームに参加しました！*\n現在の参加者: ${currentCount}/${gameState.maxParticipants}人\n${currentCount === gameState.maxParticipants ? '全員揃いました！手を選んでください' : '他の参加者を待っています...'}`
        }
      },
      {
        type: "actions",
        elements: [
          {
            type: "button",
            text: { type: "plain_text", text: "✊ グー" },
            action_id: "dm_rock_button",
            value: "rock"
          },
          {
            type: "button",
            text: { type: "plain_text", text: "✌️ チョキ" },
            action_id: "dm_scissors_button",
            value: "scissors"
          },
          {
            type: "button",
            text: { type: "plain_text", text: "✋ パー" },
            action_id: "dm_paper_button",
            value: "paper"
          }
        ]
      }
    ]
  });
  
  // チャンネルで進行状況を更新
  await updateChannelProgress();
  
  // 定員に達したら手選択フェーズ開始
  if (currentCount === gameState.maxParticipants) {
    // 募集タイマーをクリア
    if (gameState.registrationTimeout) {
      clearTimeout(gameState.registrationTimeout);
      gameState.registrationTimeout = null;
    }
    await startSelectionPhase();
  }
}

// 全参加者に通知を送る
async function notifyAllParticipants(message) {
  for (const userId of gameState.participants) {
    try {
      await app.client.chat.postMessage({
        token: process.env.SLACK_BOT_TOKEN,
        channel: userId,
        text: message
      });
    } catch (error) {
      console.error(`Failed to send message to ${userId}:`, error);
    }
  }
}

// チャンネルで進行状況を更新
async function updateChannelProgress() {
  if (!gameState.gameChannel) return;
  
  try {
    await app.client.chat.postMessage({
      token: process.env.SLACK_BOT_TOKEN,
      channel: gameState.gameChannel,
      text: `参加者更新: ${gameState.participants.length}/${gameState.maxParticipants}人`,
      blocks: [
        {
          type: "section",
          text: {
            type: "mrkdwn",
            text: `🎲 *ジャンケンゲーム進行中*\n現在の参加者: ${gameState.participants.length}/${gameState.maxParticipants}人\n${gameState.participants.length === gameState.maxParticipants ? '全員揃いました！手を選択中...' : '参加者募集中'}`
          }
        }
      ]
    });
  } catch (error) {
    console.error('Failed to update channel progress:', error);
  }
}

// 手選択フェーズ開始
async function startSelectionPhase() {
  // 全参加者にDMで手選択を促す
  for (const userId of gameState.participants) {
    try {
      await app.client.chat.postMessage({
        token: process.env.SLACK_BOT_TOKEN,
        channel: userId,
        text: 'ゲーム開始！手を選択してください',
        blocks: [
          {
            type: "section",
            text: {
              type: "mrkdwn",
              text: `🎲 *全員揃いました！手を選択してください*\n制限時間: 2分`
            }
          },
          {
            type: "actions",
            elements: [
              {
                type: "button",
                text: { type: "plain_text", text: "✊ グー" },
                action_id: "dm_rock_button",
                value: "rock"
              },
              {
                type: "button",
                text: { type: "plain_text", text: "✌️ チョキ" },
                action_id: "dm_scissors_button",
                value: "scissors"
              },
              {
                type: "button",
                text: { type: "plain_text", text: "✋ パー" },
                action_id: "dm_paper_button",
                value: "paper"
              }
            ]
          }
        ]
      });
    } catch (error) {
      console.error(`Failed to send selection message to ${userId}:`, error);
    }
  }
  
  // チャンネルでも通知
  if (gameState.gameChannel) {
    try {
      await app.client.chat.postMessage({
        token: process.env.SLACK_BOT_TOKEN,
        channel: gameState.gameChannel,
        text: '全員揃いました！手を選択中...',
        blocks: [
          {
            type: "section",
            text: {
              type: "mrkdwn",
              text: `🎲 *全員揃いました！*\n参加者が手を選択中です...\n制限時間: 2分`
            }
          }
        ]
      });
    } catch (error) {
      console.error('Failed to notify channel:', error);
    }
  }
  
  // 2分間の選択制限時間
  gameState.selectionTimeout = setTimeout(async () => {
    await processMultiPlayerJankenResult();
  }, 2 * 60 * 1000); // 2分
}

// DM用ジャンケンの手選択処理
async function handleDMJankenChoice(choice, userId, say) {
  // ゲームが有効でユーザーが参加者かチェック
  if (!gameState.isGameActive || !gameState.participants.includes(userId)) {
    await say('現在有効なゲームがありません。新しいゲームを開始してください。');
    return;
  }
  
  // 既に選択済みかチェック
  if (gameState.choices.has(userId)) {
    await say('既に手を選択済みです。他の参加者を待っています...');
    return;
  }
  
  // 手を記録
  gameState.choices.set(userId, choice);
  const choicesCount = gameState.choices.size;
  
  await say(`手を選択しました！（${choicesCount}/${gameState.maxParticipants}人選択済み）\n他の参加者を待っています...`);
  
  // 全員選択完了時の処理
  if (choicesCount === gameState.maxParticipants) {
    // 選択タイマーをクリア
    if (gameState.selectionTimeout) {
      clearTimeout(gameState.selectionTimeout);
      gameState.selectionTimeout = null;
    }
    await processMultiPlayerJankenResult();
  }
}

// 多人数ジャンケンの結果処理
async function processMultiPlayerJankenResult() {
  // 手の絵文字とテキストマッピング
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
  
  // 各プレイヤーの選択を取得
  const players = [];
  for (const [userId, choice] of gameState.choices) {
    players.push({
      userId,
      choice,
      emoji: handEmoji[choice],
      name: handName[choice]
    });
  }
  
  // 勝敗判定
  const uniqueChoices = [...new Set(players.map(p => p.choice))];
  let result;
  let winners = [];
  
  if (uniqueChoices.length === 1) {
    // 全員同じ手：あいこ
    result = 'あいこです！';
  } else if (uniqueChoices.length === 3) {
    // 3種類の手：あいこ
    result = 'あいこです！';
  } else if (uniqueChoices.length === 2) {
    // 2種類の手：少数派が勝ち
    const choiceCounts = {};
    players.forEach(p => {
      choiceCounts[p.choice] = (choiceCounts[p.choice] || 0) + 1;
    });
    
    // 最少数の手を見つける
    const minCount = Math.min(...Object.values(choiceCounts));
    const winningChoice = Object.keys(choiceCounts).find(choice => choiceCounts[choice] === minCount);
    
    // じゃんけんのルール確認（少数派が本当に勝つか）
    const choices = Object.keys(choiceCounts);
    if (choices.length === 2) {
      const [choice1, choice2] = choices;
      let actualWinner;
      
      if ((choice1 === 'rock' && choice2 === 'scissors') || 
          (choice1 === 'scissors' && choice2 === 'rock')) {
        actualWinner = 'rock';
      } else if ((choice1 === 'scissors' && choice2 === 'paper') || 
                 (choice1 === 'paper' && choice2 === 'scissors')) {
        actualWinner = 'scissors';
      } else if ((choice1 === 'paper' && choice2 === 'rock') || 
                 (choice1 === 'rock' && choice2 === 'paper')) {
        actualWinner = 'paper';
      }
      
      winners = players.filter(p => p.choice === actualWinner);
      
      if (winners.length === 1) {
        result = `${winners.map(w => `<@${w.userId}>`).join(', ')}の勝ち！🎉`;
      } else {
        result = `${winners.map(w => `<@${w.userId}>`).join(', ')}の勝ち！🎉`;
      }
    }
  }
  
  // 結果メッセージを作成
  const playersText = players.map(p => `<@${p.userId}>: ${p.emoji} ${p.name}`).join('\n');
  const resultMessage = {
    text: '🎲 ジャンケン結果発表！',
    blocks: [
      {
        type: "section",
        text: {
          type: "mrkdwn",
          text: `🎲 *ジャンケン結果発表！*\n\n${playersText}\n\n*${result}*`
        }
      }
    ]
  };
  
  // チャンネルで結果を発表
  if (gameState.gameChannel) {
    try {
      await app.client.chat.postMessage({
        token: process.env.SLACK_BOT_TOKEN,
        channel: gameState.gameChannel,
        ...resultMessage
      });
    } catch (error) {
      console.error('Failed to send result to channel:', error);
    }
  }
  
  // 全参加者にも結果を送信
  for (const userId of gameState.participants) {
    try {
      await app.client.chat.postMessage({
        token: process.env.SLACK_BOT_TOKEN,
        channel: userId,
        ...resultMessage
      });
    } catch (error) {
      console.error(`Failed to send result to ${userId}:`, error);
    }
  }
  
  // ゲーム状態をリセット
  resetGameState();
}

// ゲーム終了とリセット
async function endGameWithMessage(message) {
  if (gameState.gameChannel) {
    try {
      await app.client.chat.postMessage({
        token: process.env.SLACK_BOT_TOKEN,
        channel: gameState.gameChannel,
        text: message
      });
    } catch (error) {
      console.error('Failed to send end message:', error);
    }
  }
  resetGameState();
}

// ゲーム状態のリセット
function resetGameState() {
  // タイマーをクリア
  if (gameState.registrationTimeout) {
    clearTimeout(gameState.registrationTimeout);
    gameState.registrationTimeout = null;
  }
  if (gameState.selectionTimeout) {
    clearTimeout(gameState.selectionTimeout);
    gameState.selectionTimeout = null;
  }
  
  // ゲーム状態をリセット
  gameState.isGameActive = false;
  gameState.participants = [];
  gameState.choices = new Map();
  gameState.currentGame = null;
  gameState.gameChannel = null;
  gameState.maxParticipants = 3;
}


// アプリを起動
(async () => {
  await app.start();
  console.log('⚡️ Bolt app is running!');
})();


