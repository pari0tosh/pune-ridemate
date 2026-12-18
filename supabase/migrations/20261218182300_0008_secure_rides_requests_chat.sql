CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Private user profiles (phone is strictly owner-only via RLS)
CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name text NOT NULL CHECK (char_length(display_name) BETWEEN 1 AND 60),
  avatar text NOT NULL DEFAULT '🦊' CHECK (char_length(avatar) <= 8),
  gender text CHECK (gender IS NULL OR gender IN ('woman', 'man', 'other', 'prefer_not_to_say')),
  phone text NOT NULL UNIQUE CHECK (phone ~ '^\+91[6-9][0-9]{9}$'),
  phone_verified boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

REVOKE ALL ON public.profiles FROM anon, PUBLIC;
GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- 2. Migrate public.rides to authenticated ownership & drop public phone column
DELETE FROM public.rides;

ALTER TABLE public.rides
  ADD COLUMN owner_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  ADD COLUMN status text NOT NULL DEFAULT 'live' CHECK (status IN ('live', 'cancelled', 'completed')),
  ADD COLUMN meeting_point text CHECK (meeting_point IS NULL OR char_length(meeting_point) <= 120),
  ADD COLUMN fare_note text CHECK (fare_note IS NULL OR char_length(fare_note) <= 120);

ALTER TABLE public.rides ALTER COLUMN guest_id DROP NOT NULL;
ALTER TABLE public.rides DROP COLUMN IF EXISTS phone;

CREATE INDEX IF NOT EXISTS rides_live_depart_idx ON public.rides(status, depart_at);
CREATE INDEX IF NOT EXISTS rides_owner_idx ON public.rides(owner_id, created_at DESC);

CREATE OR REPLACE FUNCTION public.enforce_max_live_rides()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  live_count integer;
BEGIN
  IF NEW.status = 'live' THEN
    SELECT count(*) INTO live_count
    FROM public.rides
    WHERE owner_id = NEW.owner_id
      AND status = 'live'
      AND depart_at > now() - interval '1 hour'
      AND id IS DISTINCT FROM NEW.id;
    IF live_count >= 3 THEN
      RAISE EXCEPTION 'You can have at most 3 live rides at a time.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_max_live_rides ON public.rides;
CREATE TRIGGER trg_enforce_max_live_rides
  BEFORE INSERT OR UPDATE ON public.rides
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_max_live_rides();

-- 3. Join requests
CREATE TABLE public.ride_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ride_id uuid NOT NULL REFERENCES public.rides(id) ON DELETE CASCADE,
  requester_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  owner_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  requester_name text NOT NULL CHECK (char_length(requester_name) BETWEEN 1 AND 60),
  requester_avatar text NOT NULL DEFAULT '🦊' CHECK (char_length(requester_avatar) <= 8),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined', 'cancelled')),
  message text CHECK (message IS NULL OR char_length(message) <= 300),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (requester_id <> owner_id)
);

CREATE UNIQUE INDEX ride_requests_one_active_idx
  ON public.ride_requests(ride_id, requester_id)
  WHERE status IN ('pending', 'accepted');
CREATE INDEX ride_requests_owner_idx ON public.ride_requests(owner_id, created_at DESC);
CREATE INDEX ride_requests_requester_idx ON public.ride_requests(requester_id, created_at DESC);

REVOKE ALL ON public.ride_requests FROM anon, PUBLIC;
GRANT SELECT, INSERT ON public.ride_requests TO authenticated;
GRANT ALL ON public.ride_requests TO service_role;
ALTER TABLE public.ride_requests ENABLE ROW LEVEL SECURITY;

-- 4. In-app chat messages (accepted requests only)
CREATE TABLE public.ride_chat_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id uuid NOT NULL REFERENCES public.ride_requests(id) ON DELETE CASCADE,
  sender_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 1000),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX ride_chat_messages_req_idx ON public.ride_chat_messages(request_id, created_at);

