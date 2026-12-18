ALTER TABLE public.rides ADD COLUMN gender_pref text NOT NULL DEFAULT 'both';
UPDATE public.rides SET gender_pref = 'women' WHERE women_only = true;
ALTER TABLE public.rides ADD CONSTRAINT rides_gender_pref_check CHECK (gender_pref IN ('both','women','men'));
COMMENT ON COLUMN public.rides.women_only IS 'DEPRECATED: replaced by gender_pref';