// Runs the Android project's Gradle wrapper on whatever system this is (gradlew.bat on Windows).
import { spawnSync } from 'node:child_process';
const win = process.platform === 'win32';
const r = spawnSync(win ? 'gradlew.bat' : './gradlew', process.argv.slice(2), { stdio: 'inherit', shell: win });
process.exit(r.status ?? 1);
