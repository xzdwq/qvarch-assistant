/** The extensions panel's repeated looks (its parts share them). */
export const EXT_UI = {
  /** A small bordered button. */
  btn: 'tw:inline-flex tw:flex-none tw:items-center tw:gap-5 tw:h-24 tw:py-0 tw:px-8 tw:border tw:border-border-2 tw:rounded-[6px] tw:bg-panel tw:text-text tw:text-[12px] tw:disabled:opacity-45 tw:hover:enabled:bg-hover tw:hover:enabled:border-border-3',
  /** The accented one. */
  primary: 'tw:inline-flex tw:flex-none tw:items-center tw:gap-5 tw:h-24 tw:py-0 tw:px-8 tw:border tw:rounded-[6px] tw:text-[12px] tw:border-accent tw:bg-accent tw:text-on-accent tw:disabled:opacity-45',
  /** An icon button without a border. */
  icon: 'tw:inline-flex tw:items-center tw:justify-center tw:h-26 tw:min-w-26 tw:py-0 tw:px-4 tw:border-0 tw:rounded-[6px] tw:bg-transparent tw:text-muted tw:hover:enabled:bg-hover',
  /** A section's caption. */
  cap: 'tw:flex tw:items-center tw:gap-6 tw:mt-6 tw:mb-0 tw:text-muted tw:text-[11px] tw:tracking-[0.04em] tw:uppercase',
  /** A one-line field. */
  field: 'tw:h-26 tw:py-0 tw:px-8 tw:border tw:border-line-control tw:rounded-[6px] tw:bg-bg tw:text-text tw:font-data tw:text-[12px]',
  /** A labelled field (the label above). */
  label: 'tw:flex tw:flex-col tw:gap-3 tw:text-muted tw:text-[11.5px]',
  /** A checkbox with its word. */
  check: 'tw:inline-flex tw:items-center tw:gap-4 tw:text-text-2 tw:text-[12px] tw:whitespace-nowrap',
  /** A small tag. */
  tag: 'tw:py-0 tw:px-5 tw:rounded-[4px] tw:bg-hover tw:text-text-2 tw:text-[10.5px] tw:not-italic',
  /** An empty state's text. */
  empty: 'tw:my-4 tw:mx-0 tw:text-muted tw:text-[12px] tw:leading-[1.5]',
} as const
