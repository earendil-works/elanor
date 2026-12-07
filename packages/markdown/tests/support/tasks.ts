import type {BlockNode, ListItemTask} from '../../src/core/index.ts';

/** Each list item's task, or `null`, in the order the text has them. */
export function taskItems(nodes: readonly BlockNode[]): (ListItemTask | null)[] {
  return nodes.flatMap((node) => {
    if (node.type === 'blockquote') return taskItems(node.children);
    if (node.type !== 'list') return [];
    return node.children.flatMap((item) => [item.task, ...taskItems(item.children)]);
  });
}
