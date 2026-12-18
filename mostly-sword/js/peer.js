const STUN = [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun.cloudflare.com:3478' }];
let iceP = null;
function getIce() {
  if (iceP) return iceP;
  iceP = Promise.race([
    fetch('/api/turn')
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => STUN.concat(Array.isArray(j?.iceServers) ? j.iceServers : []))
      .catch(() => STUN),
    new Promise((resolve) => setTimeout(() => resolve(STUN), 2500))
  ]);
  return iceP;
}

// The existing room carries signaling and can carry the duel while ICE is
// negotiating or when a network blocks peer traffic. Only seated peers signal.
export function openPeerLink(caller, signal, receive) {
  if (typeof RTCPeerConnection !== 'function') return null;
  let pc = null,
    dc = null,
    closed = false,
    lastDirect = 0;
  const candidates = [];
  function close() {
    if (closed) return;
    closed = true;
    dc?.close();
    pc?.close();
  }
  function wire(channel) {
    if (closed || dc || channel.label !== 'duel') {
      channel.close();
      return;
    }
    dc = channel;
    dc.onopen = () => {
      lastDirect = performance.now();
    };
    dc.onmessage = ({ data }) => {
      if (typeof data !== 'string' || data.length > 20000) return;
      let packet;
      try {
        packet = JSON.parse(data);
      } catch {
        return;
      }
      lastDirect = performance.now();
      receive(packet);
    };
    dc.onclose = close;
    dc.onerror = close;
  }
  async function negotiate(message) {
    if (closed || !pc) return;
    if (message?.candidate) {
      if (pc.remoteDescription) await pc.addIceCandidate(message.candidate);
      else if (candidates.length < 64) candidates.push(message.candidate);
      return;
    }
    if (message?.description?.type !== (caller ? 'answer' : 'offer') || pc.remoteDescription) return;
    await pc.setRemoteDescription(message.description);
    for (const candidate of candidates.splice(0)) await pc.addIceCandidate(candidate);
    if (!caller) {
      await pc.setLocalDescription(await pc.createAnswer());
      if (!closed) signal({ description: pc.localDescription.toJSON() });
    }
  }
  let queued = (async () => {
    const iceServers = await getIce();
    if (closed) return;
    pc = new RTCPeerConnection({ iceServers });
    pc.ondatachannel = ({ channel }) => wire(channel);
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed') close();
    };
    pc.onicecandidate = ({ candidate }) => {
      if (!closed && candidate) signal({ candidate: candidate.toJSON() });
    };
    if (caller) {
      wire(pc.createDataChannel('duel', { ordered: false, maxRetransmits: 0 }));
      await pc.setLocalDescription(await pc.createOffer());
      if (!closed) signal({ description: pc.localDescription.toJSON() });
    }
  })().catch(close);
  return {
    get open() {
      return !closed && dc?.readyState === 'open';
    },
    get closed() {
      return closed;
    },
    check(now) {
      if (this.open && now - lastDirect > 2400) close();
    },
    signal(message) {
      queued = queued.then(() => negotiate(message)).catch(close);
    },
    write(packet) {
      if (!this.open) return false;
      // Drop superseded gameplay frames rather than stacking them on a congested path.
      if ((packet.type === 'state' || packet.type === 'input') && dc.bufferedAmount > 12 * 1024) return true;
      try {
        // Direct channels are 1:1 between seated peers, so omit redundant UUID routing fields.
        dc.send(JSON.stringify({ type: packet.type, value: packet.value, seq: packet.seq }));
        return true;
      } catch {
        close();
        return false;
      }
    },
    close
  };
}
