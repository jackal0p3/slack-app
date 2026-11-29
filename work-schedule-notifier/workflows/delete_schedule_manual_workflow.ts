import { DefineWorkflow, Schema } from "deno-slack-sdk/mod.ts";
import { OpenDeleteScheduleModalFunction } from "../functions/open_delete_schedule_modal_function.ts";
import { DeleteScheduleManualFunction } from "../functions/delete_schedule_manual_function.ts";
import { PostMessageFunction } from "../functions/post_message_function.ts";

/**
 * 登録された勤怠予定を削除するワークフロー
 */
const DeleteScheduleManualWorkflow = DefineWorkflow({
  callback_id: "delete_schedule_manual_workflow",
  title: "勤怠予定の削除",
  description: "",
  input_parameters: {
    properties: {
      interactivity: {
        type: Schema.slack.types.interactivity,
      },
      channel: {
        type: Schema.slack.types.channel_id,
      },
      user: {
        type: Schema.slack.types.user_id,
      },
    },
    required: ["interactivity", "channel", "user"],
  },
});

/**
 * Step1：
 * 削除する勤怠予定を選択するためのモーダルを表示する
 *
 * OpenForm は選択肢を動的に設定できないため、カスタム関数から Block Kit のモーダルを開く。
 * 操作がキャンセルまたは勤怠予定が未登録の場合は、後続ステップでは削除と投稿を行わない。
 */
const inputFormStep = DeleteScheduleManualWorkflow.addStep(
  OpenDeleteScheduleModalFunction,
  {
    user: DeleteScheduleManualWorkflow.inputs.user,
    interactivity: DeleteScheduleManualWorkflow.inputs.interactivity,
  },
);

/**
 * Step2：
 * モーダルで選択された勤怠予定を Datastore から削除し、削除完了メッセージを生成する
 *
 * 勤怠予定が選択されなかった場合（キャンセル、または未登録）は削除せず、is_skipped: true を返す。
 */
const deleteScheduleStep = DeleteScheduleManualWorkflow.addStep(
  DeleteScheduleManualFunction,
  {
    user: DeleteScheduleManualWorkflow.inputs.user,
    schedule_id: inputFormStep.outputs.selected_schedule_id,
  },
);

/**
 * Step3：
 * 勤怠予定の削除完了メッセージをチャンネル（環境変数 NOTICE_CHANNEL_ID）に投稿する
 * （削除を行わなかった場合は投稿しない）
 */
DeleteScheduleManualWorkflow.addStep(PostMessageFunction, {
  message: deleteScheduleStep.outputs.deleted_schedule_message,
  skip_post: deleteScheduleStep.outputs.is_skipped,
});

export default DeleteScheduleManualWorkflow;
