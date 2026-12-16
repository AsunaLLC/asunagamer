export interface Entry { label: string; value: string }

// Entries are authored in answer order. The submitted indices are a permutation.
export function pairs(order: number[]) {
  return order.reduce((total, id, i) => total + order.slice(i + 1).filter((other) => other > id).length, 0);
}

export function permutation(value: unknown, size: number): value is number[] {
  return Array.isArray(value) && value.length === size && new Set(value).size === size
    && value.every((id) => Number.isInteger(id) && id >= 0 && id < size);
}
