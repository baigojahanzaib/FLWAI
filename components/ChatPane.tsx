
import React, { useState, useRef, useEffect, useCallback } from 'react';
import BrandLogo from './BrandLogo';
import { ChatMessage, ChatToolEvent, ChatToolEventKind, ChatToolEventStatus } from '../types';

interface ChatPaneProps {
  isOpen: boolean;
  onClose: () => void;
  messages: ChatMessage[];
  onSendMessage: (text: string, attachment?: string) => void;
  isProcessing: boolean;
  onBack?: () => void;
}

const statusClasses: Record<ChatToolEventStatus, string> = {
  pending: 'bg-[#2b2b2b] text-white/60 border-white/10',
  running: 'bg-[#303030] text-white/75 border-white/15',
  completed: 'bg-[#323232] text-white/75 border-white/15',
  error: 'bg-[#2f2b2b] text-white/75 border-white/15'
};

const statusDotClasses: Record<ChatToolEventStatus, string> = {
  pending: 'bg-white/35',
  running: 'bg-white/65 animate-pulse',
  completed: 'bg-white/60',
  error: 'bg-white/55'
};

const toolEventLabel = (status: ChatToolEventStatus) => {
  if (status === 'running') return 'Running';
  if (status === 'completed') return 'Done';
  if (status === 'error') return 'Failed';
  return 'Queued';
};

