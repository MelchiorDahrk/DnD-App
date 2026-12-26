# Deployment art cache

Normal deployments package and test the complete app. They do **not** need to render unchanged LEGO part thumbnails, photo matching references, or equipment icons again.

- Actions caches are the fast first choice.
- Each successful Pages build also carries a build-only `_build-cache` archive. It contains only already published generated art, its matching descriptors and cache stamps. It is not application data, part of the app's offline cache, or a download for players.
- If a temporary Actions cache expires, CI retrieves the previous successful deployment's manifest and downloads its archive only for an exact match of the portrait and equipment input keys. The archive is verified by SHA-256 before staged restoration. The normal geometry, reference and equipment checks still run.
- Restored generated geometry is self-contained. A separate source-input stamp permits using it when the original upstream LDraw archives are absent; actual geometry input changes or an explicit refresh still rebuild.
- An unavailable or mismatching snapshot falls back to the normal incremental build. Actual renderer/geometry changes can take longer. All app tests, browser groups, Firebase tests and Pages gates remain required.
- The snapshot is added after the browser-test artifact is uploaded, so browser jobs do not download the backup. No extra GitHub permissions or releases are required. The next successful deployment refreshes the backup, so it does not expire after inactivity.

The first deployment with this workflow creates the backup. A test proving cold-cache recovery should show `Restored durable art snapshot`, `Using verified generated LDraw snapshot` (when raw libraries are absent), and `Portrait matching index: ... references unchanged` in the package log.
