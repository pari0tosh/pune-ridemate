CREATE TABLE public.rides (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  guest_id text NOT NULL CHECK (char_length(guest_id) BETWEEN 8 AND 64),
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 30),
  avatar text NOT NULL DEFAULT '🚕' CHECK (char_length(avatar) <= 8),
  pickup_name text NOT NULL CHECK (char_length(pickup_name) <= 120),
  pickup_lat double precision NOT NULL CHECK (pickup_lat BETWEEN 18.3 AND 18.9),
  pickup_lng double precision NOT NULL CHECK (pickup_lng BETWEEN 73.5 AND 74.2),
  dest_name text NOT NULL CHECK (char_length(dest_name) <= 120),
  dest_lat double precision NOT NULL CHECK (dest_lat BETWEEN 18.3 AND 18.9),
  dest_lng double precision NOT NULL CHECK (dest_lng BETWEEN 73.5 AND 74.2),
  mode text NOT NULL CHECK (mode IN ('now','scheduled')),
  depart_at timestamptz NOT NULL,
  slot_label text CHECK (char_length(slot_label) <= 40),
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, DELETE ON public.rides TO anon, authenticated;
GRANT ALL ON public.rides TO service_role;
ALTER TABLE public.rides ENABLE ROW LEVEL SECURITY;
CREATE POLICY "guests read rides" ON public.rides FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "guests post rides" ON public.rides FOR INSERT TO anon, authenticated WITH CHECK (true);
CREATE POLICY "guests remove rides" ON public.rides FOR DELETE TO anon, authenticated USING (true);

CREATE TABLE public.team_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ride_id uuid NOT NULL REFERENCES public.rides(id) ON DELETE CASCADE,
  to_guest_id text NOT NULL,
  from_guest_id text NOT NULL,
  from_name text NOT NULL CHECK (char_length(from_name) BETWEEN 1 AND 30),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','accepted','declined')),
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.team_requests TO anon, authenticated;
GRANT ALL ON public.team_requests TO service_role;
ALTER TABLE public.team_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY "guests read requests" ON public.team_requests FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "guests create requests" ON public.team_requests FOR INSERT TO anon, authenticated WITH CHECK (true);
CREATE POLICY "guests update requests" ON public.team_requests FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);

CREATE TABLE public.chat_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id uuid NOT NULL REFERENCES public.team_requests(id) ON DELETE CASCADE,
  guest_id text NOT NULL,
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 30),
  body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 500),
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.chat_messages TO anon, authenticated;
GRANT ALL ON public.chat_messages TO service_role;
ALTER TABLE public.chat_messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY "guests read chat" ON public.chat_messages FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "guests send chat" ON public.chat_messages FOR INSERT TO anon, authenticated WITH CHECK (true);

ALTER PUBLICATION supabase_realtime ADD TABLE public.rides;
ALTER PUBLICATION supabase_realtime ADD TABLE public.team_requests;
ALTER PUBLICATION supabase_realtime ADD TABLE public.chat_messages;

INSERT INTO public.rides (guest_id,name,avatar,pickup_name,pickup_lat,pickup_lng,dest_name,dest_lat,dest_lng,mode,depart_at,slot_label) VALUES
('seed-guest-0001','Rahul','🦊','Baner',18.5590,73.7868,'Hinjewadi Phase 1',18.5913,73.7389,'now', now() + interval '10 minutes', NULL),
('seed-guest-0002','Sneha','🐼','Aundh',18.5580,73.8075,'Hinjewadi Phase 1',18.5913,73.7389,'scheduled', now() + interval '2 hours','8:30 – 9:00 AM'),
('seed-guest-0003','Aditya','🐯','Koregaon Park',18.5362,73.8940,'Kharadi',18.5515,73.9348,'now', now() + interval '12 minutes', NULL),
('seed-guest-0004','Priya','🦉','Pune Station',18.5289,73.8744,'Viman Nagar',18.5679,73.9143,'scheduled', now() + interval '5 hours','5:30 – 6:00 PM'),
('seed-guest-0005','Kunal','🐨','Swargate',18.5018,73.8636,'Magarpatta',18.5146,73.9264,'now', now() + interval '8 minutes', NULL);