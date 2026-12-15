import { ClientMessage, ServerMessage } from '../shared/types';

type MessageListener = (msg: ServerMessage) => void;
type StatusListener = (connected: boolean, latencyMs: number | null) => void;

export class NetworkClient {
  private ws: WebSocket | null = null;
  private listeners = new Set<MessageListener>();
  private statusListeners = new Set<StatusListener>();
  private pingInterval: ReturnType<typeof setInterval> | null = null;
  public connected = false;
  public latencyMs: number | null = null;

  public connect(): Promise<void> {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      return Promise.resolve();
    }
    if (this.ws && this.ws.readyState === WebSocket.CONNECTING) {
      return new Promise((resolve, reject) => {
        const ws = this.ws!;
        ws.addEventListener('open', () => resolve(), { once: true });
        ws.addEventListener('error', () => reject(new Error('WebSocket failed')), { once: true });
      });
    }

    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${proto}//${window.location.host}/ws`;
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(url);
      this.ws = ws;
      ws.onopen = () => {
        this.connected = true;
        this.startPingLoop();
        this.emitStatus();
        resolve();
      };
      ws.onerror = () => {
        this.connected = false;
        this.latencyMs = null;
        this.stopPingLoop();
        this.emitStatus();
        reject(new Error('Could not connect to multiplayer server.'));
      };
      ws.onclose = () => {
        this.connected = false;
        this.latencyMs = null;
        this.stopPingLoop();
        this.emitStatus();
      };
      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(ev.data) as ServerMessage;
          if (msg.type === 'pong' && typeof msg.sentAt === 'number') {
            this.latencyMs = Math.max(1, Math.round(performance.now() - msg.sentAt));
            this.emitStatus();
          }
          this.listeners.forEach((cb) => cb(msg));
        } catch {
          // ignore malformed messages
        }
      };
    });
  }

  private startPingLoop(): void {
    this.stopPingLoop();
    this.send({ type: 'ping_server', sentAt: performance.now() });
    this.pingInterval = setInterval(() => {
      this.send({ type: 'ping_server', sentAt: performance.now() });
    }, 5000);
  }

  private stopPingLoop(): void {
    if (this.pingInterval) {
      clearInterval(this.pingInterval);
      this.pingInterval = null;
    }
  }

  private emitStatus(): void {
    this.statusListeners.forEach((cb) => cb(this.connected, this.latencyMs));
  }

  public disconnect(): void {
    this.stopPingLoop();
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.connected = false;
    this.latencyMs = null;
    this.emitStatus();
  }

  public send(msg: ClientMessage): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    }
  }

  public subscribe(cb: MessageListener): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  public subscribeStatus(cb: StatusListener): () => void {
    this.statusListeners.add(cb);
    return () => this.statusListeners.delete(cb);
  }
}

export const networkClient = new NetworkClient();
