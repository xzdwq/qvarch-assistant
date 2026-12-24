import { HighlightStyle, syntaxHighlighting } from '@codemirror/language'
import { tags as t } from '@lezer/highlight'

/**
 * The colours of code in every editor of the app — a note's blocks and the code fields: a palette close to VS Code's,
 * by the scheme (`--syntax-*`, styles/colors/notebook.css).
 */
export const codeHighlighting = syntaxHighlighting(
  HighlightStyle.define([
    { tag: [t.keyword, t.controlKeyword, t.moduleKeyword, t.operatorKeyword, t.definitionKeyword], color: 'var(--syntax-keyword)' },
    { tag: [t.string, t.special(t.string), t.regexp], color: 'var(--syntax-string)' },
    { tag: [t.number, t.bool, t.null, t.atom], color: 'var(--syntax-number)' },
    { tag: [t.comment, t.lineComment, t.blockComment, t.docComment], color: 'var(--syntax-comment)', fontStyle: 'italic' },
    { tag: [t.propertyName, t.attributeName], color: 'var(--syntax-property)' },
    { tag: [t.function(t.variableName), t.function(t.propertyName)], color: 'var(--syntax-function)' },
    { tag: [t.typeName, t.className, t.tagName, t.standard(t.tagName)], color: 'var(--syntax-type)' },
    { tag: [t.operator, t.punctuation, t.separator, t.bracket, t.angleBracket], color: 'var(--syntax-punctuation)' },
    { tag: [t.variableName, t.definition(t.variableName)], color: 'var(--syntax-variable)' },
    { tag: t.special(t.variableName), color: 'var(--syntax-special)' },
    { tag: t.attributeValue, color: 'var(--syntax-string)' },
    { tag: t.meta, color: 'var(--syntax-meta)' },
  ]),
)
