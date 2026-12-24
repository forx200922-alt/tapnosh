# Kids' Corner cartoons

The Admin Cartoons tab manages one list for all live restaurants with Kids' Corner enabled. Add a YouTube video link to fetch its title and verify embedding through oEmbed. Up to 15 videos may be active. Use the switches, ordering buttons, and in-page delete confirmation to maintain the list. Check links marks confirmed unavailable videos and leaves status unchanged on temporary failures.

The diner page loads thumbnails online and creates a privacy-enhanced YouTube player only after a thumbnail is tapped. Back removes the player. No cartoon analytics are recorded by Tapnosh.

## Build size

The production build reports 275.77 kB raw and 89.66 kB gzipped for initial diner JavaScript, including the shared schema chunk. The Kids' Corner entry chunk is 12.72 kB raw and 4.85 kB gzipped, loaded on demand. Initial CSS is 63.73 kB raw and 13.68 kB gzipped. The initial JavaScript is within the 120 kB budget.

Run `pnpm test`, `pnpm typecheck`, `pnpm build`, and `pnpm test:e2e` to verify the feature.

## Before launch

- Apply migration `0037-cartoons.sql` in each environment.
- Review each video for age suitability and confirm it comes from the owner's official channel.
- Self-designate the site's child-directed content with Google. Verify site ownership in Search Console and use [Tag for Child Directed Treatment](https://search.google.com/search-console/coppa). This tool is linked from [Search Console help](https://support.google.com/webmasters/answer/3221080), via [Google's designation tools](https://support.google.com/policies/answer/9664901) in [YouTube embed help](https://support.google.com/youtube/answer/171780). Review applicable children's privacy obligations before launch.
- Test playback and link checks on a real phone with the production domain.
