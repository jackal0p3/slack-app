# slack-app

自作の Slack アプリをまとめたリポジトリです。\
アプリごとにディレクトリを分けています。セットアップ・デプロイ・運用の手順は、各アプリの README を参照してください。

## アプリ一覧

| ディレクトリ | アプリ名 | 概要 |
| --- | --- | --- |
| [work-schedule-notifier](work-schedule-notifier/) | 勤怠れんらく | 登録した勤怠予定（休暇・在宅勤務など）を、平日の朝に Slack チャンネルへ通知する |

## 共通の前提条件

- [Slack CLI](https://docs.slack.dev/tools/slack-cli/)
- [Deno](https://deno.com/)
- Slack の有料プランのワークスペース（Deno Slack SDK で作るアプリに必要）

## ディレクトリ構成

```
.
├── README.md                  # このファイル
└── work-schedule-notifier/    # 勤怠れんらく（Deno Slack SDK）
```

Slack CLI のコマンド（`slack run`・`slack deploy` など）は、各アプリのディレクトリに移動してから実行します。

```bash
cd work-schedule-notifier
slack run
```

## アプリの追加

新しいアプリは、ルート直下に新しいディレクトリとして作ります。

```bash
slack create <アプリのディレクトリ名>
```

追加したら、上の「アプリ一覧」と「ディレクトリ構成」に追記してください。
