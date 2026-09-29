import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Bot, Loader2, Paperclip, Send, X } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

import { readImageFile, useAddDraftToQueue, useLatestPostChat, useSendPostChat } from "../hooks";
import type { ChatMessage } from "../types";
import { DraftCard } from "./draft-card";

const SUGGESTIONS = [
  { label: "Offer post", text: "Write a post announcing a special offer for our customers." },
  { label: "New product", text: "Write a post introducing our newest product." },
  {
    label: "From Knowledge Base",
    text: "Look at our business information and suggest a good post for this week.",
  },
  { label: "Festival greeting", text: "Write a warm festival greeting post from our business." },
];

// Below this the chat gets cramped; the page scrolls instead.
const MIN_CHAT_HEIGHT = 320;

function scrollParentOf(el: HTMLElement): HTMLElement {
  for (let node = el.parentElement; node; node = node.parentElement) {
    if (/(auto|scroll)/.test(getComputedStyle(node).overflowY)) return node;
  }
  return document.scrollingElement as HTMLElement;
}

/** Sizes the chat to the space left on screen, so the whole page fits one
 *  window and only the messages scroll. Re-measures whenever anything above
 *  it changes size (a warning appears or is dismissed, the window resizes,
 *  the tab becomes visible). */
function useFitToWindow(ref: React.RefObject<HTMLElement | null>) {
  const [height, setHeight] = useState<number | null>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const scroller = scrollParentOf(el);
    const isDocument = scroller === document.scrollingElement;

    const fit = () => {
      if (el.offsetParent === null) return; // hidden tab
      const viewTop = isDocument ? 0 : scroller.getBoundingClientRect().top;
      // clientHeight, not innerHeight: when the page is wider than a phone screen
      // the browser zooms out and innerHeight overstates what is visible.
      const viewHeight = isDocument ? document.documentElement.clientHeight : scroller.clientHeight;
      const top = el.getBoundingClientRect().top - viewTop + scroller.scrollTop;
      // Padding and margins below the card, up to the scrolling container.
      let below = parseFloat(getComputedStyle(el).marginBottom) || 0;
      for (let node = el.parentElement; node && node !== scroller; node = node.parentElement) {
        const cs = getComputedStyle(node);
        below +=
          (parseFloat(cs.paddingBottom) || 0) +
          (parseFloat(cs.borderBottomWidth) || 0) +
          (parseFloat(cs.marginBottom) || 0);
      }
      const next = Math.max(MIN_CHAT_HEIGHT, Math.floor(viewHeight - top - below));
      setHeight((prev) => (prev !== null && Math.abs(prev - next) < 2 ? prev : next));
    };

    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(el);
    for (let node = el.parentElement; node && node !== scroller; node = node.parentElement) {
      observer.observe(node);
    }
    window.addEventListener("resize", fit);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", fit);
    };
  }, [ref]);

  return height;
}

/** A message the user just sent, shown before the server answers. */
type Pending = { text: string; imageDataUrl: string | null };

