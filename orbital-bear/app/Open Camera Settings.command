#!/bin/bash
# Optional help only. This never changes permission or asks for camera access.
printf '\nIn System Settings, choose Privacy & Security → Camera and allow Google Chrome\n(or the browser you actually use). Open Orbital Bear in that browser, then allow\nCamera for localhost when prompted. You may need to quit and reopen the browser.\n\n'
if ! /usr/bin/open 'x-apple.systempreferences:com.apple.preference.security?Privacy_Camera'; then
  /usr/bin/open -a 'System Settings'
fi
