ALTER TABLE public.rides DROP CONSTRAINT rides_seats_range;
ALTER TABLE public.rides ADD CONSTRAINT rides_seats_range CHECK (seats BETWEEN 0 AND 3);