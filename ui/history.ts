// The current id belongs to App. Only completed user choices change the two stacks.
export class Visits {
  private back: string[] = [];
  private forward: string[] = [];
  adjacent(delta: number, current: string, allowed: Set<string>) {
    const list = delta < 0 ? this.back : this.forward;
    for (let i = list.length - 1; i >= 0; i--) {
      if (list[i] !== current && allowed.has(list[i])) return list[i];
    }
  }
  select(from: string, to: string, delta = 0) {
    if (!from || !to || from === to) return;
    if (delta === 0) {
      this.back.push(from);
      this.forward = [];
      return;
    }
    const source = delta < 0 ? this.back : this.forward;
    const dest = delta < 0 ? this.forward : this.back;
    const idx = source.lastIndexOf(to);
    if (idx < 0) return;
    source.length = idx;
    dest.push(from);
  }
  forget(id: string) {
    this.back = this.back.filter((x) => x !== id);
    this.forward = this.forward.filter((x) => x !== id);
  }
}
