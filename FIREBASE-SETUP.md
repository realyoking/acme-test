# Acme Empire Firebase 設定（登入 + 存檔 + 多人 + 排行榜）

v0.19.0 起，成個 game 只用 Firebase，唔再用其他 multiplayer server：

- **登入**：用戶名 + 密碼（Firebase Authentication Email/Password，
  用戶名自動變做 `用戶名@acme-empire.game`，玩家唔會見到）
- **私人雲端存檔**：`acmeUsers/<uid>`，只有自己讀寫到
- **公開 profile**：`acmePublic/profiles/<uid>`，所有登入玩家讀到、
  只有自己寫到。入面有校長名、大廈等級、金幣、累積賺錢、公開數據
  （座位/老師/學生/聲譽/學費/老師種類）、補習街同地皮、在線狀態、
  最後上線時間、位置、傳單 boost。**唔包含私人存檔內容。**
- **持久地皮**：`acmePublic/streets/<街號>/plots/<地皮號> = uid`。
  第一次入補習街會 claim 最低空地（一條街 16 間，滿咗去下一條街），
  之後每次返嚟都係同一間。離線嗰陣大廈、招牌同數據照留喺街，
  只係冇咗行嚟行去嘅 avatar；在線狀態靠 `onDisconnect` 自動變離線。
- **全服排行榜**：讀晒所有 `acmePublic/profiles`，跟大廈等級、再跟
  金幣排，**離線玩家都計**，會顯示 🟢在線 / ⚪離線同最後上線時間。
  登入或者同步存檔嗰陣就會發布/更新自己個公開 profile，
  唔使入過補習街都上到榜。不過 v0.19.0 之後一次都未登入過嘅舊帳號，
  要等佢下次登入先會出現（私人存檔唔可以俾人列出嚟）。
- **行街學生**：喺自己部機模擬，揀補習街上嘅持久中心（離線中心都計）；
  只有入自己嗰間先有獎金，唔會假報人哋收到學生。

如果 Firebase 連唔到、未登入、或者下面新 Rules 未 Publish，
補習街會照開，但用清楚標明嘅「模擬對手」頂住，排行榜亦會標明係模擬；
Rules Publish 之後 refresh 就會變返真玩家，唔使改 code。

## 1. Firebase project（已經開好）

而家用緊嘅 project 同 `firebaseConfig` 已經寫咗喺 `auth.js` 頂部。
config 入面啲 key 唔係密碼，貼喺公開 repo 冇問題，安全靠 Rules。

新 project 由零開嘅話：

1. https://console.firebase.google.com → **Add project**
2. **Build → Authentication** → 開 **Email/Password**（Email link 唔使）
3. **Build → Realtime Database** → Create Database →
   地區 **asia-southeast1（新加坡）** → **Start in locked mode**
4. **Authentication → Settings → Authorized domains** →
   Add domain `realyoking.github.io`
5. **Project settings → Your apps → Web** 拎 `firebaseConfig`
   （`databaseURL` 好重要）貼入 `auth.js`

## 2. Realtime Database Rules（v0.19.0 必須 Publish 呢段）

**Realtime Database → Rules** 分頁，成段換成下面呢段 → **Publish**：

```json
{
  "rules": {
    "acmeUsers": {
      "$uid": {
        ".read": "auth != null && auth.uid === $uid",
        ".write": "auth != null && auth.uid === $uid"
      }
    },
    "acmePublic": {
      ".read": "auth != null",
      "profiles": {
        "$uid": {
          ".write": "auth != null && auth.uid === $uid"
        }
      },
      "streets": {
        "$street": {
          "plots": {
            "$plot": {
              ".write": "auth != null && newData.val() === auth.uid && (!data.exists() || data.val() === auth.uid)"
            }
          }
        }
      }
    }
  }
}
```

意思：

- 私人存檔照舊只有自己掂到，人哋改唔到你啲金幣存檔。
- 公開 profile 所有登入玩家睇到（排行榜/離線大廈要用），
  但只有自己改到自己嗰份。
- 地皮只可以 claim 做自己個 uid，而且只可以 claim 空地或者自己本身塊地，
  搶唔到人哋間補習社。

⚠️ 未 Publish 呢段新 Rules 之前，`acmePublic` 會 permission-denied：
登入同私人雲端存檔照常，但補習街會顯示「Firebase 權限未開通」
同模擬對手，排行榜唔會係全服。Publish 完 refresh 就正常。

## 3. 部署

```bash
python3 ~/workspace/upload-acme.py index.html auth.js street.js street-core.js README.md FIREBASE-SETUP.md
```

部署之後流程：splash → loading → **登入／註冊** → Home；
賺夠 $500 解鎖補習街，入去會 claim 自己塊持久地皮。
設定入面有帳號名、版本同登出掣；登出會即刻將自己標做離線，
但大廈同排行榜名次照留低。
