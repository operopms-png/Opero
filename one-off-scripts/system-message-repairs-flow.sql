-- Run this in Supabase SQL Editor (project mzjsxrlgnthelwwtfkke), after migrations/add-repairs-flow.sql
INSERT INTO system_messages (title, body, type, published, created_at)
VALUES (
  'Repairs: WhatsApp reports, job numbers and contractor quotes',
  'Human Intelligence Hub, Operations has a new Repairs tab. A tenant can now report a repair on your company WhatsApp number, with a photo; Novourq Cloud AI asks a short follow-up question if it needs one, then opens a ticket with a job number and replies with it. Gas, fire, flooding or electrical danger skips the questions and alerts a person at once. Open a ticket to see the photo and description, move it through Reported, In progress and Fixed, and press Request quotes to email chosen contractors a one-off link (no account needed) to send their price. Pick a submitted quote, then wait for the landlord to approve it themselves in their own portal before you press Instruct contractor; fix notes, the invoice and marking it Paid use the same panel as the Maintenance Board. The AI never picks a quote, approves one, instructs a contractor or marks anything paid.',
  'feature',
  true,
  now()
);