REVOKE ALL ON public.ride_chat_messages FROM anon, PUBLIC;
GRANT SELECT, INSERT ON public.ride_chat_messages TO authenticated;
GRANT ALL ON public.ride_chat_messages TO service_role;
ALTER TABLE public.ride_chat_messages ENABLE ROW LEVEL SECURITY;

-- 5. User blocks
CREATE TABLE public.user_blocks (
  blocker_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  blocked_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (blocker_id, blocked_id),
  CHECK (blocker_id <> blocked_id)
);

REVOKE ALL ON public.user_blocks FROM anon, PUBLIC;
GRANT SELECT, INSERT, DELETE ON public.user_blocks TO authenticated;
GRANT ALL ON public.user_blocks TO service_role;
ALTER TABLE public.user_blocks ENABLE ROW LEVEL SECURITY;

-- 6. Ride reports
CREATE TABLE public.ride_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  reported_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  ride_id uuid REFERENCES public.rides(id) ON DELETE SET NULL,
  reason text NOT NULL CHECK (reason IN ('spam', 'fake_ride', 'harassment', 'safety', 'other')),
  details text CHECK (details IS NULL OR char_length(details) <= 500),
  created_at timestamptz NOT NULL DEFAULT now()
);

REVOKE ALL ON public.ride_reports FROM anon, PUBLIC;
GRANT SELECT, INSERT ON public.ride_reports TO authenticated;
GRANT ALL ON public.ride_reports TO service_role;
ALTER TABLE public.ride_reports ENABLE ROW LEVEL SECURITY;

-- 7. Server-only PIN rate-limiting table (no client policies)
CREATE TABLE public.auth_pin_attempts (
  key text PRIMARY KEY,
  failures integer NOT NULL DEFAULT 0,
  locked_until timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);

REVOKE ALL ON public.auth_pin_attempts FROM anon, authenticated, PUBLIC;
GRANT ALL ON public.auth_pin_attempts TO service_role;
ALTER TABLE public.auth_pin_attempts ENABLE ROW LEVEL SECURITY;

-- 8. Drop all legacy guest policies on rides and revoke anon access
DROP POLICY IF EXISTS "guests read live rides" ON public.rides;
DROP POLICY IF EXISTS "guests post valid rides" ON public.rides;
DROP POLICY IF EXISTS "guests update live rides" ON public.rides;
DROP POLICY IF EXISTS "guests remove live rides" ON public.rides;
DROP POLICY IF EXISTS "guests read rides" ON public.rides;
DROP POLICY IF EXISTS "guests post rides" ON public.rides;
DROP POLICY IF EXISTS "guests remove rides" ON public.rides;

REVOKE ALL ON public.rides FROM anon, PUBLIC;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.rides TO authenticated;
GRANT ALL ON public.rides TO service_role;

-- 9. Strict authenticated RLS policies
-- profiles
CREATE POLICY "profiles select own" ON public.profiles
  FOR SELECT TO authenticated
  USING ((select auth.uid()) = id);

CREATE POLICY "profiles insert own" ON public.profiles
  FOR INSERT TO authenticated
  WITH CHECK ((select auth.uid()) = id);

CREATE POLICY "profiles update own" ON public.profiles
  FOR UPDATE TO authenticated
  USING ((select auth.uid()) = id)
  WITH CHECK ((select auth.uid()) = id);

-- rides
CREATE POLICY "rides select live or own" ON public.rides
  FOR SELECT TO authenticated
  USING (
    owner_id = (select auth.uid())
    OR (
      status = 'live'
      AND depart_at > now() - interval '1 hour'
      AND depart_at < now() + interval '2 days'
      AND NOT EXISTS (
        SELECT 1 FROM public.user_blocks b
        WHERE (b.blocker_id = (select auth.uid()) AND b.blocked_id = owner_id)
           OR (b.blocker_id = owner_id AND b.blocked_id = (select auth.uid()))
      )
    )
  );

CREATE POLICY "rides insert own" ON public.rides
  FOR INSERT TO authenticated
  WITH CHECK (
    owner_id = (select auth.uid())
    AND char_length(name) BETWEEN 1 AND 60
    AND seats BETWEEN 0 AND 3
    AND status = 'live'
    AND depart_at > now() - interval '1 hour'
    AND depart_at < now() + interval '2 days'
  );

