import type {
  CSSProperties,
  HTMLAttributes,
  TableHTMLAttributes,
  TdHTMLAttributes,
  ThHTMLAttributes,
  Ref,
} from 'react';

import {useScrollAreaParts} from '../scroll-area/scroll-area-parts.ts';
import {classes} from '../utils/class-names.ts';

import styles from './table.module.css';

export interface TableContainerProps extends HTMLAttributes<HTMLDivElement> {
  /** The element that scrolls: the scroll area's Viewport. */
  readonly ref?: Ref<HTMLDivElement> | undefined;
  /** Fades the table out at each edge with more to scroll to, as `ScrollArea.Viewport`'s `fade`. */
  readonly fade?: boolean | undefined;
}

/**
 * Scrolls a table wider than its room sideways, in a scroll area with its own scrollbar.
 * `className`, `style` and `dir` go to the scroll area's Root, which holds the scrollbars; `ref`
 * and the other props go to its Viewport, the element that scrolls. While the table overflows, the
 * Viewport is focusable and, named with `aria-label` or `aria-labelledby`, a region.
 */
export function TableContainer({
  ref,
  fade,
  className,
  style,
  dir,
  children,
  ...props
}: TableContainerProps) {
  const ScrollArea = useScrollAreaParts();
  return (
    <ScrollArea.Root className={classes(styles.container, className)} style={style} dir={dir}>
      <ScrollArea.Viewport {...props} ref={ref} fade={fade}>
        <ScrollArea.Content className={styles.content}>{children}</ScrollArea.Content>
      </ScrollArea.Viewport>
      <ScrollArea.Scrollbar orientation="horizontal">
        <ScrollArea.Thumb />
      </ScrollArea.Scrollbar>
      <ScrollArea.Scrollbar>
        <ScrollArea.Thumb />
      </ScrollArea.Scrollbar>
      <ScrollArea.Corner />
    </ScrollArea.Root>
  );
}

export interface TableRootProps extends TableHTMLAttributes<HTMLTableElement> {
  readonly ref?: Ref<HTMLTableElement> | undefined;
}

export function Table({ref, className, ...props}: TableRootProps) {
  return <table {...props} ref={ref} className={classes(styles.table, className)} />;
}

export interface TableHeadProps extends HTMLAttributes<HTMLTableSectionElement> {
  readonly ref?: Ref<HTMLTableSectionElement> | undefined;
}

export function TableHead({ref, ...props}: TableHeadProps) {
  return <thead {...props} ref={ref} />;
}

export interface TableBodyProps extends HTMLAttributes<HTMLTableSectionElement> {
  readonly ref?: Ref<HTMLTableSectionElement> | undefined;
}

export function TableBody({ref, ...props}: TableBodyProps) {
  return <tbody {...props} ref={ref} />;
}

export interface TableRowProps extends HTMLAttributes<HTMLTableRowElement> {
  readonly ref?: Ref<HTMLTableRowElement> | undefined;
  /**
   * Table edges taken by cells that span down from an earlier row with `rowSpan`. The row's first
   * or last cell on that edge then sits inside the table and keeps its inner padding.
   */
  readonly spannedEdges?: 'start' | 'end' | 'both' | undefined;
}

export function TableRow({ref, spannedEdges, className, ...props}: TableRowProps) {
  return (
    <tr
      {...props}
      ref={ref}
      data-spanned-edges={spannedEdges}
      className={classes(styles.row, className)}
    />
  );
}

/**
 * How narrow a cell may get when the table is short of room; without one, the browser shares the
 * room by how much text each column has. `nowrap` keeps the text on one line. A number lets it
 * wrap, its lines no shorter than that many `ch` (the width of "0" in the body text). Give a
 * column's cells the same measure, its header cell too. A number takes the cell's `::before`: put
 * a label of your own on an element inside the cell.
 */
export type TableCellMeasure = 'nowrap' | number;

/** `data-measure` and, for a number, the minimum line length the stylesheet reads. */
function measureAttributes(
  measure: TableCellMeasure | undefined,
  style: CSSProperties | undefined,
) {
  if (measure === undefined || measure === 'nowrap') return {'data-measure': measure, style};
  const measured: CSSProperties & Record<'--table-cell-measure', string> = {
    '--table-cell-measure': `${measure}ch`,
    ...style,
  };
  return {'data-measure': measure, style: measured};
}

export interface TableHeaderCellProps extends Omit<
  ThHTMLAttributes<HTMLTableCellElement>,
  'align'
> {
  readonly ref?: Ref<HTMLTableCellElement> | undefined;
  /** Inline alignment of the header text. Match the column's cells. */
  readonly align?: 'start' | 'center' | 'end';
  /** How narrow the cell may get: `nowrap`, or its shortest line in `ch`. Renders `data-measure`. */
  readonly measure?: TableCellMeasure | undefined;
}

export function TableHeaderCell({
  ref,
  align = 'start',
  measure,
  className,
  style,
  ...props
}: TableHeaderCellProps) {
  return (
    <th
      {...props}
      {...measureAttributes(measure, style)}
      ref={ref}
      data-align={align}
      className={classes(styles.cell, styles.headerCell, className)}
    />
  );
}

export interface TableCellProps extends Omit<TdHTMLAttributes<HTMLTableCellElement>, 'align'> {
  readonly ref?: Ref<HTMLTableCellElement> | undefined;
  /** Inline alignment of the cell content. Use `end` for numbers. */
  readonly align?: 'start' | 'center' | 'end';
  /** How narrow the cell may get: `nowrap`, or its shortest line in `ch`. Renders `data-measure`. */
  readonly measure?: TableCellMeasure | undefined;
}

export function TableCell({
  ref,
  align = 'start',
  measure,
  className,
  style,
  ...props
}: TableCellProps) {
  return (
    <td
      {...props}
      {...measureAttributes(measure, style)}
      ref={ref}
      data-align={align}
      className={classes(styles.cell, className)}
    />
  );
}

export interface TableCellPrimaryProps extends HTMLAttributes<HTMLSpanElement> {
  readonly ref?: Ref<HTMLSpanElement> | undefined;
}

export function TableCellPrimary({ref, className, ...props}: TableCellPrimaryProps) {
  return <span {...props} ref={ref} className={classes(styles.primary, className)} />;
}

export interface TableCellSecondaryProps extends HTMLAttributes<HTMLSpanElement> {
  readonly ref?: Ref<HTMLSpanElement> | undefined;
}

export function TableCellSecondary({ref, className, ...props}: TableCellSecondaryProps) {
  return <span {...props} ref={ref} className={classes(styles.secondary, className)} />;
}
