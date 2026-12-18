ALTER TABLE public.rides ADD COLUMN seats integer NOT NULL DEFAULT 3;
ALTER TABLE public.rides ADD COLUMN women_only boolean NOT NULL DEFAULT false;
ALTER TABLE public.rides ADD CONSTRAINT rides_seats_range CHECK (seats BETWEEN 1 AND 3);

CREATE TABLE public.ride_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ride_id uuid NOT NULL REFERENCES public.rides(id) ON DELETE CASCADE,
  guest_id text NOT NULL,
  name text NOT NULL,
  body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 500),
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.ride_messages TO anon, authenticated;
GRANT ALL ON public.ride_messages TO service_role;
ALTER TABLE public.ride_messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY "guests read group chat" ON public.ride_messages FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "guests send group chat" ON public.ride_messages FOR INSERT TO anon, authenticated WITH CHECK (true);
CREATE INDEX ride_messages_ride_idx ON public.ride_messages(ride_id, created_at);

CREATE TABLE public.reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_guest_id text NOT NULL,
  reported_guest_id text NOT NULL,
  reported_name text NOT NULL,
  ride_id uuid,
  reason text NOT NULL CHECK (char_length(reason) BETWEEN 1 AND 500),
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT INSERT ON public.reports TO anon, authenticated;
GRANT ALL ON public.reports TO service_role;
ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;
CREATE POLICY "guests file reports" ON public.reports FOR INSERT TO anon, authenticated WITH CHECK (true);

ALTER PUBLICATION supabase_realtime ADD TABLE public.ride_messages;