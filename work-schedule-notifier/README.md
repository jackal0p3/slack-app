# 勤怠連絡アプリ（「勤怠れんらく」）

登録した勤怠予定（休暇・在宅勤務・時差出勤など）を Slack
チャンネルでお知らせする Slack アプリです。\
[Deno Slack SDK](https://docs.slack.dev/tools/deno-slack-sdk/)
で作られています。

## 機能

| 機能               | 起動方法                   | 内容                                                                       |
| ------------------ | -------------------------- | -------------------------------------------------------------------------- |
| 勤怠予定の登録     | ショートカット（リンク）   | フォームで日付・勤怠区分・詳細を入力して登録し、通知先チャンネルに投稿する |
| 勤怠予定の削除     | ショートカット（リンク）   | 自分が登録した予定の一覧から選んで削除し、通知先チャンネルに投稿する       |
| 勤怠予定一覧の表示 | ショートカット（リンク）   | 今日以降の予定一覧を、実行した人にだけ見えるメッセージで表示する           |
| 勤怠予定のお知らせ | 定期実行（平日 8:55 JST）  | 当日の勤怠予定を通知先チャンネルに投稿する                                 |
| 勤怠予定の自動削除 | 定期実行（平日 18:05 JST） | 当日以前の勤怠予定を Datastore から削除する                                |

### 勤怠区分

```
全休 / 午前休 / 午後休 / 時間休 / 在宅勤務 / 出社 / 時差出勤 / その他
```

1 件の予定につき最大 3 つまで選べます（例：「在宅勤務」と「時間休」）。\
時間休や時差出勤の時間帯は「詳細」欄に入力します。

## 使い方

1. 通知先チャンネルにブックマークされたショートカット（「勤怠予定の登録」など）をクリックします。
2. 表示されるフォームに入力して送信します。
3. 平日の朝 8:55 に、その日の予定が通知先チャンネルに投稿されます。

> 削除できるのは自分が登録した予定だけです。

## 前提条件

- Slack の **有料プラン** のワークスペース（Deno Slack SDK のアプリと Datastore
  は有料プラン限定です）
- [Slack CLI](https://docs.slack.dev/tools/slack-cli/)
- [Deno](https://deno.com/)

## セットアップ（ローカル実行）

```bash
# 1. Slack CLI でワークスペースにログイン
slack login

# 2. 環境変数ファイルを作成し、通知先チャンネル ID を設定
cp .env.example .env
# .env を編集: NOTICE_CHANNEL_ID=C0123456789

# 3. ローカルでアプリを起動
slack run
```

チャンネル ID は、Slack
でチャンネル名をクリックすると表示される「チャンネル詳細」の最下部で確認できます。

### トリガーの作成

アプリを起動しただけではトリガーは作られません。別のターミナルで以下を実行します。

```bash
# ショートカット
slack trigger create --trigger-def triggers/create_schedule_trigger.ts
slack trigger create --trigger-def triggers/delete_schedule_manual_trigger.ts
slack trigger create --trigger-def triggers/view_schedule_list_trigger.ts

# 定期実行
slack trigger create --trigger-def triggers/notice_schedule_job_trigger.ts
slack trigger create --trigger-def triggers/delete_schedule_job_trigger.ts
```

作成済みのトリガーは以下のコマンドで確認、削除できます。

```bash
# 作成済みのトリガー一覧を確認
slack trigger list

# 作成済みのトリガーを削除
slack trigger delete --trigger-id <ID>
```

## デプロイ

```bash
# 1. アプリをデプロイ
slack deploy

# 2. 通知先チャンネル ID を登録（デプロイ先では .env は読み込まれません）
slack env add NOTICE_CHANNEL_ID C0123456789

# 3. デプロイ先のアプリ用にトリガーを作成（「トリガーの作成」と同じコマンド）
```

ローカル実行用（`(local)`付き）のアプリとデプロイ済みのアプリは別のアプリとして扱われるため、トリガーと
Datastore もそれぞれ別になります。

### 再デプロイ時の登録済みデータの扱い

ソースを修正して `slack deploy` しても、Datastore
に登録済みのデータは基本的に残ります。\
デプロイで置き換わるのはコード（関数・ワークフロー・マニフェスト）だけで、データは
Slack 側に別に保存されているためです。\
ただし、次の変更をすると既存のデータが消えたり、使えなくなったりします。

| 変更内容                                            | データへの影響                                                       |
| --------------------------------------------------- | -------------------------------------------------------------------- |
| 関数・ワークフロー・トリガー・文言などの修正        | 影響なし                                                             |
| Datastore に項目（attribute）を追加する             | 影響なし（既存データの新しい項目は空になる）                         |
| Datastore から項目を削除する、型を変える            | その項目のデータが読めなくなったり、扱いが変わったりする可能性がある |
| `manifest.ts` の `datastores` から Datastore を外す | **Datastore ごと削除される**                                         |
| Datastore の `name`（`work_schedule`）を変える      | **別の Datastore として扱われ、元のデータは使えなくなる**            |
| `primary_key` を変える                              | 既存データとの整合性がなくなる（Datastore を作り直すことになる）     |
| `slack delete` でアプリを削除する                   | **データも削除される**                                               |

- データが消える変更をデプロイするときは、Slack CLI
  が警告や確認を表示することがあります。内容をよく読んでから進めてください。
- [datastores/work_schedule.ts](datastores/work_schedule.ts)
  を変更してデプロイする前には、[バックアップ](#データ一覧の取得)（`--to-file`）を取ってください。

### デプロイしたアプリの削除・アンインストール

```bash
# 念のため、先にデータをバックアップする
slack datastore query --datastore work_schedule '{}' --app deployed --to-file backup.jsonl

# アプリを削除する（アプリ本体と Datastore のデータをすべて削除）
slack app delete --app deployed

# データを残したまま、ワークスペースからアンインストールだけする
slack app uninstall --app deployed
```

| コマンド              | アプリ本体 | Datastore のデータ |
| --------------------- | ---------- | ------------------ |
| `slack app uninstall` | 残る       | 残る               |
| `slack app delete`    | 削除       | **削除**           |

- `slack app delete`（短縮形
  `slack delete`）で削除したアプリとデータは、**元に戻せません**。
- `--app`
  を省略すると、対象のアプリを選ぶプロンプトが表示されます。ローカル用のアプリを削除する場合は
  `--app local` を指定します。
- デプロイ済みのアプリは `slack app list` で確認できます。

## 注意点

- **定期トリガーの `start_time` は未来の日時にする必要があります。**\
  [notice_schedule_job_trigger.ts](triggers/notice_schedule_job_trigger.ts) と
  [delete_schedule_job_trigger.ts](triggers/delete_schedule_job_trigger.ts) の
  `start_time` が過去の日時のままだと、トリガーの作成に失敗します。\
  作成前に、翌営業日などの日時に書き換えてください（時刻はそのままにします）。

- 定期トリガーの `timezone: "Asia/Tokyo"` は削除しないでください。\
  省略すると曜日が UTC 基準で判定され、JST
  の月曜朝が日曜扱いになってスキップされます。

- [manifest.ts](manifest.ts) の `displayName`
  はボットユーザー名として使われるため、半角英数字・`-`・`_` しか使えません。\
  日本語を指定すると `slack run` 実行時に `bad_username`
  エラーになります。アプリの表示名は `name` で設定します。

## 開発

### ディレクトリ構成

```
.
├── manifest.ts      # アプリ定義（名前・スコープ・ワークフロー・Datastore）
├── workflows/       # ワークフロー（関数を組み合わせた処理の流れ）
├── functions/       # カスタム関数（Datastore 操作・メッセージ投稿など）
├── triggers/        # トリガー定義（ショートカット・定期実行）
├── datastores/      # Datastore 定義（work_schedule）
├── types/           # 勤怠区分などの型・定数
├── utils/           # 日付フォーマット・通知先チャンネル取得などの共通処理
└── assets/          # アプリアイコン
```

### Datastore の操作

勤怠予定は Datastore `work_schedule` に保存されます（定義は　
datastores/work_schedule.ts](datastores/work_schedule.ts)）。\
Slack CLI の `slack datastore` コマンドで直接確認・修正できます。

#### 項目

| 項目         | 型               | 例                                   | 説明                                                     |
| ------------ | ---------------- | ------------------------------------ | -------------------------------------------------------- |
| `id`         | 文字列（主キー） | `"3f2b9c1e-..."`                     | 登録時に `crypto.randomUUID()` で生成                    |
| `user_id`    | ユーザー ID      | `"U0123456789"`                      | 登録した Slack ユーザー                                  |
| `date`       | 日付             | `"2026-12-15"`                       | `YYYY-MM-DD` 形式                                        |
| `work_type`  | 文字列の配列     | `["work_from_home", "hourly_leave"]` | 値は [types/work_type.ts](types/work_type.ts) の `value` |
| `detail`     | 文字列           | `"16:00〜18:00"`                     | 任意                                                     |
| `created_at` | 文字列           | `"2026-12-14T01:30:00.000Z"`         | UTC の ISO 8601 形式                                     |

#### 対象アプリの選択

ローカル実行用のアプリとデプロイ済みのアプリは Datastore が別です。\
コマンド実行時に対象アプリを選ぶプロンプトが表示されます。\
`--app local` または `--app deployed` を付けると、プロンプトを省略できます。

#### データ一覧の取得

```bash
# 全件取得
slack datastore query --datastore work_schedule '{}'

# JSON 形式で出力
slack datastore query --datastore work_schedule '{}' --output json

# 件数を確認
slack datastore count --datastore work_schedule

# 条件を指定して取得（例：特定の日付の予定）
slack datastore query --datastore work_schedule \
  '{"expression": "#date = :date", "expression_attributes": {"#date": "date"}, "expression_values": {":date": "2026-12-15"}}'

# 条件を指定して取得（例：特定ユーザーの予定）
slack datastore query --datastore work_schedule \
  '{"expression": "#user = :user", "expression_attributes": {"#user": "user_id"}, "expression_values": {":user": "U0123456789"}}'

# ID を指定して 1 件取得
slack datastore get --datastore work_schedule '{"id": "<ID>"}'

# バックアップとして JSON Lines 形式でファイルに保存
slack datastore query --datastore work_schedule '{}' --to-file work_schedule_backup.jsonl
```

件数が多いと結果が分割されます。その場合は、出力された `cursor` を
`'{"cursor": "..."}'` として渡すと続きを取得できます。

#### データの追加

```bash
slack datastore put --datastore work_schedule \
  '{"item": {"id": "<ID>", "user_id": "U0123456789", "date": "2026-12-15", "work_type": ["work_from_home"], "detail": "", "created_at": "2026-12-14T01:30:00.000Z"}}'
```

- `id` には重複しない値を指定します（例：`uuidgen | tr 'A-Z' 'a-z'` で生成）。
- 既存の `id`
  を指定すると、その項目は**丸ごと置き換わります**。一部の項目だけ変更したい場合は、`put`
  の代わりに `update` を使います。

```bash
# 既存データの一部（detail）だけ変更
slack datastore update --datastore work_schedule '{"item": {"id": "<ID>", "detail": "15:00〜18:00"}}'
```

#### データの削除

```bash
# 1 件削除
slack datastore delete --datastore work_schedule '{"id": "<ID>"}'

# 複数件まとめて削除
slack datastore bulk-delete --datastore work_schedule '{"ids": ["<ID1>", "<ID2>"]}'
```

削除したデータは元に戻せません。削除前に `query` で対象を確認し、必要なら
`--to-file` でバックアップを取ってください。