CREATE POLICY "rides update own" ON public.rides
  FOR UPDATE TO authenticated
  USING (owner_id = (select auth.uid()))
  WITH CHECK (
    owner_id = (select auth.uid())
    AND seats BETWEEN 0 AND 3
    AND depart_at > now() - interval '1 hour'
    AND depart_at < now() + interval '2 days'
  );

CREATE POLICY "rides delete own" ON public.rides
  FOR DELETE TO authenticated
  USING (owner_id = (select auth.uid()));

-- ride_requests
CREATE POLICY "ride_requests select participant" ON public.ride_requests
  FOR SELECT TO authenticated
  USING (requester_id = (select auth.uid()) OR owner_id = (select auth.uid()));

CREATE POLICY "ride_requests insert requester" ON public.ride_requests
  FOR INSERT TO authenticated
  WITH CHECK (
    requester_id = (select auth.uid())
    AND requester_id <> owner_id
    AND EXISTS (
      SELECT 1 FROM public.rides r
      WHERE r.id = ride_id
        AND r.owner_id = owner_id
        AND r.status = 'live'
        AND r.seats > 0
        AND r.depart_at > now() - interval '1 hour'
    )
    AND NOT EXISTS (
      SELECT 1 FROM public.user_blocks b
      WHERE (b.blocker_id = requester_id AND b.blocked_id = owner_id)
         OR (b.blocker_id = owner_id AND b.blocked_id = requester_id)
    )
  );

-- ride_chat_messages
CREATE POLICY "ride_chat_messages select accepted participant" ON public.ride_chat_messages
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.ride_requests req
      WHERE req.id = request_id
        AND req.status = 'accepted'
        AND (req.requester_id = (select auth.uid()) OR req.owner_id = (select auth.uid()))
        AND NOT EXISTS (
          SELECT 1 FROM public.user_blocks b
          WHERE (b.blocker_id = req.requester_id AND b.blocked_id = req.owner_id)
             OR (b.blocker_id = req.owner_id AND b.blocked_id = req.requester_id)
        )
    )
  );

CREATE POLICY "ride_chat_messages insert accepted participant" ON public.ride_chat_messages
  FOR INSERT TO authenticated
  WITH CHECK (
    sender_id = (select auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.ride_requests req
      JOIN public.rides r ON r.id = req.ride_id
      WHERE req.id = request_id
        AND req.status = 'accepted'
        AND r.status = 'live'
        AND r.depart_at > now() - interval '2 hours'
        AND (req.requester_id = (select auth.uid()) OR req.owner_id = (select auth.uid()))
        AND NOT EXISTS (
          SELECT 1 FROM public.user_blocks b
          WHERE (b.blocker_id = req.requester_id AND b.blocked_id = req.owner_id)
             OR (b.blocker_id = req.owner_id AND b.blocked_id = req.requester_id)
        )
    )
  );

-- user_blocks
CREATE POLICY "user_blocks select own" ON public.user_blocks
  FOR SELECT TO authenticated
  USING (blocker_id = (select auth.uid()));

CREATE POLICY "user_blocks insert own" ON public.user_blocks
  FOR INSERT TO authenticated
  WITH CHECK (blocker_id = (select auth.uid()) AND blocker_id <> blocked_id);

CREATE POLICY "user_blocks delete own" ON public.user_blocks
  FOR DELETE TO authenticated
  USING (blocker_id = (select auth.uid()));

-- ride_reports
CREATE POLICY "ride_reports insert own" ON public.ride_reports
  FOR INSERT TO authenticated
  WITH CHECK (reporter_id = (select auth.uid()));

CREATE POLICY "ride_reports select own" ON public.ride_reports
  FOR SELECT TO authenticated
  USING (reporter_id = (select auth.uid()));

