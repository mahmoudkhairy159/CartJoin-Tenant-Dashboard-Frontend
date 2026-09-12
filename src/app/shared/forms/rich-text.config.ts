import { QuillModules } from 'ngx-quill';

/**
 * The one rich-text configuration this dashboard uses.
 *
 * Promoted out of `settings-form` when the CMS page editor needed the same
 * toolbar: two editors with different affordances would let an operator write
 * markup in one screen that the other silently strips.
 *
 * The format list is deliberately short. Quill's `formats` input is what
 * actually constrains the output — the toolbar only decides which buttons are
 * offered — so anything omitted here is stripped on paste as well as on
 * typing, which is what keeps pasted Word markup out of the storefront.
 */
export const RICH_TEXT_FORMATS: readonly string[] = [
  'header',
  'bold',
  'italic',
  'underline',
  'strike',
  'blockquote',
  'list',
  'link',
  'clean',
];

export const RICH_TEXT_MODULES: QuillModules = {
  toolbar: [
    [{ header: [2, 3, false] }],
    ['bold', 'italic', 'underline', 'strike'],
    [{ list: 'ordered' }, { list: 'bullet' }],
    ['blockquote', 'link'],
    ['clean'],
  ],
};
