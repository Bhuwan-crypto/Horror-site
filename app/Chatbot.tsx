'use client';

import {
  Document,
  Packer,
  Paragraph,
  TextRun,
  HeadingLevel,
  AlignmentType,
} from 'docx';

import { useState, useRef, useEffect } from 'react';

interface Message {
  role: 'user' | 'bot';
  text: string;
  showDownload?: boolean;
}

interface Conversation {
  id: string;
  title: string;
  created_at: string;
  updated_at: string;
}

interface ChatbotProps {
  username: string;
}

// DOWNLOAD AI RESPONSE AS DOCX
async function downloadQuestionPaper(text: string) {
  const lines = text.split('\n');

  const paragraphs = lines.map((line) => {
    const trimmed = line.trim();

    if (!trimmed) {
      return new Paragraph({ text: '' });
    }

    if (
      /question paper|examination|university|semester/i.test(trimmed) &&
      trimmed.length < 100
    ) {
      return new Paragraph({
        text: trimmed,
        heading: HeadingLevel.HEADING_1,
        alignment: AlignmentType.CENTER,
        spacing: { after: 250 },
      });
    }

    if (/^(section|part|group|unit)\s+/i.test(trimmed)) {
      return new Paragraph({
        text: trimmed,
        heading: HeadingLevel.HEADING_2,
        spacing: { before: 200, after: 120 },
      });
    }

    return new Paragraph({
      children: [
        new TextRun({
          text: trimmed,
          size: 22,
        }),
      ],
      spacing: { after: 120 },
    });
  });

  const doc = new Document({
    sections: [
      {
        properties: {},
        children: [
          new Paragraph({
            text: 'QUESTION PAPER',
            heading: HeadingLevel.TITLE,
            alignment: AlignmentType.CENTER,
            spacing: { after: 300 },
          }),
          ...paragraphs,
        ],
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');

  link.href = url;
  link.download = 'Question_Paper.docx';

  document.body.appendChild(link);
  link.click();
  link.remove();

  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function Chatbot({ username }: ChatbotProps) {
  const displayName = username.toUpperCase();

  const [isOpen, setIsOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [conversationId, setConversationId] = useState<string | null>(null);
  const [conversations, setConversations] = useState<Conversation[]>([]);

  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);

  const [messages, setMessages] = useState<Message[]>([
    {
      role: 'bot',
      text: `Ahh... ${displayName}. I was expecting you. Your secrets are safe with me... for now. What brings you into the darkness?`,
    },
  ]);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // AUTO SCROLL
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({
      behavior: 'smooth',
    });
  }, [messages, loading]);

  // LOAD CONVERSATIONS
  const loadConversations = async () => {
    try {
      const response = await fetch('/api/chat/conversations');

      if (!response.ok) return;

      const data = await response.json();

      setConversations(data.conversations || []);
    } catch (error) {
      console.error('Failed to load conversations:', error);
    }
  };

  // LOAD HISTORY WHEN CHAT OPENS
  useEffect(() => {
    if (isOpen) {
      loadConversations();
    }
  }, [isOpen]);

  // START NEW CONVERSATION
  const newChat = () => {
    if (loading) return;

    setConversationId(null);

    setMessages([
      {
        role: 'bot',
        text: `Ahh... ${displayName}. A new beginning. What secrets shall we uncover?`,
      },
    ]);

    setSelectedFile(null);
    setInput('');
    setSidebarOpen(false);

    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  // OPEN OLD CONVERSATION
  const openConversation = async (id: string) => {
    if (loading) return;

    try {
      const response = await fetch(
        `/api/chat/conversations?id=${encodeURIComponent(id)}`
      );

      if (!response.ok) {
        throw new Error('Unable to load conversation.');
      }

      const data = await response.json();

      setConversationId(data.conversation.id);

      setMessages(
        data.messages.map((msg: { role: string; content: string }) => ({
          role: msg.role as 'user' | 'bot',
          text: msg.content
            .replace(/<!--CONVERSATION_ID:[\s\S]*?-->/g, '')
            .trim(),
        }))
      );

      setSidebarOpen(false);
    } catch (error) {
      console.error(error);
      alert('Could not open this conversation.');
    }
  };

  // SEND MESSAGE
  const sendMessage = async (e: React.FormEvent) => {
    e.preventDefault();

    if ((!input.trim() && !selectedFile) || loading) return;

    const userMessage =
      input.trim() || 'Please analyze this PDF syllabus.';

    const uploadedFile = selectedFile;

    // CHECK WHETHER USER REQUESTED A DOCX FILE
    const wantsDocx =
      /\b(docx|word document|word file|download as word|download as docx)\b/i.test(
        userMessage
      );

    setMessages((prev) => [
      ...prev,
      {
        role: 'user',
        text: uploadedFile
          ? `${userMessage}\n📄 ${uploadedFile.name}`
          : userMessage,
      },
      {
        role: 'bot',
        text: '',
        showDownload: wantsDocx,
      },
    ]);

    setInput('');
    setSelectedFile(null);

    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }

    setLoading(true);

    try {
      const formData = new FormData();

      formData.append('message', userMessage);

      if (conversationId) {
        formData.append('conversationId', conversationId);
      }

      if (uploadedFile) {
        formData.append('file', uploadedFile);
      }

      const response = await fetch('/api/chat', {
        method: 'POST',
        body: formData,
      });

      const newConversationId = response.headers.get(
        'X-Conversation-Id'
      );

      if (newConversationId) {
        setConversationId(newConversationId);
      }

      if (!response.ok || !response.body) {
        const errorData = await response.json().catch(() => ({}));

        throw new Error(
          errorData.error || 'The connection has been lost...'
        );
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();

      // READ STREAMING RESPONSE
      while (true) {
        const { done, value } = await reader.read();

        if (done) break;

        const chunk = decoder.decode(value, {
          stream: true,
        });

        if (chunk) {
          setMessages((prev) => {
            const updated = [...prev];
            const lastIndex = updated.length - 1;

            updated[lastIndex] = {
              ...updated[lastIndex],
              text: updated[lastIndex].text + chunk,
            };

            return updated;
          });
        }
      }

      // HANDLE REMAINING TEXT
      const remaining = decoder.decode();

      if (remaining) {
        setMessages((prev) => {
          const updated = [...prev];
          const lastIndex = updated.length - 1;

          updated[lastIndex] = {
            ...updated[lastIndex],
            text: updated[lastIndex].text + remaining,
          };

          return updated;
        });
      }
    } catch (error) {
      console.error('Chat Error:', error);

      setMessages((prev) => {
        const updated = [...prev];

        updated[updated.length - 1] = {
          ...updated[updated.length - 1],
          text:
            error instanceof Error
              ? `Something went wrong... ${error.message}`
              : 'The darkness has swallowed the connection.',
        };

        return updated;
      });
    } finally {
      setLoading(false);
      loadConversations();
    }
  };

  return (
    <div className="chatbot-container">
      {isOpen && (
        <div className="chat-window">

          {/* CONVERSATION SIDEBAR */}
          {sidebarOpen && (
            <div className="chat-sidebar">
              <div className="sidebar-header">
                <h3>YOUR MEMORIES</h3>

                <button
                  onClick={() => setSidebarOpen(false)}
                  aria-label="Close history"
                >
                  ✕
                </button>
              </div>

              <button
                className="new-chat-button"
                onClick={newChat}
                disabled={loading}
              >
                + New Conversation
              </button>

              <div className="conversation-list">
                {conversations.length === 0 ? (
                  <p className="no-conversations">
                    No memories found...
                  </p>
                ) : (
                  conversations.map((conversation) => (
                    <button
                      key={conversation.id}
                      className={`conversation-item ${
                        conversationId === conversation.id ? 'active' : ''
                      }`}
                      onClick={() => openConversation(conversation.id)}
                      disabled={loading}
                    >
                      <span>☠</span>

                      <span className="conversation-title">
                        {conversation.title}
                      </span>
                    </button>
                  ))
                )}
              </div>
            </div>
          )}

          {/* HORROR HEADER */}
          <div className="chat-header">
            <div>
              <div className="chat-header-actions">
                <button
                  type="button"
                  className="history-toggle"
                  onClick={() => setSidebarOpen(!sidebarOpen)}
                  title="Chat history"
                >
                  ☰
                </button>

                <h3 className="horror-chat-title">
                  ☠ THE ENTITY
                </h3>
              </div>

              <span className="horror-chat-status">
                ● SOMETHING IS WATCHING...
              </span>

              {/* USER IDENTITY */}
              <div className="chat-user">
                <span className="chat-user-label">
                  THE ENTITY RECOGNIZES
                </span>

                <span className="chat-user-name">
                  {displayName}
                </span>
              </div>
            </div>
          </div>

          {/* CHAT MESSAGES */}
          <div className="chat-messages">
            {messages.map((msg, index) => (
              <div key={index}>
                <div className={`message ${msg.role}`}>
                  {msg.text ||
                    (loading && index === messages.length - 1
                      ? 'It is thinking...'
                      : '')}
                </div>

                {/* SHOW DOCX ONLY WHEN REQUESTED */}
                {msg.role === 'bot' &&
                  msg.text &&
                  msg.showDownload &&
                  !loading && (
                    <button
                      className="download-docx"
                      onClick={() => downloadQuestionPaper(msg.text)}
                    >
                      📄 Download DOCX
                    </button>
                  )}
              </div>
            ))}

            <div ref={messagesEndRef} />
          </div>

          {/* INPUT FORM */}
          <form onSubmit={sendMessage} className="chat-input">
            <input
              type="file"
              accept=".pdf,application/pdf"
              ref={fileInputRef}
              hidden
              onChange={(e) => {
                const file = e.target.files?.[0];

                if (file) {
                  if (file.type !== 'application/pdf') {
                    alert('Please select a PDF file.');
                    e.target.value = '';
                    return;
                  }

                  if (file.size > 15 * 1024 * 1024) {
                    alert('PDF must be smaller than 15 MB.');
                    e.target.value = '';
                    return;
                  }

                  setSelectedFile(file);
                }
              }}
            />

            {/* UPLOAD BUTTON */}
            <button
              type="button"
              className="upload-button"
              onClick={() => fileInputRef.current?.click()}
              disabled={loading}
              title="Upload syllabus PDF"
            >
              📎
            </button>

            {/* TEXT INPUT */}
            <input
              type="text"
              placeholder="Speak... if you dare."
              value={input}
              onChange={(e) => setInput(e.target.value)}
              disabled={loading}
            />

            {/* SEND BUTTON */}
            <button
              type="submit"
              disabled={loading || (!input.trim() && !selectedFile)}
              aria-label="Send message"
            >
              ➤
            </button>
          </form>

          {/* SELECTED PDF */}
          {selectedFile && (
            <div className="selected-file">
              📄 {selectedFile.name}

              <button
                type="button"
                onClick={() => {
                  setSelectedFile(null);

                  if (fileInputRef.current) {
                    fileInputRef.current.value = '';
                  }
                }}
              >
                ✕
              </button>
            </div>
          )}
        </div>
      )}

      {/* FLOATING CHAT TOGGLE */}
      <button
        className="chat-toggle"
        onClick={() => {
          setIsOpen(!isOpen);
          setSidebarOpen(false);
        }}
        aria-label={isOpen ? 'Close chatbot' : 'Open chatbot'}
      >
        {isOpen ? '✕' : '💀'}
      </button>
    </div>
  );
}