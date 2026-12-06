// External transport double; all parsing, subscriptions and hook lifecycle stay real.
export class FakeWebSocket {
  static OPEN = 1
  static instances: FakeWebSocket[] = []
  readyState = 0
  onopen: ((event: Event) => void) | null = null
  onclose: ((event: CloseEvent) => void) | null = null
  onmessage: ((event: MessageEvent) => void) | null = null
  onerror: ((event: Event) => void) | null = null
  sent: string[] = []
  url: string
  constructor(url: string) { this.url = url; FakeWebSocket.instances.push(this) }
  open() { this.readyState = FakeWebSocket.OPEN; this.onopen?.(new Event('open')) }
  send(value: string) { this.sent.push(value) }
  emit(value: unknown) { this.onmessage?.(new MessageEvent('message', { data: JSON.stringify(value) })) }
  close() { this.readyState = 3; this.onclose?.(new CloseEvent('close')) }
}
