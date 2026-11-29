---
title: Install
description: Which zip to download for your computer, how to open Twinscript the first time on macOS and Windows, and how updates are announced.
---

# Install

Download the zip for your computer from [Releases](https://github.com/pideoh/twinscript/releases):

| File | For |
| --- | --- |
| `twinscript-<version>-mac-arm64.zip` | Mac with Apple silicon |
| `twinscript-<version>-mac-x64.zip` | Mac with an Intel processor |
| `twinscript-<version>-win-x64.zip` | Windows on an Intel or AMD processor |
| `twinscript-<version>-win-arm64.zip` | Windows on Arm (Snapdragon X and the like) |

Each release also has a `SHA256SUMS.txt` to check the download against. The app is not notarized by Apple or signed
with a Windows publisher certificate ([signing](https://github.com/pideoh/twinscript/blob/main/docs/code-signing-policy.md)), so the system warns the first time:

- **macOS**: unzip it, move "Twinscript.app" to the Applications folder and open it.
  It shows "\"Twinscript\" Not Opened". Do not move it to the Trash; press "Done", then scroll to the bottom of
  System Settings → Privacy & Security and press "Open Anyway". After that it opens normally.
  Running `xattr -dr com.apple.quarantine "/Applications/Twinscript.app"` in Terminal does the same.
- **Windows**: right-click the zip → "Extract All" and run "Twinscript.exe" in the folder.
  If "Windows protected your PC" appears, press "More info" → "Run anyway".

Then create a Gemini API key in [Google AI Studio](https://aistudio.google.com/apikey)
([step by step](./api-key)), open Twinscript, open the settings (gear button, top right), enter the key and save.

## Updates

When a newer version is released, the app says so in a notice above the transcript, with a button that opens its
release page. To update, download the new zip and replace the app with it. Close the notice to hear no more about that
version; the next one is announced again. "Check for new versions" in the settings turns this off. The settings also
show the version you are running, and "Check now" there asks at once, whether or not the daily check is on.
