# Windows check list (Kirkyboy and Template Maker)

Nothing in this list has been run on Windows. The sandbox is Linux. Each step is a test to run on a real Windows 10 or 11 machine. Mark each one PASS or FAIL and write what you saw. Return the list with the results and any error text.

Test folder: copy the Kirkyboy folder to a path with **spaces and parentheses**, for example `C:\Users\<you>\Desktop\Kirk Boy (test)\kirkyboy-app`.

## Before you start
- Node.js LTS is installed (`node -v` works in a new Command Prompt).
- Chrome or Edge is installed. WebView2 is needed only for step 9.

## Launcher (`autorun.bat`)
| # | Step | Expected | Result |
|---|---|---|---|
| 1 | Double-click `autorun.bat` in the Kirkyboy folder, in a folder path with spaces and parentheses. | One CMD window opens. It installs dependencies if they are missing, then starts the app. No error about the path. | |
| 2 | Look at the taskbar and the open windows. | Only one launcher CMD window. No second CMD window appears. | |
| 3 | When the page opens, check the title and the first screen. | It is **Kirkyboy Studio**, not Template Maker. | |
| 4 | Run `autorun.bat` again while the first one is still running. | A message says port 5173 or 5174 is already in use. It does not start a second copy. | |
| 5 | Close the window. Run `autorun.bat` in the Template Maker folder (`kirkyboy-template-maker`). | The Template Maker opens (port 5175). Kirkyboy is not started. | |

## Export
| # | Step | Expected | Result |
|---|---|---|---|
| 6 | In Kirkyboy: scrape a site, approve the creative in Review, then **Export .mp4** (9:16, 5 s, 30 fps). | A progress state shows. The file downloads. | |
| 7 | Open the downloaded MP4 in Windows Media Player or VLC. | Plays, 5 s, 1080×1920, with the headline and images. | |
| 8 | Open **History** (render history) and check the record. | Status is done. "Download again" works. | |
| 9 | (Optional, Tauri) Build the Windows installer with `cargo tauri build` from the folder that has `src-tauri`. Needs Rust, the Tauri CLI and WebView2. (`package.json` has no Tauri script.) | An `nsis` or `msi` file is produced. Run it and open the app. | |

## Saved projects and FX
| # | Step | Expected | Result |
|---|---|---|---|
| 10 | Save a project, close the browser, reopen the app. | The saved project is listed and reopens. The approval must be given again. | |
| 11 | Install a cinematic FX pack (a file exported from Template Maker). Close and reopen the app. | The FX are still installed and the active FX are still on. | |

## Remotion first run
| # | Step | Expected | Result |
|---|---|---|---|
| 12 | On the first export on a new machine, let Remotion download its Chromium. | The download completes (needs network access). The export then runs. | |

## Report back
- Windows version, Node version, browser.
- Each step's result, with the exact error text for any FAIL.
- The export time for step 6.
- Whether the two CMD windows or the wrong-app problem appear again (steps 2 and 3).
