# Matrix Rain

Matrix Rain, a screensaver for every monitor.

- `rain.html` is the whole web version (one file; `#saver`, `#embed`, `#backdrop` modes in its header comment).
- `MatrixRain.scr` is the native Windows one, built from `src/MatrixRain.cs` with `powershell -File matrix/src/build.ps1` (uses the C# compiler inside Windows, no SDK).
- `mac/` is the native macOS screensaver, built and signed on a Mac with `build.sh` and `signing/*.sh`; `mac/SIGNING.md` walks through Developer ID signing and notarization.

Shared rules (committing, versions, deploying) are in the top-level `CLAUDE.md`.
