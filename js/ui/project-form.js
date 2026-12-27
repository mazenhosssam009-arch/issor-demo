import { field, formDialog } from './components.js';

const text = (value) => (value || '').trim() || null;

/** Create or edit a project's details. */
export function projectDialog(title, project, submitLabel, save) {
  return formDialog(title, [
    field('Project name', 'name', { required: true, maxlength: 200, value: project?.name }),
    field('Customer', 'customer_name', { maxlength: 200, value: project?.customer_name }),
    field('Tender reference', 'tender_reference', { maxlength: 200, value: project?.tender_reference }),
    field('Quotation due', 'due_date', { type: 'date', value: project?.due_date }),
    field('Scope', 'description', { rows: 3, maxlength: 4000, value: project?.description, hint: 'What is being quoted, in a sentence or two.' }),
  ], {
    submitLabel,
    submit: (v) => save({
      name: v.name.trim(), customer_name: text(v.customer_name), tender_reference: text(v.tender_reference),
      due_date: text(v.due_date), description: text(v.description),
    }),
  });
}
