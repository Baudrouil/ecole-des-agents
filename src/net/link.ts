import type { ClientMsg, ServerMsg } from '../../shared/protocol.ts';

let ws: WebSocket | null = null;
let queue: ClientMsg[] = [];
let onMsg: (m: ServerMsg) => void = () => {};
let onState: (open: boolean) => void = () => {};

export function connect(handler: (m: ServerMsg) => void, state: (open: boolean) => void) {
  onMsg = handler; onState = state;
  const open = () => {
    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    ws = new WebSocket(`${proto}://${location.host}/ws`);
    ws.onopen = () => { onState(true); for (const m of queue.splice(0)) ws!.send(JSON.stringify(m)); };
    ws.onmessage = (e) => { try { onMsg(JSON.parse(e.data)); } catch { /* ignoré */ } };
    ws.onclose = () => { onState(false); setTimeout(open, 1500); };
    ws.onerror = () => ws?.close();
  };
  open();
}

export function send(m: ClientMsg) {
  if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(m)); else queue.push(m);
}
