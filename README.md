# مرشح Android + Cloudflare 2.6.4

ابدأ من [CLOUDFLARE-START-AR.md](CLOUDFLARE-START-AR.md). هذه نسخة اختبار غير مفعلة بعد. تعليمات الويب/AI Studio أدناه تاريخية ولا تحدد النسخة الحالية.

# Current Android handover: 2.6.3-test.1

Read [the current Arabic status report](docs/STANDALONE-2.6-STATUS-AR.md) first. This is a signed TEST candidate, not an approved production release.

The app bundles its interface locally, signs in with email/password, and reads the existing Firebase workspace and direct Drive indexes. It includes automatic foreground/resume sync and a 48-hour offline lease. Original data and Drive sharing are preserved.

On 21 November 2026, with explicit owner approval, the Android app and both signing-certificate fingerprints were registered, and firestore-standalone.rules was published. firestore.rules is historical. verification contains the before/after live-rule copies and build evidence.

Owner Firebase password setup, actual Drive authorization for old files, and physical-device tests remain incomplete. Google Cloud credentials inspection was blocked by Site Unavailable in the available browser. No new Drive scopes were granted.

- npm run android:bundle — build and bundle Android assets.
- npm run test:local — local regression tests.
- scripts/build-android-direct.py — direct Android build; pass private signing identity externally.

Private signing files are excluded. The source and owner audit contain confidential project information and must not be distributed to colleagues. Other archived status documents describe earlier versions; this report is authoritative for the current handover.
