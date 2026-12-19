# Basel Flix Android TV updates
Offer only a signed production APK with a strictly higher Android versionCode and the same Android TV package and release certificate. The signing key never belongs in this repository.
Publish latest.json, the immutable patch-VERSION.bin, and the legacy patch.bin together. Keep old version-specific patch files. Update the public download card and verify the manifest and assembled installer match the signed release. Clients 1.4.45+ fetch patch-VERSION.bin to avoid mixing release data from different caches; older clients fetch patch.bin.
The Android updater verifies the byte digest, archive package and version, and cryptographic signature before offering the standard Android installer.
