<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

## Architecture
- Guest-only app (no auth): guest identity lives in localStorage; rides table allows anon access via RLS. Why: the brief requires no sign-up.
- Home screen contains the trip form only; Search and Create navigate to /rides, with the trip draft kept in sessionStorage. Shared RideExperience renders the form or the live results for these two routes. Why: keep trip entry separate from results. No map or in-app chat. Ride cards show WhatsApp + Call buttons directly; the owner's number comes from rides.phone. Why: user removed the chat/join-request flow (chat crashed on some Android phones) in favour of direct contact.
- team_requests, chat_messages, ride_messages tables still exist in the database but are unused by the app. Do not reintroduce chat UI without asking.
- Pune places and matching rules (time windows, route overlap, onRoute) live in src/lib/pune.ts with tests beside it. Why: one source for matching logic.
- Phone numbers (optional, Indian mobile normalised to 91XXXXXXXXXX via src/lib/contact.ts) are stored on rides.phone and shown on ride cards for direct WhatsApp/Call contact.
- Store vehicle choice in rides.vehicle_type and validate drafts through src/lib/vehicle.ts; keep legacy null values unspecified so existing rides are not misrepresented.
