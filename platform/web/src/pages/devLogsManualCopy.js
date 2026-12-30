// DEV-only text for the guide in /dev/logs: what the page can do, and what every field and value means.
// Every text is [English, 简体中文, 繁體中文], as in devLogsCopy.js. A test fails when a field or value has no text.
import { BATTLE_LINE_ERROR_KEYS } from '../../../../games/battle-line/shared/feedback.js';
import { FOR_SALE_ERROR_KEYS } from '../../../../games/for-sale/shared/feedback.js';
import { HIGH_SOCIETY_ERROR_KEYS } from '../../../../games/high-society/shared/feedback.js';
import { MARRAKECH_ERROR_KEYS } from '../../../../games/marrakech/shared/feedback.js';
import { NO_THANKS_ERROR_KEYS } from '../../../../games/no-thanks/shared/feedback.js';
import { TREASURE_HUNT_ERROR_KEYS } from '../../../../games/treasure-hunt/shared/feedback.js';
import { meanings, moves, reasons, ui } from './devLogsCopy.js';

/** What a game answers to a refused move: `errorCode` and the key of the text its players see. */
export const gameErrorKeys = {
  ...Object.fromEntries(Object.entries(FOR_SALE_ERROR_KEYS).map(([code, key]) => [code, `for-sale:${key}`])),
  ...TREASURE_HUNT_ERROR_KEYS, ...MARRAKECH_ERROR_KEYS, ...NO_THANKS_ERROR_KEYS, ...HIGH_SOCIETY_ERROR_KEYS, ...BATTLE_LINE_ERROR_KEYS,
};

