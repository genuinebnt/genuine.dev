import type { Draw } from "./draw";
import type { Point } from "./script";

/** A node of a drawn tree, in preorder; `parent` is an index into the same list (-1 for the root). */
export type TreeNode = Point & { parent: number; depth: number; mark: boolean };

/** A tree to draw; `mark` flags a node the story treats specially (a cache hit, say). */
export type Shape = { children: Shape[]; mark?: boolean };

/** A random tree at most `depth` levels deep; internal nodes branch `fanout` ways with chance `chance`. */
function randomShape(float: Draw["float"], depth: number, fanout: number, chance: number, level = 0): Shape {
  const branches = level < depth && (level === 0 || float(0, 1) < chance);
  return { children: branches ? Array.from({ length: fanout }, () => randomShape(float, depth, fanout, chance, level + 1)) : [] };
}

type TreeArea = { left: number; right: number; top: number; gap: number };

/** Lays a tree out between `left` and `right`, leaves evenly spaced and parents centred over their children; nodes come out in preorder. */
export function layoutShape(root: Shape, area: TreeArea): TreeNode[] {
  const leaves = (shape: Shape): number => (shape.children.length ? shape.children.reduce((sum, child) => sum + leaves(child), 0) : 1);
  const total = leaves(root);
  const slot = total > 1 ? (area.right - area.left) / (total - 1) : 0;
  const nodes: TreeNode[] = [];
  let nextLeaf = 0;
  const place = (shape: Shape, parent: number, level: number): number => {
    const index = nodes.length;
    nodes.push({ x: 0, y: area.top + level * area.gap, parent, depth: level, mark: Boolean(shape.mark) });
    if (shape.children.length === 0) {
      nodes[index].x = total === 1 ? (area.left + area.right) / 2 : area.left + nextLeaf++ * slot;
    } else {
      const childXs = shape.children.map((child) => nodes[place(child, index, level + 1)].x);
      nodes[index].x = (Math.min(...childXs) + Math.max(...childXs)) / 2;
    }
    return index;
  };
  place(root, -1, 0);
  return nodes;
}

export const randomTree = (draw: Draw, depth: number, fanout: number, chance: number, area: TreeArea): TreeNode[] => layoutShape(randomShape(draw.float, depth, fanout, chance), area);

/** Indices of the tree's nodes in post-order (children before their parent). */
export function postOrder(nodes: TreeNode[]): number[] {
  const order: number[] = [];
  const visit = (index: number) => {
    nodes.forEach((node, child) => node.parent === index && visit(child));
    if (index >= 0) order.push(index);
  };
  visit(-1);
  return order;
}

export type Graph = { points: Point[]; edges: [number, number][]; neighbours: number[][] };

/** A connected graph of a jittered `columns` by `rows` lattice, with each lattice link kept at chance `density`. */
export function latticeGraph({ float }: Draw, columns: number, rows: number, density: number, area = { left: 26, right: 214, top: 30, bottom: 124 }): Graph {
  const points: Point[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < columns; c++) {
      points.push({ x: area.left + (c * (area.right - area.left)) / (columns - 1) + float(-7, 7), y: area.top + (r * (area.bottom - area.top)) / (rows - 1) + float(-6, 6) });
    }
  }
  const edges: [number, number][] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < columns; c++) {
      const here = r * columns + c;
      // Every node keeps one link toward the top-left so the graph is always connected.
      if (c > 0 && (r === 0 || float(0, 1) < density)) edges.push([here - 1, here]);
      if (r > 0 && (c === 0 || float(0, 1) < density)) edges.push([here - columns, here]);
      if (r > 0 && c > 0 && edges.every(([a, b]) => b !== here)) edges.push([here - 1, here]);
    }
  }
  const neighbours: number[][] = points.map(() => []);
  for (const [a, b] of edges) {
    neighbours[a].push(b);
    neighbours[b].push(a);
  }
  return { points, edges, neighbours };
}

export const edgeWeight = (graph: Graph, a: number, b: number) => Math.hypot(graph.points[a].x - graph.points[b].x, graph.points[a].y - graph.points[b].y);

/** Visit order and discovery edges (parent→child) for a breadth-first walk. */
export function breadthFirst(graph: Graph, start = 0) {
  const seen = new Set([start]);
  const queue = [start];
  const order: number[] = [];
  const tree: [number, number][] = [];
  while (queue.length) {
    const here = queue.shift() as number;
    order.push(here);
    for (const next of graph.neighbours[here]) {
      if (!seen.has(next)) {
        seen.add(next);
        queue.push(next);
        tree.push([here, next]);
      }
    }
  }
  return { order, tree };
}

/** The route a depth-first walk takes, including every step back; `tour[0]` is the start. */
export function depthFirst(graph: Graph, start = 0) {
  const seen = new Set([start]);
  const tour = [start];
  const visit = (here: number) => {
    for (const next of graph.neighbours[here]) {
      if (!seen.has(next)) {
        seen.add(next);
        tour.push(next);
        visit(next);
        tour.push(here);
      }
    }
  };
  visit(start);
  return tour;
}

/** Nodes in the order Dijkstra settles them, with each one's predecessor and distance. */
export function shortestPaths(graph: Graph, start = 0) {
  const distance = graph.points.map(() => Infinity);
  const before: number[] = graph.points.map(() => -1);
  const settled = new Set<number>();
  const order: number[] = [];
  distance[start] = 0;
  while (settled.size < graph.points.length) {
    let best = -1;
    distance.forEach((d, i) => !settled.has(i) && (best === -1 || d < distance[best]) && (best = i));
    settled.add(best);
    order.push(best);
    for (const next of graph.neighbours[best]) {
      const through = distance[best] + edgeWeight(graph, best, next);
      if (through < distance[next]) {
        distance[next] = through;
        before[next] = best;
      }
    }
  }
  return { order, before, distance };
}

/** A* from `start` to `goal` with straight-line distance as the guide: the nodes expanded, in order, and each one's predecessor. */
export function aStar(graph: Graph, start: number, goal: number) {
  const guide = (node: number) => edgeWeight(graph, node, goal);
  const cost = graph.points.map(() => Infinity);
  const before: number[] = graph.points.map(() => -1);
  const open = [start];
  const order: number[] = [];
  cost[start] = 0;
  while (open.length) {
    open.sort((a, b) => cost[a] + guide(a) - (cost[b] + guide(b)));
    const here = open.shift() as number;
    order.push(here);
    if (here === goal) break;
    for (const next of graph.neighbours[here]) {
      const through = cost[here] + edgeWeight(graph, here, next);
      if (through < cost[next]) {
        cost[next] = through;
        before[next] = here;
        if (!open.includes(next)) open.push(next);
      }
    }
  }
  return { order, before };
}
