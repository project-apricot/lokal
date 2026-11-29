export interface TreeNode {
    label: string;
    children: TreeNode[];
}

const BRANCH = '├─ ';
const LAST_BRANCH = '└─ ';
const PIPE = '│  ';
const GAP = '   ';

function renderChildren(children: TreeNode[], prefix: string): string[] {
    return children.flatMap((child, index) => {
        const isLast = index === children.length - 1;
        const line = prefix + (isLast ? LAST_BRANCH : BRANCH) + child.label;
        return [line, ...renderChildren(child.children, prefix + (isLast ? GAP : PIPE))];
    });
}

/** Renders a tree with box-drawing branches, one line per node, root first. */
export function renderTree(root: TreeNode): string[] {
    return [root.label, ...renderChildren(root.children, '')];
}