// [title, text, values]
export const features = {
  source: [['Where the lines come from', '日志从哪里来', '日誌從哪裡來'], [
    [ui.local, ['Lines of npm run dev on this computer, as they happen. After a restart of the server the page connects again by itself. It keeps the latest 5000 lines.', '实时显示这台电脑上 npm run dev 的日志。服务器重启后会自己重新连上。最多保留最近 5000 条。', '即時顯示這台電腦上 npm run dev 的日誌。伺服器重新啟動後會自己重新連上。最多保留最近 5000 條。']],
    [ui.paste, ['Paste lines from Render > Logs or a terminal. They stay in this browser and are gone after a reload.', '把 Render 的 Logs 页面或终端里的日志贴进来看。内容只留在这个浏览器，刷新页面后就没有了。', '把 Render 的 Logs 頁面或終端機裡的日誌貼進來看。內容只留在這個瀏覽器，重新整理頁面後就沒有了。']],
    [['Examples', '示例', '範例'], ['Six logs recorded from a real server, to see what each kind of problem looks like.', '六份从真实服务器录下来的日志，用来看每种问题长什么样。', '六份從真實伺服器錄下來的日誌，用來看每種問題長什麼樣。']],
    [['Pause and new lines', '暂停和新日志', '暫停和新日誌'], ['Click “Live” to pause. The list also stands still while you are scrolled down. New lines wait behind a button at the top.', '点“实时更新中”就暂停。往下滚动时，列表也会停住不动。新日志会先收在顶部的按钮里，点一下才显示。', '點「即時更新中」就暫停。往下捲動時，清單也會停住不動。新日誌會先收在頂部的按鈕裡，點一下才顯示。']],
  ]],
  views: [['Four ways to look', '四种看法', '四種看法'], [
    [ui.allTab, ['One sentence per line, the newest on top. Three or more moves in a row become one row; click it to see every move.', '每条日志是一句话，最新的在最上面。连续三步以上的操作会收成一行，点开就看到每一步。', '每條日誌是一句話，最新的在最上面。連續三步以上的操作會收成一行，點開就看到每一步。']],
    [ui.table, ['The button above the list. One row per line and one column per field, like Excel. Click a column title to sort, to pick values or to hide the column. “Columns” picks which ones to show. A column that is empty in every shown line is left out.', '按钮在列表上方。像 Excel 一样，一条日志一行，一个字段一列。点列的标题可以排序、勾选要看的值，或隐藏这一列。“列”可以选要显示哪些列。所有显示的日志都没有内容的列会自动收起。', '按鈕在清單上方。像 Excel 一樣，一條日誌一列，一個欄位一欄。點欄的標題可以排序、勾選要看的值，或隱藏這一欄。「欄」可以選要顯示哪些欄。所有顯示的日誌都沒有內容的欄會自動收起。']],
    [ui.issuesTab, ['The same problem is one card, with how often it happened. Open it for the place in the code and what happened around it. After a fix, reload this page to clear old errors.', '同一个问题合成一张卡，写着发生了几次。点开能看到代码哪里出错，以及前后发生了什么。修好以后刷新页面，旧的错误就会消失。', '同一個問題合成一張卡，寫著發生了幾次。點開能看到程式碼哪裡出錯，以及前後發生了什麼。修好以後重新整理頁面，舊的錯誤就會消失。']],
    [ui.rooms, ['One room from start to end, with a column per player for up to six players.', '一个房间从头到尾发生了什么。六人以内，每个玩家一列。', '一個房間從頭到尾發生了什麼。六人以內，每個玩家一欄。']],
  ]],
  find: [['Find lines', '找日志', '找日誌'], [
    [['Search', '搜索', '搜尋'], ['Looks in the sentences and in every field, such as a room code or an error message.', '会找句子和全部字段，例如房间号或报错文字。', '會找句子和全部欄位，例如房間代碼或錯誤文字。']],
    [['Filters', '筛选', '篩選'], ['Type, level, room, player and game each take several values. A line needs any one of them in a filter, and must pass every filter. Example: players B and C with type Chat shows only the chat of those two.', '类型、级别、房间、玩家和游戏都可以选好几个。同一个筛选里，符合其中一个就行；不同的筛选要同时符合。例如玩家选 B 和 C，类型选“聊天”，就只看这两个人的聊天。', '類型、級別、房間、玩家和遊戲都可以選好幾個。同一個篩選裡，符合其中一個就行；不同的篩選要同時符合。例如玩家選 B 和 C，類型選「聊天」，就只看這兩個人的聊天。']],
    [ui.time, ['Pick a start, an end or both, with date and time. Both begin at the first and last line of the log. The minutes you pick count too.', '可以改开始、结束，或两个都改，日期和时间都能选。一开始填的是日志的第一条和最后一条。选的那一分钟也算在内。', '可以改開始、結束，或兩個都改，日期和時間都能選。一開始填的是日誌的第一條和最後一條。選的那一分鐘也算在內。']],
    [ui.chart, ['One bar is one stretch of time. Red is errors, yellow is blocked or refused, grey is the rest. Click a bar to see only that time; it fills in the Time filter.', '一根代表一段时间。红色是出错，黄色是被拦下或被拒绝，灰色是其他。点一根，就只看那段时间，“时间”筛选也会跟着填好。', '一根代表一段時間。紅色是出錯，黃色是被攔下或被拒絕，灰色是其他。點一根，就只看那段時間，「時間」篩選也會跟著填好。']],
    [ui.group, ['Puts lines of the same room, player, game, type or level together.', '把同一个房间、玩家、游戏、类型或级别的日志放在一起。', '把同一個房間、玩家、遊戲、類型或級別的日誌放在一起。']],
    [ui.heartbeats, ['The server writes its own state once a minute. These lines are hidden until you click this button.', '服务器每分钟记录一次自己的状态。平时不显示，点这个按钮才出现。', '伺服器每分鐘記錄一次自己的狀態。平時不顯示，點這個按鈕才出現。']],
  ]],
  one: [['One line', '看一条日志', '看一條日誌'], [
    [['Details', '详情', '詳情'], ['Click a line for its reason, the place in the code and every field.', '点一条日志，会看到原因、代码哪里出错和全部字段。', '點一條日誌，會看到原因、程式碼哪裡出錯和全部欄位。']],
    [['Click a value', '点一个值', '點一個值'], ['Shows only the lines with that value. Click the green tag above the list to hide those lines instead.', '只看有同样值的日志。再点列表上方的绿色标签，就变成排除这些日志。', '只看有同樣值的日誌。再點清單上方的綠色標籤，就變成排除這些日誌。']],
    [['Click a field name', '点一个字段名', '點一個欄位名稱'], ['Opens this guide at that field.', '打开这份说明，并跳到那个字段。', '開啟這份說明，並跳到那個欄位。']],
    [ui.around, ['Clears the filters and jumps to this line among all others.', '清掉筛选，回到全部日志里这一条的位置。', '清掉篩選，回到全部日誌裡這一條的位置。']],
    [ui.copy, ['Copies the line, its meaning, the error and what happened around it. Made to paste to Claude or Codex.', '复制这条日志、它的意思、报错和前后发生的事。可以直接贴给 Claude 或 Codex。', '複製這條日誌、它的意思、錯誤和前後發生的事。可以直接貼給 Claude 或 Codex。']],
    [ui.export, ['Saves the lines shown now as JSON or CSV, or copies them as sentences. In the table view the CSV has the fields and the order of the table. JSON always has every field.', '把现在显示的日志存成 JSON 或 CSV，或者复制成一句句文字。在表格里导出 CSV，字段和顺序会跟表格一样。JSON 永远有全部字段。', '把現在顯示的日誌存成 JSON 或 CSV，或者複製成一句句文字。在表格裡匯出 CSV，欄位和順序會跟表格一樣。JSON 永遠有全部欄位。']],
  ]],
  labels: [['Labels', '标签', '標籤'], [
    [ui.bad, meanings.bad],
    [ui.warn, meanings.warn],
    [ui.no, meanings.no],
    [['Player A, B, C', '玩家 A、B、C', '玩家 A、B、C'], ['Letters in the order players appear in the log. The log has no names, only player IDs.', '按玩家在日志里出现的顺序编号。日志里没有玩家的名字，只有玩家 ID。', '按玩家在日誌裡出現的順序編號。日誌裡沒有玩家的名字，只有玩家 ID。']],
    [ui.codes, ['Shows the original name of every event, to search for it in the code.', '显示每件事在代码里的原名，方便去代码里搜索。', '顯示每件事在程式碼裡的原名，方便去程式碼裡搜尋。']],
    [['Not in the log', '日志里没有的', '日誌裡沒有的'], ['Chat text, hands of cards, login cookies and real network addresses are never logged.', '聊天内容、手牌、登录 Cookie 和真实的网络地址都不会记录。', '聊天內容、手牌、登入 Cookie 和真實的網路位址都不會記錄。']],
  ]],
};

