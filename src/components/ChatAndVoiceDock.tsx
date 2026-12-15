import React, { useState } from 'react';
import { Mic, MicOff, MessageSquare, ShieldAlert, VolumeX } from 'lucide-react';
import { ChatMessageEntry, LobbyState } from '../shared/types';

interface ChatAndVoiceDockProps {
  messages: ChatMessageEntry[];
  lobby: LobbyState | null;
  localPlayerId: string;
  hasClan: boolean;
  mutedSenderIds: string[];
  voiceActive: boolean;
  voiceMuted: boolean;
  onSendChat: (channel: 'global' | 'party' | 'team' | 'clan', body: string) => void;
  onMuteSender: (senderId: string) => void;
  onReportSender: (senderId: string, senderName: string) => void;
  onToggleVoice: () => void;
  onToggleVoiceMute: () => void;
}

export const ChatAndVoiceDock: React.FC<ChatAndVoiceDockProps> = ({
  messages,
  lobby,
  hasClan,
  mutedSenderIds,
  voiceActive,
  voiceMuted,
  onSendChat,
  onMuteSender,
  onReportSender,
  onToggleVoice,
  onToggleVoiceMute,
}) => {
  const [channel, setChannel] = useState<'global' | 'party' | 'team' | 'clan'>(
    lobby ? 'party' : 'global'
  );
  const [draft, setDraft] = useState('');
  const [collapsed, setCollapsed] = useState(false);

  const visibleMessages = messages.filter(
    (m) => m.channel === channel && !mutedSenderIds.includes(m.senderId)
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed) return;
    onSendChat(channel, trimmed);
    setDraft('');
  };

  return (
    <div className="bg-[#0e131e]/95 border border-slate-800 rounded-lg overflow-hidden shadow-xl">
      <div className="flex items-center justify-between px-3 py-2 bg-[#131927] border-b border-slate-800 gap-2">
        <div className="flex items-center gap-1 text-[11px] font-semibold">
          <MessageSquare className="w-3.5 h-3.5 text-amber-400 mr-1 shrink-0" />
          <button
            type="button"
            onClick={() => setChannel('global')}
            className={`px-2 py-0.5 rounded cursor-pointer ${
              channel === 'global' ? 'bg-amber-500 text-slate-950' : 'text-slate-400 hover:text-white'
            }`}
          >
            Global
          </button>
          {lobby && (
            <button
              type="button"
              onClick={() => setChannel('party')}
              className={`px-2 py-0.5 rounded cursor-pointer ${
                channel === 'party' ? 'bg-amber-500 text-slate-950' : 'text-slate-400 hover:text-white'
              }`}
            >
              Party
            </button>
          )}
          {lobby && (
            <button
              type="button"
              onClick={() => setChannel('team')}
              className={`px-2 py-0.5 rounded cursor-pointer ${
                channel === 'team' ? 'bg-sky-500 text-slate-950' : 'text-slate-400 hover:text-white'
              }`}
            >
              Team
            </button>
          )}
          {hasClan && (
            <button
              type="button"
              onClick={() => setChannel('clan')}
              className={`px-2 py-0.5 rounded cursor-pointer ${
                channel === 'clan' ? 'bg-emerald-500 text-slate-950' : 'text-slate-400 hover:text-white'
              }`}
            >
              Family
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {lobby && (
            <>
              <button
                type="button"
                onClick={onToggleVoice}
                title="Optional WebRTC Party Voice Chat"
                className={`px-2 py-0.5 rounded text-[11px] font-semibold flex items-center gap-1 cursor-pointer ${
                  voiceActive
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-800 hover:bg-slate-700 text-slate-300'
                }`}
              >
                <Mic className="w-3 h-3" />
                {voiceActive ? 'Voice On' : 'Voice'}
              </button>
              {voiceActive && (
                <button
                  type="button"
                  onClick={onToggleVoiceMute}
                  className="px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] cursor-pointer"
                >
                  {voiceMuted ? <MicOff className="w-3 h-3 text-red-400" /> : <Mic className="w-3 h-3 text-emerald-400" />}
                </button>
              )}
            </>
          )}
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="text-[11px] text-slate-400 hover:text-white px-1.5 cursor-pointer"
          >
            {collapsed ? 'Expand' : 'Hide'}
          </button>
        </div>
      </div>

      {!collapsed && (
        <>
          <div className="h-36 overflow-y-auto px-3 py-2 space-y-1.5 text-xs">
            {visibleMessages.length === 0 ? (
              <div className="text-slate-500 italic text-[11px]">
                No messages in {channel} chat yet.
              </div>
            ) : (
              visibleMessages.slice(-30).map((m) => (
                <div key={m.id} className="group flex items-start justify-between gap-2 leading-snug">
                  <div className="min-w-0 break-words">
                    {m.clanTag && (
                      <span className="text-amber-400 font-mono-num mr-1">[{m.clanTag}]</span>
                    )}
                    <span className="font-semibold text-sky-300">{m.senderName}: </span>
                    <span className="text-slate-200">{m.body}</span>
                  </div>
                  <div className="opacity-0 group-hover:opacity-100 flex items-center gap-1 shrink-0 transition-opacity">
                    <button
                      type="button"
                      title="Mute player locally"
                      onClick={() => onMuteSender(m.senderId)}
                      className="text-slate-400 hover:text-amber-400 cursor-pointer"
                    >
                      <VolumeX className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      title="Report message"
                      onClick={() => onReportSender(m.senderId, m.senderName)}
                      className="text-slate-400 hover:text-red-400 cursor-pointer"
                    >
                      <ShieldAlert className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          <form onSubmit={handleSubmit} className="flex border-t border-slate-800 bg-[#0b0e14]">
            <input
              type="text"
              maxLength={220}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder={`Message ${channel} chat...`}
              className="flex-1 px-3 py-2 bg-transparent text-xs text-white focus:outline-none"
            />
            <button
              type="submit"
              className="px-3 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs cursor-pointer"
            >
              Send
            </button>
          </form>
        </>
      )}
    </div>
  );
};
