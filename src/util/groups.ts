export interface Edge<E> {
  a: number;
  b: number;
  evidence: E;
}

/** Connected components with two or more members, so A~B~C is one finding instead of three. */
export function connectedGroups<E>(size: number, edges: Edge<E>[]): { members: number[]; edges: Edge<E>[] }[] {
  const parent = Array.from({ length: size }, (_, i) => i);
  const find = (i: number): number => {
    while (parent[i] !== i) i = parent[i] = parent[parent[i]];
    return i;
  };
  for (const { a, b } of edges) {
    const [ra, rb] = [find(a), find(b)];
    parent[Math.max(ra, rb)] = Math.min(ra, rb);
  }
  const groups = new Map<number, number[]>();
  for (let i = 0; i < size; i++) groups.set(find(i), [...(groups.get(find(i)) ?? []), i]);
  return [...groups.values()]
    .filter((members) => members.length > 1)
    .map((members) => ({ members, edges: edges.filter((e) => members.includes(e.a)) }));
}