export const guide = {
  open: ['Guide', '说明', '說明'],
  title: ['Guide to the server logs', '服务器日志说明', '伺服器日誌說明'],
  search: ['Search features, fields and values', '搜索功能、字段或值', '搜尋功能、欄位或值'],
  features: ['Features', '功能', '功能'],
  types: ['Types and events', '类型和事件', '類型和事件'],
  fields: ['Fields', '字段', '欄位'],
  reasons: ['Reasons', '原因', '原因'],
  values: ['{n} possible values', '可能的值（{n} 个）', '可能的值（{n} 個）'],
  plain: ['Lines the server did not write itself, such as text from npm or Node.', '不是服务器自己写的日志，例如 npm 或 Node 印出来的文字。', '不是伺服器自己寫的日誌，例如 npm 或 Node 印出來的文字。'],
  none: ['Nothing found.', '没有找到。', '沒有找到。'],
  about: ['What does this field mean?', '这个字段是什么意思？', '這個欄位是什麼意思？'],
};

const levelNotes = {
  fatal: ['The server could not go on and stopped', '服务器撑不下去，停止了', '伺服器撐不下去，停止了'],
  error: ['Something broke and needs a fix', '有东西出错，需要修', '有東西出錯，需要修'],
  warn: ['Something was blocked; look when it keeps happening', '有东西被拦下，反复出现时才要查', '有東西被攔下，反覆出現時才要查'],
  info: ['Normal events, moves against the rules included', '平常的事，包括不符合规则的操作', '平常的事，包括不符合規則的操作'],
  debug: ['Small details. Only on this computer; Render does not log them', '更细的内容。只在这台电脑上有，Render 不会记录', '更細的內容。只在這台電腦上有，Render 不會記錄'],
};
const saveNotes = {
  healthy: ['Saving works', '存档正常', '存檔正常'],
  failed: ['The last save did not work', '上一次存档失败', '上一次存檔失敗'],
  disabled: ['Saving is off, so rooms are gone after a restart. This is how Render is set up', '没有开启存档，重启后房间就没有了。Render 上是这样设置的', '沒有開啟存檔，重新啟動後房間就沒有了。Render 上是這樣設定的'],
};
const settingNotes = { maxPlayers: ['Most players in the game', '最多几个人玩', '最多幾個人玩'], mode: ['Mode or variant of the game', '游戏的模式或变体', '遊戲的模式或變體'] };
const pick = (table, keys) => Object.fromEntries(keys.map(key => [key, table[key]]));

