import { motion } from 'framer-motion';
import type { AiActionPayload, ApprovedActionName, DynamicUiPayload } from '../../types/interactai';
import { DailyPlannerCard } from './DailyPlannerCard';
import {
  ActionButtonsView,
  CalendarView,
  ConfirmationDialogView,
  DatePickerView,
  InputFormView,
  ProgressIndicatorView,
  SummaryCardView,
  TableView,
  TextCardView,
} from './InputAndScheduleViews';
import { NoteCardView, ReminderCardView } from './NoteAndReminderCards';
import { RewardsCardView } from './RewardsCardView';
import { TaskCardView, TaskListView } from './TaskComponents';

const APPROVED_UI_TYPES = new Set([
  'text_card',
  'task_card',
  'task_list',
  'daily_planner',
  'input_form',
  'date_picker',
  'calendar_view',
  'table',
  'confirmation_dialog',
  'progress_indicator',
  'reminder_card',
  'note_card',
  'summary_card',
  'action_buttons',
  'rewards_card',
]);

interface DynamicUiRendererProps {
  ui: DynamicUiPayload;
  action?: AiActionPayload;
  requiresConfirmation?: boolean;
  onExecuteAction: (actionName: ApprovedActionName, args: Record<string, unknown>) => Promise<void>;
  onSendPrompt: (prompt: string) => void;
}

/**
 * Approved Component Registry Renderer.
 * Converts validated JSON descriptors into strongly typed React components.
 * Never evaluates AI-supplied HTML, scripts, or arbitrary code.
 */
export function DynamicUiRenderer({
  ui,
  action,
  requiresConfirmation = false,
  onExecuteAction,
  onSendPrompt,
}: DynamicUiRendererProps) {
  if (!ui || !APPROVED_UI_TYPES.has(ui.type)) {
    return null;
  }

  function renderInner() {
    switch (ui.type) {
      case 'daily_planner':
        return (
          <DailyPlannerCard
            title={ui.title}
            subtitle={ui.subtitle}
            data={ui.data}
            requiresConfirmation={requiresConfirmation}
            onExecuteAction={onExecuteAction}
          />
        );
      case 'task_card':
        return (
          <TaskCardView
            title={ui.title}
            subtitle={ui.subtitle}
            data={ui.data}
            requiresConfirmation={requiresConfirmation}
            onExecuteAction={onExecuteAction}
          />
        );
      case 'task_list':
        return (
          <TaskListView
            title={ui.title}
            subtitle={ui.subtitle}
            data={ui.data}
            onExecuteAction={onExecuteAction}
          />
        );
      case 'note_card':
        return (
          <NoteCardView
            title={ui.title}
            subtitle={ui.subtitle}
            data={ui.data}
            requiresConfirmation={requiresConfirmation}
            onExecuteAction={onExecuteAction}
          />
        );
      case 'reminder_card':
        return (
          <ReminderCardView
            title={ui.title}
            subtitle={ui.subtitle}
            data={ui.data}
            requiresConfirmation={requiresConfirmation}
            onExecuteAction={onExecuteAction}
          />
        );
      case 'input_form':
        return (
          <InputFormView
            title={ui.title}
            subtitle={ui.subtitle}
            data={ui.data}
            onExecuteAction={onExecuteAction}
          />
        );
      case 'date_picker':
        return (
          <DatePickerView
            title={ui.title}
            data={ui.data}
            onExecuteAction={onExecuteAction}
          />
        );
      case 'calendar_view':
        return (
          <CalendarView
            title={ui.title}
            subtitle={ui.subtitle}
            data={ui.data}
          />
        );
      case 'table':
        return (
          <TableView
            title={ui.title}
            subtitle={ui.subtitle}
            data={ui.data}
          />
        );
      case 'confirmation_dialog':
        return (
          <ConfirmationDialogView
            title={ui.title}
            subtitle={ui.subtitle}
            data={ui.data}
            action={action}
            onExecuteAction={onExecuteAction}
          />
        );
      case 'progress_indicator':
        return (
          <ProgressIndicatorView
            title={ui.title}
            subtitle={ui.subtitle}
            data={ui.data}
          />
        );
      case 'summary_card':
        return (
          <SummaryCardView
            title={ui.title}
            subtitle={ui.subtitle}
            data={ui.data}
            onExecuteAction={onExecuteAction}
            onSendPrompt={onSendPrompt}
          />
        );
      case 'text_card':
        return (
          <TextCardView
            title={ui.title}
            subtitle={ui.subtitle}
            data={ui.data}
          />
        );
      case 'action_buttons':
        return (
          <ActionButtonsView
            title={ui.title}
            data={ui.data}
            onExecuteAction={onExecuteAction}
            onSendPrompt={onSendPrompt}
          />
        );
      case 'rewards_card':
        return (
          <RewardsCardView
            title={ui.title}
            subtitle={ui.subtitle}
            data={ui.data}
            onExecuteAction={onExecuteAction}
          />
        );
    }
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, ease: 'easeOut' }}
    >
      {renderInner()}
    </motion.div>
  );
}
