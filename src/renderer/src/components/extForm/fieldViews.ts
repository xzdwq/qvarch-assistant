import type { Component } from 'vue'
import type { FormFieldType } from '@shared/extensions/extForm'
import DatePick from '../DatePick.vue'
import CheckInput from './CheckInput.vue'
import DurationInput from './DurationInput.vue'
import FolderInput from './FolderInput.vue'
import KindInput from './KindInput.vue'
import NumberInput from './NumberInput.vue'
import SelectInput from './SelectInput.vue'
import TaskInput from './TaskInput.vue'
import TextArea from './TextArea.vue'
import TextInput from './TextInput.vue'
import TimeInput from './TimeInput.vue'

/** How each kind of a form's field is shown: a component with its value as `v-model` (`field` — for the one that needs its options). */
export const FIELD_VIEWS: Record<FormFieldType, { view: Component; withField?: true }> = {
  text: { view: TextInput },
  textarea: { view: TextArea },
  number: { view: NumberInput },
  duration: { view: DurationInput },
  date: { view: DatePick },
  time: { view: TimeInput },
  select: { view: SelectInput, withField: true },
  checkbox: { view: CheckInput },
  task: { view: TaskInput },
  kind: { view: KindInput },
  folder: { view: FolderInput },
}
