DROP POLICY IF EXISTS "guests read requests" ON public.team_requests;
DROP POLICY IF EXISTS "guests update requests" ON public.team_requests;
DROP POLICY IF EXISTS "guests create requests" ON public.team_requests;
DROP POLICY IF EXISTS "guests read chat" ON public.chat_messages;
DROP POLICY IF EXISTS "guests send chat" ON public.chat_messages;
DROP POLICY IF EXISTS "guests read group chat" ON public.ride_messages;
DROP POLICY IF EXISTS "guests send group chat" ON public.ride_messages;
DROP POLICY IF EXISTS "guests file reports" ON public.reports;
COMMENT ON TABLE public.team_requests IS 'DEPRECATED: join-request flow removed; locked down';
COMMENT ON TABLE public.chat_messages IS 'DEPRECATED: chat removed; locked down';
COMMENT ON TABLE public.ride_messages IS 'DEPRECATED: chat removed; locked down';
COMMENT ON TABLE public.reports IS 'DEPRECATED: unused; locked down';

DROP POLICY IF EXISTS "guests read rides" ON public.rides;
DROP POLICY IF EXISTS "guests post rides" ON public.rides;
DROP POLICY IF EXISTS "guests remove rides" ON public.rides;
CREATE POLICY "guests read live rides" ON public.rides FOR SELECT TO anon, authenticated
  USING (depart_at > now() - interval '2 hours');
CREATE POLICY "guests post valid rides" ON public.rides FOR INSERT TO anon, authenticated
  WITH CHECK (length(guest_id) BETWEEN 8 AND 64 AND length(name) BETWEEN 1 AND 60
    AND depart_at > now() - interval '1 hour' AND depart_at < now() + interval '2 days');
CREATE POLICY "guests update live rides" ON public.rides FOR UPDATE TO anon, authenticated
  USING (depart_at > now() - interval '2 hours')
  WITH CHECK (seats BETWEEN 0 AND 3 AND depart_at > now() - interval '1 hour' AND depart_at < now() + interval '2 days');
GRANT UPDATE ON public.rides TO anon, authenticated;
CREATE POLICY "guests remove live rides" ON public.rides FOR DELETE TO anon, authenticated
  USING (depart_at > now() - interval '2 hours');