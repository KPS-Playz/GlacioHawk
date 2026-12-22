/** Frontend DS Primitives: O(1) RingBuffer & 60 FPS requestAnimationFrame FrameCoalescer. */

export class RingBuffer<T> {
  private buf: (T | undefined)[];
  private head = 0;
  private count = 0;

  constructor(public readonly capacity = 600) {
    this.buf = new Array(capacity);
  }

  push(item: T): void {
    this.buf[this.head] = item;
    this.head = (this.head + 1) % this.capacity;
    if (this.count < this.capacity) this.count++;
  }

  toArray(): T[] {
    if (this.count < this.capacity) return this.buf.slice(0, this.count) as T[];
    return [...this.buf.slice(this.head), ...this.buf.slice(0, this.head)] as T[];
  }

  get length(): number {
    return this.count;
  }
}

export class FrameCoalescer<T> {
  private pending: T | null = null;
  private rafId: number | null = null;

  constructor(private readonly onFlush: (latest: T) => void) {}

  enqueue(frame: T): void {
    this.pending = frame;
    if (this.rafId !== null) return;
    this.rafId = requestAnimationFrame(() => {
      this.rafId = null;
      if (this.pending !== null) {
        const latest = this.pending;
        this.pending = null;
        this.onFlush(latest);
      }
    });
  }

  cancel(): void {
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    this.rafId = null;
    this.pending = null;
  }
}
