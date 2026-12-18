import type {
  CSSProperties,
  HTMLAttributes,
  TableHTMLAttributes,
  TdHTMLAttributes,
  ThHTMLAttributes,
  Ref,
} from 'react';

import {classes} from '../utils/class-names.ts';

import scroll from '../utils/native-scroll.module.css';
import styles from './table.module.css';

export interface TableContainerProps extends HTMLAttributes<HTMLDivElement> {
  /** The element that scrolls. */
  readonly ref?: Ref<HTMLDivElement> | undefined;
  /**
   * Fades the table out at each edge with more to scroll to, in browsers with scroll-driven
   * animations.
   */
  readonly fade?: boolean | undefined;
}

/** A `div` that scrolls wide tables sideways. It takes every prop and `ref`. */
export function TableContainer({fade, className, ...props}: TableContainerProps) {
  return (
    <div
      {...props}
      data-fade={fade ? '' : undefined}
      className={classes(scroll.viewport, styles.container, className)}
    />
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