-- 10. Atomic RPCs for request/ride state transitions
CREATE OR REPLACE FUNCTION public.accept_ride_request(request_id uuid)
RETURNS public.ride_requests
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_req public.ride_requests;
  v_ride public.rides;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  SELECT * INTO v_req FROM public.ride_requests WHERE id = request_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Request not found';
  END IF;
  IF v_req.owner_id <> v_uid THEN
    RAISE EXCEPTION 'Only the ride owner can accept requests';
  END IF;
  IF v_req.status <> 'pending' THEN
    RAISE EXCEPTION 'Request is no longer pending';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.user_blocks
    WHERE (blocker_id = v_req.owner_id AND blocked_id = v_req.requester_id)
       OR (blocker_id = v_req.requester_id AND blocked_id = v_req.owner_id)
  ) THEN
    RAISE EXCEPTION 'Cannot accept request from blocked user';
  END IF;

  SELECT * INTO v_ride FROM public.rides WHERE id = v_req.ride_id FOR UPDATE;
  IF NOT FOUND OR v_ride.status <> 'live' OR v_ride.depart_at <= now() - interval '1 hour' THEN
    RAISE EXCEPTION 'Ride is no longer live';
  END IF;
  IF v_ride.seats <= 0 THEN
    RAISE EXCEPTION 'No seats left on this ride';
  END IF;

  UPDATE public.rides SET seats = seats - 1 WHERE id = v_ride.id;
  UPDATE public.ride_requests
    SET status = 'accepted', updated_at = now()
    WHERE id = v_req.id
    RETURNING * INTO v_req;

  RETURN v_req;
END;
$$;

CREATE OR REPLACE FUNCTION public.decline_ride_request(request_id uuid)
RETURNS public.ride_requests
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_req public.ride_requests;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  SELECT * INTO v_req FROM public.ride_requests WHERE id = request_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Request not found';
  END IF;
  IF v_req.owner_id <> v_uid THEN
    RAISE EXCEPTION 'Only the ride owner can decline requests';
  END IF;
  IF v_req.status <> 'pending' THEN
    RAISE EXCEPTION 'Request is no longer pending';
  END IF;

  UPDATE public.ride_requests
    SET status = 'declined', updated_at = now()
    WHERE id = v_req.id
    RETURNING * INTO v_req;

  RETURN v_req;
END;
$$;

CREATE OR REPLACE FUNCTION public.cancel_ride_request(request_id uuid)
RETURNS public.ride_requests
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_req public.ride_requests;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  SELECT * INTO v_req FROM public.ride_requests WHERE id = request_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Request not found';
  END IF;
  IF v_req.requester_id <> v_uid THEN
    RAISE EXCEPTION 'Only the requester can cancel this request';
  END IF;
  IF v_req.status NOT IN ('pending', 'accepted') THEN
    RAISE EXCEPTION 'Request cannot be cancelled';
  END IF;

  IF v_req.status = 'accepted' THEN
    UPDATE public.rides
      SET seats = LEAST(3, seats + 1)
      WHERE id = v_req.ride_id AND status = 'live';
  END IF;

  UPDATE public.ride_requests
    SET status = 'cancelled', updated_at = now()
    WHERE id = v_req.id
    RETURNING * INTO v_req;

  RETURN v_req;
END;
$$;

CREATE OR REPLACE FUNCTION public.cancel_ride(ride_id uuid)
RETURNS public.rides
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_ride public.rides;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  SELECT * INTO v_ride FROM public.rides WHERE id = ride_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Ride not found';
  END IF;
  IF v_ride.owner_id <> v_uid THEN
    RAISE EXCEPTION 'Only the ride owner can cancel this ride';
  END IF;

  UPDATE public.rides
    SET status = 'cancelled'
    WHERE id = v_ride.id
    RETURNING * INTO v_ride;

  RETURN v_ride;
END;
$$;

REVOKE ALL ON FUNCTION public.accept_ride_request(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.decline_ride_request(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.cancel_ride_request(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.cancel_ride(uuid) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.accept_ride_request(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.decline_ride_request(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.cancel_ride_request(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.cancel_ride(uuid) TO authenticated;

-- 11. Realtime publication
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'rides'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.rides;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'ride_requests'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.ride_requests;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'ride_chat_messages'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.ride_chat_messages;
  END IF;
END $$;