export function PostChat({
  pageIds,
  onOpenImage,
  onViewQueue,
  newChatRequest = 0,
  onStatusChange,
}: {
  /** The Pages picked at the top; new queue items go there. */
  pageIds: string[];
  onOpenImage: (url: string) => void;
  /** Opens the queue, offered right after a post is added. */
  onViewQueue?: () => void;
  /** Bump to start a new chat; the button lives in the page header. */
  newChatRequest?: number;
  /** Lets the header enable its New chat button only when it would do something. */
  onStatusChange?: (status: { empty: boolean; busy: boolean }) => void;
}) {
  const { data: saved, isLoading } = useLatestPostChat();
  const send = useSendPostChat();
  const addToQueue = useAddDraftToQueue();

  const [threadId, setThreadId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [pending, setPending] = useState<Pending | null>(null);
  const [input, setInput] = useState("");
  const [image, setImage] = useState<string | null>(null);
  const [addingId, setAddingId] = useState<string | null>(null);

  const fileRef = useRef<HTMLInputElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const fitHeight = useFitToWindow(cardRef);
  const endRef = useRef<HTMLDivElement>(null);
  const loadedRef = useRef(false);

  // Reopen the last conversation once, so a refresh loses nothing.
  useEffect(() => {
    if (loadedRef.current || !saved) return;
    loadedRef.current = true;
    setThreadId(saved.threadId);
    setMessages(saved.messages);
  }, [saved]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, pending]);

  async function submit(text = input) {
    if (send.isPending) return;
    if (!text.trim() && !image) return;
    const outgoing = { text: text.trim(), imageDataUrl: image };
    setPending(outgoing);
    setInput("");
    setImage(null);
    try {
      const res = await send.mutateAsync({
        threadId,
        message: outgoing.text,
        imageDataUrl: outgoing.imageDataUrl,
      });
      setThreadId(res.threadId);
      setMessages((m) => [...m, ...res.messages]);
    } catch (e) {
      // Put the message back so nothing typed is lost.
      setInput(outgoing.text);
      setImage(outgoing.imageDataUrl);
      toast.error(e instanceof Error ? e.message : "Couldn't reach the AI. Please try again.");
    } finally {
      setPending(null);
    }
  }

  async function pickFile(file: File | undefined) {
    if (!file) return;
    try {
      setImage(await readImageFile(file));
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function add(message: ChatMessage) {
    setAddingId(message.id);
    try {
      const post = await addToQueue.mutateAsync({ messageId: message.id, pageIds });
      setMessages((all) => all.map((m) => (m.id === message.id ? { ...m, post_id: post.id } : m)));
      toast.success("Added to the queue as a draft", {
        action: onViewQueue ? { label: "View queue", onClick: onViewQueue } : undefined,
      });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't add it to the queue");
    } finally {
      setAddingId(null);
    }
  }

  function newChat() {
    setThreadId(null);
    setMessages([]);
    setInput("");
    setImage(null);
  }

  const empty = messages.length === 0 && !pending;

  useEffect(() => {
    onStatusChange?.({ empty, busy: send.isPending });
  }, [empty, send.isPending, onStatusChange]);

  const lastRequest = useRef(newChatRequest);
  useEffect(() => {
    if (newChatRequest === lastRequest.current) return;
    lastRequest.current = newChatRequest;
    if (!send.isPending) newChat();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [newChatRequest]);

  return (
    <Card
      ref={cardRef}
      className="flex h-[640px] flex-col"
      style={fitHeight ? { height: fitHeight } : undefined}
    >
      <div className="flex-1 overflow-y-auto">
        {/* A comfortable reading width, however wide the page is. */}
        <div className="mx-auto w-full max-w-3xl space-y-4 p-4">
          {isLoading ? (
            <div className="flex justify-center py-12 text-muted-foreground">
              <Loader2 className="h-5 w-5 animate-spin" />
            </div>
          ) : empty ? (
            <div className="flex flex-col items-center gap-4 py-8 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/10">
                <Bot className="h-6 w-6 text-primary" />
              </div>
              <div>
                <p className="font-medium">What should we post?</p>
                <p className="mt-1 max-w-xs text-sm text-muted-foreground">
                  Describe your idea, attach a photo, or let the AI use your Knowledge Base. You'll
                  get the text and a picture, ready to add to the queue.
                </p>
              </div>
              <div className="flex flex-wrap justify-center gap-2">
                {SUGGESTIONS.map((s) => (
                  <Button
                    key={s.label}
                    size="sm"
                    variant="outline"
                    className="h-8 text-xs"
                    onClick={() => submit(s.text)}
                  >
                    {s.label}
                  </Button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((m, i) => (
              <MessageRow
                key={m.id}
                message={m}
                isLast={i === messages.length - 1 && !pending}
                adding={addingId === m.id}
                onAdd={() => add(m)}
                onOpenImage={onOpenImage}
              />
            ))
          )}

          {pending && (
            <>
              <UserBubble
                text={pending.text}
                image={pending.imageDataUrl}
                onOpenImage={onOpenImage}
              />
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" />
                Writing your post… a picture can take up to half a minute.
              </div>
            </>
          )}
          <div ref={endRef} />
        </div>
      </div>

      <div className="border-t p-3">
        <div className="mx-auto w-full max-w-3xl">
          {image && (
            <div className="mb-2 flex items-center gap-2">
              <div className="relative">
                <img src={image} alt="" className="h-14 w-14 rounded-md border object-cover" />
                <button
                  type="button"
                  onClick={() => setImage(null)}
                  className="absolute -right-1.5 -top-1.5 rounded-full border bg-background p-0.5 shadow-soft"
                  aria-label="Remove photo"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
              <span className="text-xs text-muted-foreground">Photo attached</span>
            </div>
          )}
          <div className="flex items-end gap-2">
            <input
              ref={fileRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(e) => pickFile(e.target.files?.[0])}
            />
            <Button
              size="icon"
              variant="outline"
              onClick={() => fileRef.current?.click()}
              disabled={send.isPending}
              aria-label="Attach a photo"
              title="Attach a photo"
            >
              <Paperclip className="h-4 w-4" />
            </Button>
            <Textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  submit();
                }
              }}
              rows={1}
              placeholder="Describe your post idea…"
              className="max-h-32 min-h-10 resize-none"
              disabled={send.isPending}
            />
            <Button
              size="icon"
              onClick={() => submit()}
              disabled={send.isPending || (!input.trim() && !image)}
              aria-label="Send"
            >
              {send.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
            </Button>
          </div>
        </div>
      </div>
    </Card>
  );
}

function UserBubble({
  text,
  image,
  onOpenImage,
}: {
  text: string;
  image: string | null;
  onOpenImage: (url: string) => void;
}) {
  return (
    <div className="flex flex-col items-end gap-1">
      {image && (
        <button type="button" onClick={() => onOpenImage(image)} aria-label="View photo">
          <img src={image} alt="" className="h-28 w-28 rounded-xl border object-cover" />
        </button>
      )}
      {text && (
        <div className="max-w-[85%] whitespace-pre-wrap rounded-2xl bg-primary px-3 py-2 text-sm text-primary-foreground">
          {text}
        </div>
      )}
    </div>
  );
}

function MessageRow({
  message,
  isLast,
  adding,
  onAdd,
  onOpenImage,
}: {
  message: ChatMessage;
  isLast: boolean;
  adding: boolean;
  onAdd: () => void;
  onOpenImage: (url: string) => void;
}) {
  if (message.role === "user") {
    return (
      <UserBubble text={message.content} image={message.image_url} onOpenImage={onOpenImage} />
    );
  }
  return (
    <div className="flex justify-start">
      <div className={cn("w-full", message.draft ? "max-w-[92%]" : "max-w-[85%]")}>
        {message.content && (
          <div className="inline-block whitespace-pre-wrap rounded-2xl border bg-secondary/40 px-3 py-2 text-sm">
            {message.content}
          </div>
        )}
        {message.draft && (
          <DraftCard
            draft={message.draft}
            inQueue={Boolean(message.post_id)}
            adding={adding}
            onAdd={onAdd}
            onOpenImage={onOpenImage}
          />
        )}
        {message.draft && !message.post_id && isLast && (
          <Badge variant="secondary" className="mt-2 text-[10px] font-normal">
            Not happy? Ask for changes — "shorter", "more formal", "new picture"…
          </Badge>
        )}
      </div>
    </div>
  );
}
