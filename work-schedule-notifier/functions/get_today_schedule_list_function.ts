import { DefineFunction, Schema, SlackFunction } from "deno-slack-sdk/mod.ts";
import { getWorkTypesLabel } from "../types/work_type.ts";
import { formatDateWithWeekday } from "../utils/date_format.ts";
import type WorkScheduleDatastore from "../datastores/work_schedule.ts";

/** 一覧に表示する最大件数 */
const MAX_DISPLAY_COUNT = 50;

/**
 * 当日お知らせ用の勤怠予定一覧を取得する関数
 */
export const GetTodayScheduleFunction = DefineFunction({
  callback_id: "get_today_schedule_list_function",
  title: "当日の勤怠予定一覧の取得(Func)",
  description: "",
  source_file: "functions/get_today_schedule_list_function.ts",
  input_parameters: {
    properties: {},
    required: [],
  },
  output_parameters: {
    properties: {
      /** 当日の勤怠予定一覧メッセージ（mrkdwn 形式） */
      today_schedule_list_message: {
        type: Schema.types.string,
      },
      /** 当日の勤怠予定が 0 件かどうか */
      is_empty: {
        type: Schema.types.boolean,
      },
    },
    required: ["today_schedule_list_message", "is_empty"],
  },
});

/**
 * Datastore から当日（ワークフロー実行日）の全ユーザーの勤怠予定一覧を取得し、お知らせ用のメッセージを返却する
 *
 * @param {Object} client Slack API クライアント
 *
 * @returns {Promise<{outputs: {today_schedule_list_message: string}} | {error: string}>}
 */
export default SlackFunction(
  GetTodayScheduleFunction,
  async ({ client }) => {

    // 実行日 (JST) を YYYY-MM-DD 形式で取得する（スウェーデン形式だと一回で取得できる）
    const today = new Intl.DateTimeFormat("sv-SE", {
      timeZone: "Asia/Tokyo",
    }).format(new Date());

    // datastore から実行日と同じ日付の勤怠予定を全件取得する
    // NOTE: query は、1 回の呼び出しで返す件数に上限があり、絞り込みはデータを取得した後にかかるため、続きのデータが残っている可能性がある。
    //       そのため、全データを読み込むためには next_cursor が空になるまで繰り返し読み込む。
    const workSchedules = [];
    let cursor: string | undefined;
    do {
      const queryResponse = await client.apps.datastore.query<
        typeof WorkScheduleDatastore.definition
      >({
        datastore: "work_schedule",
        expression: "#date = :today",
        expression_attributes: { "#date": "date" },
        expression_values: { ":today": today },
        cursor,
      });

      if (!queryResponse.ok) {
        return {
          error: `当日の勤怠予定一覧の取得に失敗しました。: ${queryResponse.error}`,
        };
      }

      workSchedules.push(...(queryResponse.items ?? []));
      cursor = queryResponse.response_metadata?.next_cursor || undefined;
    } while (cursor);

    const todayLabel = formatDateWithWeekday(today);

    // 当日の勤怠予定が未登録の場合（is_empty: true により、後続ステップで投稿はスキップされる）
    if (workSchedules.length === 0) {
      console.log(
        `本日（${todayLabel}）の勤怠予定はありません。`,
      );

      return {
        outputs: {
          today_schedule_list_message: "",
          is_empty: true,
        },
      };
    }

    // ユーザー（ユーザー ID）の昇順、同一ユーザー内では登録日時の昇順に並べる
    workSchedules.sort((a, b) =>
      a.user_id.localeCompare(b.user_id) ||
      (a.created_at ?? "").localeCompare(b.created_at ?? "")
    );

    // 表示件数は最大 50 件までとする（メッセージが長くなりすぎないようにするため）
    const displayItems = workSchedules.slice(0, MAX_DISPLAY_COUNT);

    // 当日の勤怠予定一覧メッセージを生成する
    const itemLines = displayItems.map((item) => {
      const workType = getWorkTypesLabel(item.work_type);
      const detail = item.detail || "";

      return `<@${item.user_id}>, ${workType}, ${detail}`;
    });

    const todayScheduleListMessage = [
      `:bell: <!here> 本日（${todayLabel}）の勤怠予定\n`,
      "ユーザー, 勤怠予定, 詳細",
      "--------------------------------------",
      ...itemLines,
    ].join("\n");

    return {
      outputs: {
        today_schedule_list_message: todayScheduleListMessage,
        is_empty: false,
      },
    };
  },
);
