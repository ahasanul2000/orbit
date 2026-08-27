-- Keep fresh environments aligned with the TikTok messaging implementation.
alter type public.conversation_channel add value if not exists 'tiktok';