const ToolEventIcon: React.FC<{ kind?: ChatToolEventKind }> = ({ kind }) => {
  if (kind === 'plan') {
    return (
      <svg className="h-3.5 w-3.5 text-white/80" viewBox="0 0 20 20" fill="none" stroke="currentColor">
        <path d="M3 4h14M3 10h8M3 16h6" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    );
  }
  if (kind === 'create') {
    return (
      <svg className="h-3.5 w-3.5 text-white/80" viewBox="0 0 20 20" fill="none" stroke="currentColor">
        <rect x="3.5" y="3.5" width="13" height="13" rx="2.2" strokeWidth="1.6" />
        <path d="M10 6.5v7M6.5 10h7" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
    );
  }
  if (kind === 'generate') {
    return (
      <svg className="h-3.5 w-3.5 text-white/80" viewBox="0 0 20 20" fill="none" stroke="currentColor">
        <path d="M10 3l1.7 3.8L16 8.2l-3 2.9.8 4.2L10 13.4 6.2 15.3 7 11.1 4 8.2l4.3-1.4L10 3z" strokeWidth="1.4" />
      </svg>
    );
  }
  if (kind === 'connect') {
    return (
      <svg className="h-3.5 w-3.5 text-white/80" viewBox="0 0 20 20" fill="none" stroke="currentColor">
        <circle cx="5" cy="10" r="2" strokeWidth="1.5" />
        <circle cx="15" cy="10" r="2" strokeWidth="1.5" />
        <path d="M7 10h6" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
    );
  }
  if (kind === 'delete') {
    return (
      <svg className="h-3.5 w-3.5 text-white/80" viewBox="0 0 20 20" fill="none" stroke="currentColor">
        <path d="M4 6h12M7.5 6V4.8c0-.7.6-1.3 1.3-1.3h2.4c.7 0 1.3.6 1.3 1.3V6" strokeWidth="1.6" strokeLinecap="round" />
        <path d="M6.5 6l.8 9.3c0 .7.6 1.2 1.3 1.2h2.8c.7 0 1.3-.5 1.3-1.2l.8-9.3" strokeWidth="1.4" />
      </svg>
    );
  }

  return (
    <svg className="h-3.5 w-3.5 text-white/80" viewBox="0 0 20 20" fill="none" stroke="currentColor">
      <path d="M10 4v6M10 14h.01" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
};

const groupToolEvents = (events: ChatToolEvent[]) => {
  const groups: { id: string; label: string; events: ChatToolEvent[] }[] = [];
  for (const event of events) {
    const label = event.groupLabel || 'Activity';
    const lastGroup = groups[groups.length - 1];
    if (!lastGroup || lastGroup.label !== label) {
      groups.push({ id: `${label}-${event.id}`, label, events: [event] });
      continue;
    }
    lastGroup.events.push(event);
  }
  return groups;
};

const ToolEventCard: React.FC<{ event: ChatToolEvent }> = ({ event }) => (
  <div
    className={`rounded-[999px] border px-3.5 py-2 text-xs leading-relaxed shadow-sm ${statusClasses[event.status]}`}
  >
    <div className="flex items-center justify-between gap-3">
      <div className="flex min-w-0 items-center gap-2">
        <ToolEventIcon kind={event.kind} />
        <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${statusDotClasses[event.status]}`} />
        <p className="truncate">{event.label}</p>
      </div>
      <span className="shrink-0 text-[10px] uppercase tracking-wide opacity-75">{toolEventLabel(event.status)}</span>
    </div>
    {event.detail && <p className="mt-1 pl-3.5 text-[11px] opacity-85">{event.detail}</p>}
  </div>
);

const ChatPane: React.FC<ChatPaneProps> = ({ isOpen, onClose, messages, onSendMessage, isProcessing, onBack }) => {
  const [input, setInput] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [thinkingCollapsedMap, setThinkingCollapsedMap] = useState<Record<string, boolean>>({});
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [attachment, setAttachment] = useState<string | null>(null);
  const recognitionRef = useRef<any>(null);

  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isOpen]);

  const resizeInputArea = useCallback(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = '0px';
    const minHeight = 44;
    const maxHeight = 120;
    const nextHeight = Math.max(minHeight, Math.min(maxHeight, el.scrollHeight));
    el.style.height = `${nextHeight}px`;
    el.style.overflowY = el.scrollHeight > maxHeight ? 'auto' : 'hidden';
  }, []);

  useEffect(() => {
    resizeInputArea();
  }, [input, resizeInputArea]);

  useEffect(() => {
    setThinkingCollapsedMap(prev => {
      let changed = false;
      const next = { ...prev };
      for (const message of messages) {
        if (message.role !== 'ai' || !message.thinking || message.id in next) continue;
        next[message.id] = message.thinking.isCollapsed;
        changed = true;
      }
      return changed ? next : prev;
    });
  }, [messages]);

  const handleSubmit = () => {
    if (isProcessing) return;
    if (!input.trim() && !attachment) return;
    onSendMessage(input, attachment || undefined);
    setInput('');
    setAttachment(null);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const reader = new FileReader();
      reader.onload = (ev) => {
        if (ev.target?.result) {
          setAttachment(ev.target.result as string);
        }
      };
      reader.readAsDataURL(e.target.files[0]);
    }
  };

  const toggleListening = () => {
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }

    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      alert("Speech recognition is not supported in this browser.");
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.continuous = false; // Capture one sentence/phrase at a time for simplicity
    recognition.interimResults = false; // Only get final results to avoid complex state management
    recognition.lang = 'en-US';

    recognition.onstart = () => setIsListening(true);
    recognition.onend = () => setIsListening(false);
    recognition.onerror = (event: any) => {
        console.error("Speech recognition error", event.error);
        setIsListening(false);
    };

    recognition.onresult = (event: any) => {
      const transcript = event.results[0][0].transcript;
      if (transcript) {
        setInput(prev => {
            const prefix = prev && !prev.endsWith(' ') ? ' ' : '';
            return prev + prefix + transcript;
        });
      }
    };

    recognitionRef.current = recognition;
    recognition.start();
  };

  const hasContent = input.trim().length > 0 || !!attachment;

  return (
    <div
      className={`relative z-50 shrink-0 h-full transition-[width,opacity,transform] duration-500 ease-[cubic-bezier(0.32,0.72,0,1)] overflow-hidden ${
        isOpen
          ? 'w-[400px] opacity-100 translate-x-0 pointer-events-auto'
          : 'w-0 opacity-0 -translate-x-10 pointer-events-none'
      }`}
    >
      <div className="h-full flex flex-col overflow-hidden">
        {/* Header Area */}
        <div className="flex items-center justify-between px-5 pt-3 pb-2 shrink-0">
           <div className="flex items-center gap-4 flex-1 min-w-0">
               {onBack && (
                   <button 
                      onClick={onBack}
                      className="p-2 rounded-full hover:bg-white/5 text-white/50 hover:text-white transition-colors"
                      title="Back to Home"
                   >
                       <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" /></svg>
                   </button>
               )}
               
               <div className="min-w-0">
                 <BrandLogo
                   className="h-8 w-[100px] shrink-0"
                   imageClassName="h-full w-full object-contain object-left opacity-90"
                   fallbackClassName="text-xl font-bold tracking-tight text-white"
                 />
               </div>
           </div>
           <button 
              onClick={onClose}
              className="text-white/40 hover:text-white transition-colors p-2 hover:bg-white/5 rounded-full"
              title="Close Chat"
           >
               <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                 <rect x="3" y="3" width="18" height="18" rx="2" ry="2" strokeWidth={2} />
                 <line x1="9" y1="3" x2="9" y2="21" strokeWidth={2} />
               </svg>
           </button>
        </div>

        {/* Messages */}
        <div
          className={`flex-1 px-6 space-y-6 ${
            messages.length === 0 ? 'overflow-hidden' : 'overflow-y-auto custom-scrollbar'
          }`}
        >
          {messages.length === 0 && (
              <div className="h-full flex flex-col items-center justify-center text-white/20 text-sm text-center select-none">
                  <p>Ask me to create nodes,<br/>connect ideas, or generate flows with FLWS.</p>
              </div>
          )}
          {messages.map((msg) => (
            <div key={msg.id} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              {msg.role === 'user' ? (
                <div className="bg-[#2a2a2a] text-gray-200 text-sm px-5 py-3 rounded-[1.5rem] rounded-tr-md max-w-[85%] leading-relaxed shadow-sm">
                  {msg.text}
                </div>
              ) : (
                <div className="text-gray-300 text-sm max-w-full leading-relaxed pr-4 w-full">
                  {msg.thinking && msg.thinking.segments.length > 0 && (
                    <div className="mb-3">
                      {msg.thinking.segments.map(segment => {
                        const durationMs = (segment.endedAt ?? Date.now()) - segment.startedAt;
                        const durationSec = Math.max(0.1, durationMs / 1000).toFixed(1);
                        const collapsed = thinkingCollapsedMap[msg.id] ?? msg.thinking.isCollapsed;
                        return (
                          <div key={segment.id} className="mb-2 last:mb-0">
                            <button
                              onClick={() =>
                                setThinkingCollapsedMap(prev => ({
                                  ...prev,
                                  [msg.id]: !(prev[msg.id] ?? msg.thinking?.isCollapsed ?? false)
                                }))
                              }
                              className="flex w-full items-center justify-between gap-3 text-left text-[11px] uppercase tracking-wide text-white/45 hover:text-white/70 transition-colors"
                            >
                              <span className="truncate">
                                Thinking ({durationSec}s){segment.isStreaming ? '...' : ''}
                              </span>
                              <svg
                                className={`h-3.5 w-3.5 shrink-0 transition-transform ${collapsed ? '' : 'rotate-180'}`}
                                viewBox="0 0 20 20"
                                fill="none"
                                stroke="currentColor"
                              >
                                <path d="M5 8l5 5 5-5" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                              </svg>
                            </button>

                            {!collapsed && (
                              <div className="mt-1 text-[12px] leading-relaxed text-gray-300/85">
                                {segment.text.split('\n').map((line, i) => (
                                  <p key={i} className="mb-2 last:mb-0">{line}</p>
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {msg.toolEvents && msg.toolEvents.length > 0 && (
                    <div className="mb-3 space-y-3">
                      {groupToolEvents(msg.toolEvents).map(group => (
                        <div key={group.id} className="space-y-2">
                          <div className="flex items-center gap-2 px-1">
                            <div className="h-px flex-1 bg-white/10" />
                            <p className="text-[10px] uppercase tracking-wider text-white/40">{group.label}</p>
                            <div className="h-px flex-1 bg-white/10" />
                          </div>
                          {group.events.map(event => (
                            <ToolEventCard key={event.id} event={event} />
                          ))}
                        </div>
                      ))}
                    </div>
                  )}

                  {msg.text && msg.text.split('\n').map((line, i) => (
                    <p key={i} className="mb-2 last:mb-0">{line}</p>
                  ))}
                </div>
              )}
            </div>
          ))}
          {isProcessing && (
             <div className="flex justify-start">
                 <div className="flex gap-1 items-center pl-1 h-6">
                     <div className="w-1.5 h-1.5 bg-accent/50 rounded-full animate-bounce" style={{animationDelay: '0ms'}} />
                     <div className="w-1.5 h-1.5 bg-accent/50 rounded-full animate-bounce" style={{animationDelay: '150ms'}} />
                     <div className="w-1.5 h-1.5 bg-accent/50 rounded-full animate-bounce" style={{animationDelay: '300ms'}} />
                 </div>
             </div>
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Input Area */}
        <div className="p-6 pt-2 shrink-0">
           <div className="bg-[#1e1e1e] border border-white/10 rounded-[2rem] p-1.5 pl-4 flex flex-col shadow-lg focus-within:border-white/20 transition-colors">
              {attachment && (
                  <div className="relative w-12 h-12 rounded-xl overflow-hidden border border-white/10 group mt-2 mb-1">
                      <img src={attachment} className="w-full h-full object-cover" />
                      <button onClick={() => setAttachment(null)} className="absolute inset-0 bg-black/50 flex items-center justify-center opacity-0 group-hover:opacity-100">
                          <svg className="w-4 h-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12"/></svg>
                      </button>
                  </div>
              )}
              
              <div className="flex flex-col w-full">
                  <textarea
                      ref={textareaRef}
                      value={input}
                      onChange={(e) => setInput(e.target.value)}
                      onKeyDown={handleKeyDown}
                      placeholder="Message..."
                      className="w-full bg-transparent text-sm text-white placeholder-white/30 resize-none outline-none max-h-[120px] overflow-y-auto py-3 pr-2 scrollbar-none"
                      rows={1}
                      style={{ height: 'auto', minHeight: '44px' }}
                      onInput={resizeInputArea}
                  />
                  
                  <div className="flex items-center justify-between pb-1 pr-1 pl-1 pt-2">
                      <div className="flex items-center gap-1">
                          <input type="file" ref={fileInputRef} className="hidden" accept="image/*" onChange={handleFileChange} />
                          <button 
                              onClick={() => fileInputRef.current?.click()}
                              className="p-2 rounded-full text-white/40 hover:text-white hover:bg-white/10 transition-colors"
                              title="Attach"
                          >
                              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13" /></svg>
                          </button>
                      </div>

                      <div className="flex items-center gap-2">
                          <button 
                              onClick={toggleListening}
                              className={`p-2 rounded-full transition-all duration-200 flex items-center justify-center
                                  ${isListening 
                                      ? 'bg-red-500/20 text-red-500 animate-pulse' 
                                      : 'text-white/40 hover:text-white hover:bg-white/10'
                                  }`}
                              title="Dictate"
                          >
                               <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" />
                               </svg>
                          </button>

                          <button 
                              onClick={handleSubmit}
                              disabled={!hasContent || isProcessing}
                              className={`p-2 rounded-full transition-all duration-200 shadow-md flex items-center justify-center
                                  ${hasContent && !isProcessing
                                      ? 'bg-accent text-white hover:bg-accent/90' 
                                      : 'bg-white/5 text-white/20 cursor-not-allowed'
                                  }`}
                          >
                              <svg className="w-5 h-5 ml-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 12h14M12 5l7 7-7 7" /></svg>
                          </button>
                      </div>
                  </div>
              </div>
           </div>
        </div>
      </div>
      
      <style>{`
        .custom-scrollbar::-webkit-scrollbar {
            width: 4px;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb {
            background: rgba(255, 255, 255, 0.1);
            border-radius: 10px;
        }
        .scrollbar-none::-webkit-scrollbar {
            display: none;
        }
        .scrollbar-none {
            -ms-overflow-style: none;
            scrollbar-width: none;
        }
      `}</style>
    </div>
  );
};

export default ChatPane;
