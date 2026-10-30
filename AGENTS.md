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

- Background music lives in one provider mounted in `__root` (`src/components/music.tsx`); any Alexis video must report play/stop through `useMusic()` so music pauses during videos. Why: one audio player survives screen changes.
- The track choice is a single constant (`CHOSEN_TRACK` in `src/lib/music.ts`); keep the CC BY credit line visible. Why: tracks are Kevin MacLeod CC BY 4.0.