// [title, { field: [what it means, { value or nested field: what it means }] }]. The names of the fields are in devLogsCopy.js.
// `gameType` and `errorCode` get their values from the games themselves.
export const fieldGroups = [
  [['In every line', '每条都有', '每條都有'], {
    level: [['How serious the line is.', '这条日志有多严重。', '這條日誌有多嚴重。'], levelNotes],
    time: [['When it happened. The log uses UTC; the page shows the time of your computer. Lines copied from the terminal have only the time of day, so the page works out the day, counting back from today.', '什么时候发生的。日志里是 UTC 时间，页面会换成你电脑的时间。从终端复制的日志只有几点几分，日期是页面从今天往回推算的。', '什麼時候發生的。日誌裡是 UTC 時間，頁面會換成你電腦的時間。從終端機複製的日誌只有幾點幾分，日期是頁面從今天往回推算的。']],
    event: [['What happened, as a code name. See “Types and events” for all of them.', '发生了什么事，用代码名表示。全部都在“类型和事件”那一页。', '發生了什麼事，用程式碼名稱表示。全部都在「類型和事件」那一頁。']],
    result: [['How it went.', '结果怎么样。', '結果怎麼樣。'], {
      success: ['It worked', '成功', '成功'],
      rejected: ['The server refused it on purpose', '服务器按规则拒绝了', '伺服器按規則拒絕了'],
      failed: ['It went wrong and needs a look', '出错了，需要查', '出錯了，需要查'],
      restored: ['Saved rooms were loaded at the start', '启动时读回了存档的房间', '啟動時讀回了存檔的房間'],
      missing: ['There was no save file yet, as on the first start', '还没有存档文件，例如第一次启动', '還沒有存檔檔案，例如第一次啟動'],
      recovered: ['Saving works again after a failure', '存档失败过，现在恢复正常', '存檔失敗過，現在恢復正常'],
      disabled: ['Saving is turned off', '没有开启存档', '沒有開啟存檔'],
    }],
    service: [['Always the same: the name of this server.', '永远一样，是这个服务器的名字。', '永遠一樣，是這個伺服器的名字。'], { 'onlinegames-server': ["The server of Ken's Board Games", "Ken's Board Games 的服务器", "Ken's Board Games 的伺服器"] }],
    environment: [['Where the server runs.', '服务器在哪里运行。', '伺服器在哪裡執行。'], {
      production: ['The public site on Render', 'Render 上的正式网站', 'Render 上的正式網站'],
      development: ['npm run dev on a computer', '电脑上的 npm run dev', '電腦上的 npm run dev'],
    }],
    release: [['Which version of the code runs: the first 12 characters of the Git commit.', '正在运行哪个版本的代码：Git 提交编号的前 12 位。', '正在執行哪個版本的程式碼：Git 提交編號的前 12 位。'], { local: ['Not from Render, so there is no commit number', '不是从 Render 运行的，没有提交编号', '不是從 Render 執行的，沒有提交編號'] }],
    instanceId: [['Which run of the server wrote the line. A restart on this computer gives a new one, such as local-26144.', '是哪一次运行的服务器写的。在这台电脑上重启后会变，例如 local-26144。', '是哪一次執行的伺服器寫的。在這台電腦上重新啟動後會變，例如 local-26144。']],
  }],
  [['Who and where', '谁，在哪里', '誰，在哪裡'], {
    playerId: [['A fixed number for one browser, the same after a reconnect. The page shows it as player A, B, C.', '一个浏览器的固定编号，重新连接也不变。页面会显示成玩家 A、B、C。', '一個瀏覽器的固定編號，重新連線也不變。頁面會顯示成玩家 A、B、C。']],
    socketId: [['The number of one connection. Every reconnect gets a new one.', '这一次连接的编号，每次重新连接都会变。', '這一次連線的編號，每次重新連線都會變。']],
    previousSocketId: [['The connection that was replaced when the player moved to another tab or device.', '玩家换到另一个标签页或设备时，被取代的旧连接。', '玩家換到另一個分頁或裝置時，被取代的舊連線。']],
    previousHostId: [['The player who was host before.', '之前是房主的玩家。', '之前是房主的玩家。']],
    clientKey: [['A code made from the network address. The same network gives the same code, so you can see whether requests come from one place.', '用网络地址算出来的代号。同一个网络会得到同样的代号，可以看出请求是不是来自同一个地方。', '用網路位址算出來的代號。同一個網路會得到同樣的代號，可以看出請求是不是來自同一個地方。']],
    gameType: [['Which game.', '哪个游戏。', '哪個遊戲。'], 'games'],
    roomId: [['The room code in the link.', '房间号，跟链接里的一样。', '房間代碼，跟連結裡的一樣。']],
    roomStatus: [['What the room was doing.', '房间当时在做什么。', '房間當時在做什麼。'], {
      lobby: ['Waiting, no game is running', '在等人，还没开始游戏', '在等人，還沒開始遊戲'],
      playing: ['A game is running', '正在玩', '正在玩'],
    }],
    seatIndex: [['Which seat, counted from 0. So 0 is seat 1.', '哪个座位，从 0 算起。所以 0 是 1 号位。', '哪個座位，從 0 算起。所以 0 是 1 號位。']],
    playerCount: [['How many players started the game.', '有几个玩家开始了这局游戏。', '有幾個玩家開始了這局遊戲。']],
    memberCount: [['How many people are in the room, spectators included.', '房间里有几个人，包括观战的。', '房間裡有幾個人，包括觀戰的。']],
  }],
  [['What happened', '发生了什么', '發生了什麼'], {
    reason: [['Why it was refused, went wrong or ended. See “Reasons” for all of them.', '为什么被拒绝、出错或结束。全部都在“原因”那一页。', '為什麼被拒絕、出錯或結束。全部都在「原因」那一頁。']],
    errorCode: [['The exact rule a move broke, as the game names it. Players see the text on the right. Catan has no codes. When the server fails to start, it is a code such as ERR_MODULE_NOT_FOUND.', '操作违反了哪条规则，由游戏自己命名，右边是玩家看到的提示。卡坦岛没有代码。如果是服务器启动失败，这里会是 ERR_MODULE_NOT_FOUND 之类的代码。', '操作違反了哪條規則，由遊戲自己命名，右邊是玩家看到的提示。卡坦島沒有代碼。如果是伺服器啟動失敗，這裡會是 ERR_MODULE_NOT_FOUND 之類的代碼。'], 'gameErrors'],
    actionType: [['Which move the player made.', '玩家做了什么操作。', '玩家做了什麼操作。'], moves],
    action: [['Whether the player sat down or stood up.', '是坐下还是离开座位。', '是坐下還是離開座位。'], { take: ['Took a seat', '坐下', '坐下'], leave: ['Left the seat', '离开座位', '離開座位'] }],
    clientEvent: [['What the page asked the server to do.', '页面请服务器做什么。', '頁面請伺服器做什麼。'], {
      SYNC_TIME: ['Set the countdown to the clock of the server', '跟服务器对时，让倒计时准确', '跟伺服器對時，讓倒數計時準確'],
      JOIN_OR_CREATE_ROOM: ['Join a room or make one', '加入或创建房间', '加入或建立房間'],
      REJOIN_ROOM: ['Go back to a room after a reload or a drop', '刷新或掉线后回到房间', '重新整理或斷線後回到房間'],
      LEAVE_ROOM: ['Leave the room', '离开房间', '離開房間'],
      RENAME: ['Change the player name', '改名字', '改名字'],
      CHANGE_SETTINGS: ['Change the room settings', '改房间设置', '改房間設定'],
      TAKE_SEAT: ['Sit down', '坐下', '坐下'],
      LEAVE_SEAT: ['Stand up', '离开座位', '離開座位'],
      START_GAME: ['Start the game', '开始游戏', '開始遊戲'],
      GAME_ACTION: ['Make a move; actionType says which', '做一步操作，看 actionType 就知道是哪一步', '做一步操作，看 actionType 就知道是哪一步'],
      RESTART_GAME: ['Restart the game', '重新开始游戏', '重新開始遊戲'],
      END_GAME: ['End the game early', '提前结束游戏', '提前結束遊戲'],
      PLAYER_REJOINED: ['Tell the room that the player is back in the game', '告诉大家这个玩家回到游戏了', '告訴大家這個玩家回到遊戲了'],
      CHAT_MESSAGE: ['Send a chat message', '发聊天消息', '發聊天訊息'],
      SEND_REACTION: ['Send a quick reaction', '发一个表情反应', '發一個表情反應'],
      DEV_SEED_STATE: ['Load a test scenario; only on this computer', '载入测试场景，只在这台电脑上有', '載入測試場景，只在這台電腦上有'],
      DEV_DESTROY_ROOM: ['Close a test room; only on this computer', '关闭测试房间，只在这台电脑上有', '關閉測試房間，只在這台電腦上有'],
    }],
    joinType: [['Whether the player was in this room before.', '玩家之前在不在这个房间。', '玩家之前在不在這個房間。'], {
      new_member: ['First time in this room', '第一次进这个房间', '第一次進這個房間'],
      existing_member: ['Was already in it, for example with the link open twice', '本来就在里面，例如又打开了一次链接', '本來就在裡面，例如又開了一次連結'],
    }],
    leaveType: [['What leaving did.', '离开之后怎么处理。', '離開之後怎麼處理。'], {
      removed: ['No longer in the room', '不再属于这个房间', '不再屬於這個房間'],
      marked_offline: ['Left during a game: the seat stays, and the player can come back', '游戏进行中离开：位置保留，之后可以回来', '遊戲進行中離開：位置保留，之後可以回來'],
    }],
    creation: [['How the room was made.', '房间是怎么来的。', '房間是怎麼來的。'], {
      explicit: ['Somebody chose to make a room', '有人创建了房间', '有人建立了房間'],
      join_missing_room: ['Somebody joined a code with no room, so it was made', '有人加入一个不存在的房间号，就用这个号码开了房间', '有人加入一個不存在的房間代碼，就用這個代碼開了房間'],
    }],
    completionSource: [['What the last move of the game was.', '最后一步是谁做的。', '最後一步是誰做的。'], {
      game_action: ['A player made it', '玩家自己操作的', '玩家自己操作的'],
      timeout: ['Time ran out and the server made it', '超时，由系统代为操作', '逾時，由系統代為操作'],
    }],
    changedKeys: [['Which room settings were changed.', '改了哪些房间设置。', '改了哪些房間設定。'], settingNotes],
    settings: [['The new values of those settings.', '那些设置的新内容。', '那些設定的新內容。'], settingNotes],
    characterCount: [['Length of the chat message. The text itself is not logged.', '聊天消息有几个字。内容不会记录。', '聊天訊息有幾個字。內容不會記錄。']],
    sessionState: [['Which connection of the player dropped.', '断开的是玩家的哪个连接。', '斷開的是玩家的哪個連線。'], {
      current: ['The one in use', '正在用的连接', '正在用的連線'],
      stale: ['An old one; the player already uses a newer one', '旧的连接，玩家已经换到新的', '舊的連線，玩家已經換到新的'],
    }],
    roomEffect: [['What the drop did to the room.', '断开之后，房间有什么变化。', '斷開之後，房間有什麼變化。'], {
      marked_offline: ['The player is shown as offline', '玩家显示为离线', '玩家顯示為離線'],
      none: ['Nothing changed', '没有变化', '沒有變化'],
    }],
    durationMs: [['How long it took. 1000 is one second. Most moves take under 10.', '花了多少时间，1000 是一秒。操作通常不到 10。', '花了多少時間，1000 是一秒。操作通常不到 10。']],
  }],
  [['Limits', '上限', '上限'], {
    scope: [['Which kind of request came too often.', '哪一种请求太多了。', '哪一種請求太多了。'], pick(reasons, ['join_session', 'join_address', 'chat_session', 'socket_event'])],
    effect: [['What the server did about it.', '服务器因此做了什么。', '伺服器因此做了什麼。'], { disconnected: ['Closed the connection; the page connects again by itself', '断开了连接，页面会自己重新连上', '中斷了連線，頁面會自己重新連上'] }],
    limit: [['The highest number allowed.', '最多允许多少。', '最多允許多少。']],
    current: [['The number at that moment, to compare with the limit.', '当时有多少，可以跟上限比较。', '當時有多少，可以跟上限比較。']],
    windowMs: [['The limit counts requests within this time. 60000 is one minute.', '在这段时间里计算次数，60000 是一分钟。', '在這段時間裡計算次數，60000 是一分鐘。']],
    offlineThresholdMs: [['A room closes after everybody was offline for this long. 86400000 is 24 hours.', '所有人离线超过这么久，房间就关闭。86400000 是 24 小时。', '所有人離線超過這麼久，房間就關閉。86400000 是 24 小時。']],
  }],
  [['Start and room saves', '启动和存档', '啟動和存檔'], {
    port: [['The port the server listens on. On this computer it is 3000.', '服务器使用的端口。在这台电脑上是 3000。', '伺服器使用的連接埠。在這台電腦上是 3000。']],
    games: [['How many games can be played.', '有几个游戏可以玩。', '有幾個遊戲可以玩。']],
    count: [['How many games loaded.', '成功载入了几个游戏。', '成功載入了幾個遊戲。']],
    gameTypes: [['Which games loaded.', '载入了哪些游戏。', '載入了哪些遊戲。'], 'games'],
    rejectedGameTypes: [['Which games could not load. Empty is good.', '哪些游戏载入失败。空的就是没问题。', '哪些遊戲載入失敗。空的就是沒問題。'], 'games'],
    missingMethod: [['A game was refused because it lacks this code.', '游戏缺少这段代码，所以没有载入。', '遊戲缺少這段程式碼，所以沒有載入。'], { getStateForPlayer: ['Decides what each player may see', '决定每个玩家能看到什么', '決定每個玩家能看到什麼'] }],
    logLevel: [['The lowest level that is logged. With info, debug lines are left out.', '最低记录到哪个级别。如果是 info，就没有 debug 的日志。', '最低記錄到哪個級別。如果是 info，就沒有 debug 的日誌。'], levelNotes],
    signal: [['What told the server to stop.', '是什么让服务器停止的。', '是什麼讓伺服器停止的。'], {
      SIGTERM: ['The system asked, as Render does for a new version', '系统要求停止，例如 Render 换上新版本', '系統要求停止，例如 Render 換上新版本'],
      SIGINT: ['Somebody pressed Ctrl+C', '有人按了 Ctrl+C', '有人按了 Ctrl+C'],
    }],
    persistence: [['Whether rooms are being saved.', '房间存档的状态。', '房間存檔的狀態。'], saveNotes],
    previousState: [['The state before saving worked again.', '恢复正常之前的状态。', '恢復正常之前的狀態。'], { failed: saveNotes.failed }],
    storage: [['Where rooms are saved.', '房间存在哪里。', '房間存在哪裡。'], { filesystem: ['In a file on the disk', '存在磁盘的一个文件里', '存在磁碟的一個檔案裡'] }],
    debounceMs: [['How long the server waits after a change before it saves.', '有改动后，等多久才存档。', '有變更後，等多久才存檔。']],
    roomCount: [['How many saved rooms came back.', '恢复了几个存档的房间。', '復原了幾個存檔的房間。']],
    invalidRooms: [['How many saved rooms were damaged and left out.', '有几个存档的房间损坏，没有恢复。', '有幾個存檔的房間損毀，沒有復原。']],
    expectedVersion: [['The save version this server can read. The file has another one.', '这个服务器能读的存档版本，而文件是另一个版本。', '這個伺服器能讀的存檔版本，而檔案是另一個版本。']],
  }],
  [['Heartbeat and connections', '心跳和连接', '心跳和連線'], {
    liveSockets: [['Open connections. One browser tab is one connection.', '现在有几个连接。一个标签页算一个。', '現在有幾個連線。一個分頁算一個。']],
    activeRoomCount: [['How many rooms this player was in when they connected.', '这个玩家连上时，在几个房间里。', '這個玩家連上時，在幾個房間裡。']],
    intervalSeconds: [['Seconds between two heartbeats.', '两次心跳相隔几秒。', '兩次心跳相隔幾秒。']],
    uptimeSeconds: [['Seconds since the server started. A small number means it just restarted.', '服务器启动了多少秒。数字很小就是刚重启过。', '伺服器啟動了多少秒。數字很小就是剛重新啟動過。']],
    roomsTotal: [['How many rooms exist.', '一共有几个房间。', '一共有幾個房間。']],
    roomsByGame: [['How many rooms each game has.', '每个游戏各有几个房间。', '每個遊戲各有幾個房間。'], 'games'],
    activeGames: [['How many rooms are playing.', '有几个房间正在玩。', '有幾個房間正在玩。']],
    retainedMembers: [['People in all rooms, offline ones included.', '所有房间里的人数，离线的也算。', '所有房間裡的人數，離線的也算。']],
    onlineMembers: [['People in all rooms who are online.', '所有房间里在线的人数。', '所有房間裡在線的人數。']],
    turnTimers: [['Rooms with a turn countdown running.', '有几个房间正在回合倒计时。', '有幾個房間正在回合倒數計時。']],
    memory: [['How much memory the server uses. 1048576 is 1 MB.', '服务器用了多少内存。1048576 是 1 MB。', '伺服器用了多少記憶體。1048576 是 1 MB。'], {
      rssBytes: ['Everything together. This one is enough to watch', '全部加起来，平时看这个就够了', '全部加起來，平時看這個就夠了'],
      heapUsedBytes: ['Data of the program in use now', '程序数据现在用掉的', '程式資料現在用掉的'],
      heapTotalBytes: ['Reserved for data of the program', '为程序数据预留的', '為程式資料預留的'],
      externalBytes: ['Data outside of that, such as network buffers', '上面之外的数据，例如网络缓冲', '上面之外的資料，例如網路緩衝'],
    }],
    eventLoopDelayMs: [['How long work waits before the server gets to it. 20 to 35 is normal even without players. Several hundred feels slow.', '要等多久服务器才有空处理。没人玩时也有 20 到 35，这是正常的。到几百就会觉得卡。', '要等多久伺服器才有空處理。沒人玩時也有 20 到 35，這是正常的。到幾百就會覺得卡。'], {
      p50: ['The usual wait', '平常要等多久', '平常要等多久'],
      p99: ['99 of 100 waits are shorter than this', '100 次里有 99 次比这个快', '100 次裡有 99 次比這個快'],
      max: ['The longest wait', '最久的一次', '最久的一次'],
    }],
    counters: [['How often things happened since the last heartbeat.', '从上一次心跳到现在，各发生了几次。', '從上一次心跳到現在，各發生了幾次。'], {
      connectionsAccepted: ['New connections', '新的连接', '新的連線'],
      'connectionsRejected.origin': ['Refused, came from another website', '拒绝：来自别的网站', '拒絕：來自別的網站'],
      'connectionsRejected.capacity': ['Refused, too many connections', '拒绝：连接数已满', '拒絕：連線數已滿'],
      'connectionsRejected.rateLimit': ['Refused, one network connected too often', '拒绝：同一个网络连得太频繁', '拒絕：同一個網路連得太頻繁'],
      'roomActions.success': ['Room actions that worked, such as joining', '成功的房间动作，例如加入', '成功的房間動作，例如加入'],
      'roomActions.rejected': ['Room actions that were refused', '被拒绝的房间动作', '被拒絕的房間動作'],
      'gameActions.success': ['Moves that worked', '成功的操作', '成功的操作'],
      'gameActions.rejected': ['Moves that were refused', '被拒绝的操作', '被拒絕的操作'],
      'gameActions.failed': ['Moves on which the game code crashed', '让游戏代码出错的操作', '讓遊戲程式碼出錯的操作'],
      'rateLimitDrops.socketEvent': ['Dropped, too many requests on one connection', '丢掉：一个连接的请求太多', '丟掉：一個連線的請求太多'],
      'rateLimitDrops.join': ['Dropped, too many join requests', '丢掉：加入请求太多', '丟掉：加入請求太多'],
      'rateLimitDrops.chat': ['Dropped, too many chat messages', '丢掉：聊天消息太多', '丟掉：聊天訊息太多'],
      'rateLimitDrops.reaction': ['Dropped, too many reactions', '丢掉：表情反应太多', '丟掉：表情反應太多'],
      'reactions.accepted': ['Reactions sent', '发出的表情反应', '發出的表情反應'],
      'reactions.dropped': ['Reactions dropped, too many', '太多而丢掉的表情反应', '太多而丟掉的表情反應'],
      'reactions.invalid': ['Reactions that were empty or malformed', '空的或格式不对的表情反应', '空的或格式不對的表情反應'],
      persistenceWriteFailures: ['Room saves that failed', '失败的房间存档', '失敗的房間存檔'],
      staleSocketEvents: ['Requests from an old connection, ignored', '来自旧连接而被忽略的请求', '來自舊連線而被忽略的請求'],
    }],
  }],
  [['Errors and other text', '报错和其他文字', '錯誤和其他文字'], {
    err: [['The error itself. The stack is the part that shows where to fix it.', '报错的内容。要知道去哪里修，看 stack。', '錯誤的內容。要知道去哪裡修，看 stack。'], {
      type: ['Kind of error, such as TypeError', '错误的种类，例如 TypeError', '錯誤的種類，例如 TypeError'],
      name: ['Same as the kind, for errors about room saves', '跟种类一样，存档出错时才有', '跟種類一樣，存檔出錯時才有'],
      message: ['What went wrong', '出了什么错', '出了什麼錯'],
      code: ['Code of the system, such as EACCES: no permission for the file', '系统的错误代码，例如 EACCES 是没有权限读写文件', '系統的錯誤代碼，例如 EACCES 是沒有權限讀寫檔案'],
      stack: ['File and line of the code; the first line below the message is the place', '哪个文件的哪一行。报错信息下面的第一行就是出错的位置', '哪個檔案的哪一行。錯誤訊息下面的第一行就是出錯的位置'],
    }],
    msg: [['The error message once more, added by the logger.', '报错信息，由记录日志的工具再写一次。', '錯誤訊息，由記錄日誌的工具再寫一次。']],
    method: [['How the page was asked for. GET means read.', '用什么方式请求网页。GET 是读取。', '用什麼方式請求網頁。GET 是讀取。']],
    path: [['Which address was asked for.', '请求的是哪个网址。', '請求的是哪個網址。']],
    statusCode: [['What the browser got as an answer.', '浏览器得到的回应。', '瀏覽器得到的回應。'], { 500: ['Error on the server', '服务器出错', '伺服器出錯'] }],
    text: [['The line as it is, when it is not a log line of the server. This page adds the field.', '不是服务器日志的那一行原文。这个字段是页面加上去的。', '不是伺服器日誌的那一行原文。這個欄位是頁面加上去的。']],
  }],
];
