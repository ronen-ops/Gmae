import { networkClient } from './network';

export class PartyVoiceManager {
  private localStream: MediaStream | null = null;
  private peers = new Map<string, RTCPeerConnection>();
  private audioElements = new Map<string, HTMLAudioElement>();
  public active = false;
  public muted = false;

  public async join(peerPlayerIds: string[], localPlayerId: string): Promise<boolean> {
    if (this.active) return true;
    if (!navigator.mediaDevices?.getUserMedia || typeof RTCPeerConnection === 'undefined') {
      return false;
    }
    try {
      this.localStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      this.active = true;
      this.muted = false;
      for (const pid of peerPlayerIds) {
        if (pid === localPlayerId) continue;
        networkClient.send({
          type: 'voice_signal',
          targetPlayerId: pid,
          signalType: 'join',
          payload: null,
        });
      }
      return true;
    } catch {
      return false;
    }
  }

  public leave(peerPlayerIds: string[], localPlayerId: string): void {
    if (this.active) {
      for (const pid of peerPlayerIds) {
        if (pid === localPlayerId) continue;
        networkClient.send({
          type: 'voice_signal',
          targetPlayerId: pid,
          signalType: 'leave',
          payload: null,
        });
      }
    }
    for (const pc of this.peers.values()) {
      pc.close();
    }
    this.peers.clear();
    for (const el of this.audioElements.values()) {
      el.srcObject = null;
      el.remove();
    }
    this.audioElements.clear();
    if (this.localStream) {
      this.localStream.getTracks().forEach((t) => t.stop());
      this.localStream = null;
    }
    this.active = false;
    this.muted = false;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    if (this.localStream) {
      this.localStream.getAudioTracks().forEach((t) => {
        t.enabled = !this.muted;
      });
    }
    return this.muted;
  }

  public async handleSignal(
    fromPlayerId: string,
    signalType: 'offer' | 'answer' | 'ice' | 'join' | 'leave',
    payload: unknown
  ): Promise<void> {
    if (!this.active || !this.localStream) return;

    if (signalType === 'leave') {
      this.peers.get(fromPlayerId)?.close();
      this.peers.delete(fromPlayerId);
      this.audioElements.get(fromPlayerId)?.remove();
      this.audioElements.delete(fromPlayerId);
      return;
    }

    const pc = this.getOrCreatePeer(fromPlayerId);
    if (signalType === 'join') {
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      networkClient.send({
        type: 'voice_signal',
        targetPlayerId: fromPlayerId,
        signalType: 'offer',
        payload: offer,
      });
    } else if (signalType === 'offer' && payload) {
      await pc.setRemoteDescription(new RTCSessionDescription(payload as RTCSessionDescriptionInit));
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      networkClient.send({
        type: 'voice_signal',
        targetPlayerId: fromPlayerId,
        signalType: 'answer',
        payload: answer,
      });
    } else if (signalType === 'answer' && payload) {
      await pc.setRemoteDescription(new RTCSessionDescription(payload as RTCSessionDescriptionInit));
    } else if (signalType === 'ice' && payload) {
      await pc.addIceCandidate(new RTCIceCandidate(payload as RTCIceCandidateInit)).catch(() => {});
    }
  }

  private getOrCreatePeer(remoteId: string): RTCPeerConnection {
    const existing = this.peers.get(remoteId);
    if (existing) return existing;

    const pc = new RTCPeerConnection({
      iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
    });
    if (this.localStream) {
      for (const track of this.localStream.getTracks()) {
        pc.addTrack(track, this.localStream);
      }
    }
    pc.onicecandidate = (ev) => {
      if (ev.candidate) {
        networkClient.send({
          type: 'voice_signal',
          targetPlayerId: remoteId,
          signalType: 'ice',
          payload: ev.candidate,
        });
      }
    };
    pc.ontrack = (ev) => {
      let audio = this.audioElements.get(remoteId);
      if (!audio) {
        audio = document.createElement('audio');
        audio.autoplay = true;
        this.audioElements.set(remoteId, audio);
      }
      audio.srcObject = ev.streams[0];
    };
    this.peers.set(remoteId, pc);
    return pc;
  }
}

export const partyVoice = new PartyVoiceManager();
